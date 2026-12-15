// Internal candidate selection policy only. No app execution or live-profile writes.
import { readFile, writeFile, rename, mkdir, lstat, realpath, rm, rmdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";

const SHA = /^[a-f0-9]{40}$/;

function validSha(value) {
  return typeof value === "string" && SHA.test(value);
}

function validateState(value) {
  if (
    value?.schema !== 1 ||
    !validSha(value.current) ||
    (value.previous !== null && !validSha(value.previous)) ||
    value.current === value.previous
  ) {
    throw new Error("Invalid selection state. Do not launch any candidate.");
  }
  return { schema: 1, current: value.current, previous: value.previous };
}

// Acceptance is supplied by an independently reviewed local adapter, not by the candidate.
export function selectCandidate(current, candidate, acceptedSha) {
  if (!validSha(candidate) || candidate !== acceptedSha) throw new Error("Candidate acceptance required.");
  if (current === null) return { schema: 1, current: candidate, previous: null };
  const old = validateState(current);
  if (old.current === candidate) return old;
  return { schema: 1, current: candidate, previous: old.current };
}

export function rollbackSelection(current, acceptedSha) {
  const old = validateState(current);
  if (!old.previous || old.previous !== acceptedSha) throw new Error("Previous candidate must be reverified.");
  return { schema: 1, current: old.previous, previous: old.current };
}

// Persist only a selection record, not the application or its data. The caller must use a
// dedicated private launcher directory, not a repository or Electron profile.
export async function changeSelection({ directory, expectedCurrent, candidate, acceptedSha, rollback = false } = {}) {
  const root = await realpath(directory);
  const stat = await lstat(root);
  if (!stat.isDirectory()) throw new Error("Launcher directory required.");
  const lock = path.join(root, ".selection-lock");
  const statePath = path.join(root, "selection.json");
  const temporary = path.join(root, `.selection-${randomUUID()}.tmp`);
  await mkdir(lock, { mode: 0o700 });
  try {
    let state = null;
    let stateStat;
    try {
      stateStat = await lstat(statePath);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if (stateStat) {
      if (!stateStat.isFile() || stateStat.isSymbolicLink()) throw new Error("Invalid selection record.");
      state = validateState(JSON.parse(await readFile(statePath, "utf8")));
    }
    if ((state?.current ?? null) !== expectedCurrent) throw new Error("Selection changed; review again.");
    const next = rollback ? rollbackSelection(state, acceptedSha) : selectCandidate(state, candidate, acceptedSha);
    await writeFile(temporary, JSON.stringify(next, null, 2) + "\n", { flag: "wx", mode: 0o600 });
    await rename(temporary, statePath);
    return next;
  } finally {
    await rm(temporary, { force: true });
    await rmdir(lock);
  }
}
