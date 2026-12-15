import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, readdir, lstat, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";

export function validateCandidateIdentity({ version, sourceSha, ref, head, packageVersion, lockVersion, rootVersion }) {
  if (
    typeof version !== "string" ||
    version.length > 50 ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version) ||
    !version.split(".").map(Number).every(Number.isSafeInteger)
  ) {
    throw new Error("Candidate version must be strict stable SemVer.");
  }
  if (ref !== "refs/heads/main" || !/^[a-f0-9]{40}$/.test(sourceSha || "") || head !== sourceSha) {
    throw new Error("Candidate source must be the exact dispatched main commit.");
  }
  if ([packageVersion, lockVersion, rootVersion].some((value) => value !== version)) {
    throw new Error("Requested version must match package.json and both lockfile version fields.");
  }
}

export function validateMetadataVersion(contents, version) {
  const matches = [...contents.matchAll(/^version:[ \t]*['"]?([^\s'"]+)['"]?[ \t]*\r?$/gm)];
  if (matches.length !== 1 || matches[0][1] !== version) {
    throw new Error("Generated updater metadata does not identify the requested version.");
  }
}

async function identity() {
  const pkg = JSON.parse(await readFile("package.json", "utf8"));
  const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
  const version = process.env.INPUT_VERSION;
  const sourceSha = process.env.GITHUB_SHA;
  const head = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  validateCandidateIdentity({
    version,
    sourceSha,
    ref: process.env.GITHUB_REF,
    head,
    packageVersion: pkg.version,
    lockVersion: lock.version,
    rootVersion: lock.packages?.[""]?.version,
  });
  execFileSync("git", ["diff", "--exit-code", "HEAD", "--"], { stdio: "inherit" });
  if (process.env.PUBLISH_APPROVED !== "false") throw new Error("Publication is disabled in this workflow.");
  return { version, sourceSha };
}

async function digest(file) {
  const sha256 = createHash("sha256");
  const sha512 = createHash("sha512");
  for await (const chunk of createReadStream(file)) {
    sha256.update(chunk);
    sha512.update(chunk);
  }
  return { sha256: sha256.digest("hex"), sha512: sha512.digest("base64") };
}

async function writeEvidence(release, source) {
  const target =
    process.platform === "win32" && process.arch === "x64"
      ? { platform: "win32", arch: "x64", metadata: "latest.yml", required: [".exe"] }
      : process.platform === "darwin" && process.arch === "arm64"
        ? { platform: "darwin", arch: "arm64", metadata: "latest-mac.yml", required: [".dmg", ".zip"] }
        : null;
  if (!target) throw new Error("Unsupported candidate platform.");
  const names = (await readdir(release)).sort();
  const selected = names.filter(
    (name) =>
      name === target.metadata || target.required.some((ext) => name.endsWith(ext)) || name.endsWith(".blockmap")
  );
  if (!selected.includes(target.metadata)) throw new Error("Missing updater metadata.");
  for (const ext of target.required) {
    const matches = selected.filter((name) => name.endsWith(ext));
    if (matches.length !== 1 || !matches[0].includes(`-${source.version}-${target.arch}`)) {
      throw new Error(`Expected exactly one versioned ${ext} candidate for ${target.arch}.`);
    }
  }
  const artifacts = [];
  for (const name of selected) {
    const file = path.join(release, name);
    const stat = await lstat(file);
    if (!stat.isFile() || stat.size <= 0) throw new Error(`Invalid candidate asset: ${name}`);
    if (name === target.metadata) validateMetadataVersion(await readFile(file, "utf8"), source.version);
    artifacts.push({ name, size: stat.size, ...(await digest(file)) });
  }
  await writeFile(
    path.join(release, "candidate-evidence.json"),
    JSON.stringify({ schema: 1, ...source, platform: target.platform, arch: target.arch, artifacts }, null, 2) + "\n",
    { flag: "wx" }
  );
}

async function main() {
  const mode = process.argv[2];
  if (mode !== "validate" && mode !== "evidence") throw new Error("Expected validate or evidence.");
  const source = await identity();
  if (mode === "evidence") await writeEvidence("release", source);
  console.log(`Validated candidate ${source.version} at ${source.sourceSha}; no publishing.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
