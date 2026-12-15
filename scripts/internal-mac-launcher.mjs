// Owner-local TEST launcher. Never uses the live application profile or changes an installation.
import assert from "node:assert/strict";
import { execFileSync, spawnSync, spawn } from "node:child_process";
import { mkdtemp, mkdir, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { prepare } from "./internal-mac-prepare.mjs";

async function launch() {
  if (process.platform !== "darwin" || process.arch !== "arm64" || process.env.CI || process.env.GITHUB_ACTIONS) {
    throw new Error("Run only on an owner-controlled Apple Silicon Mac, outside CI.");
  }
  const [sha, ...extra] = process.argv.slice(2);
  if (extra.length) throw new Error("Supply one approved full commit SHA.");
  const candidate = await prepare({ sha, branch: "feat/sticker-updater-policy", requireIsolation: true });
  const bundle = await realpath(candidate.bundle);
  execFileSync("codesign", ["--verify", "--deep", "--strict", bundle], { stdio: "inherit" });
  const signature = spawnSync("codesign", ["-dv", "--verbose=4", bundle], { encoding: "utf8" });
  assert.equal(signature.status, 0);
  assert(signature.stderr.split(/\r?\n/).includes("Signature=adhoc"));
  const plist = path.join(bundle, "Contents", "Info.plist");
  const plistValue = (key) =>
    execFileSync("/usr/libexec/PlistBuddy", ["-c", "Print :" + key, plist], { encoding: "utf8" }).trim();
  assert.equal(plistValue("CFBundleIdentifier"), "com.babinrentals.stickerapp");
  const name = plistValue("CFBundleExecutable");
  assert(name && path.basename(name) === name && name !== "." && name !== "..");
  const executable = path.join(bundle, "Contents", "MacOS", name);
  assert.equal(await realpath(executable), executable);
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), "babin-packaged-mac-")));
  for (const folder of ["config", "userdata", "temp", "logs", "crashes"]) {
    await mkdir(path.join(root, folder), { mode: 0o700 });
  }
  const env = {
    ...process.env,
    STICKER_LOCAL_PACKAGED_SMOKE: "1",
    STICKER_PACKAGED_SMOKE_ROOT: root,
    ELECTRON_START_URL: "",
  };
  delete env.ELECTRON_RUN_AS_NODE;
  console.log("Launching TEST ONLY with private synthetic profile:", root);
  const child = spawn(executable, ["--user-data-dir=" + path.join(root, "userdata")], { env, stdio: "inherit" });
  await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code) => (code === 0 ? resolve() : reject(new Error("Test application exited: " + code))));
  });
  console.log("Test application closed. Isolated profile retained for review:", root);
}

launch().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
