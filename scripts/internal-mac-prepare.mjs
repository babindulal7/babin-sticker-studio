// Free internal Mac candidate preparation. Never installs or launches the app,
// touches live userData, disables Gatekeeper, or publishes artifacts.
import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, writeFile, lstat, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SOURCE = "https://github.com/babindulal7/babin-sticker-studio.git";
const REVIEW_BRANCHES = ["main", "feat/sticker-updater-policy"];

export function validateInternalCandidate({ sha, branch = "main", platform, arch } = {}) {
  if (platform !== "darwin" || arch !== "arm64") throw new Error("Requires an Apple Silicon Mac.");
  if (typeof sha !== "string" || !/^[a-f0-9]{40}$/.test(sha)) {
    throw new Error("Supply the full, independently reviewed and approved commit SHA.");
  }
  if (!REVIEW_BRANCHES.includes(branch)) throw new Error("Source branch is not allowlisted.");
  return { sha, branch, source: SOURCE };
}

function run(command, args, cwd, capture = false) {
  const env = { ...process.env, HUSKY: "0", CSC_IDENTITY_AUTO_DISCOVERY: "false" };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.ELECTRON_START_URL;
  // No shell interpolation and no token arguments. Git uses existing local credentials.
  const result = execFileSync(command, args, {
    cwd,
    env,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
  });
  return capture ? result.trim() : undefined;
}

function assertExactCheckout(cwd, sha) {
  if (run("git", ["rev-parse", "HEAD"], cwd, true) !== sha) throw new Error("Unexpected source commit.");
  run("git", ["diff", "--exit-code", "HEAD", "--"], cwd);
}

export async function prepare({ sha, branch, requireIsolation = false }) {
  const approved = validateInternalCandidate({ sha, branch, platform: process.platform, arch: process.arch });
  if (process.env.CI || process.env.GITHUB_ACTIONS) {
    throw new Error("Use an owner-controlled local Mac for this command.");
  }
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), "babin-internal-mac-")));
  const checkout = path.join(root, "source");
  console.log(`Isolated candidate workspace: ${root}`);
  run(
    "git",
    ["clone", "--no-checkout", "--single-branch", "--branch", approved.branch, "--no-tags", SOURCE, checkout],
    root
  );
  if (run("git", ["remote", "get-url", "origin"], checkout, true) !== SOURCE) throw new Error("Unexpected remote.");
  run("git", ["merge-base", "--is-ancestor", sha, `refs/remotes/origin/${approved.branch}`], checkout);
  run("git", ["checkout", "--detach", sha], checkout);
  assertExactCheckout(checkout, sha);
  if (requireIsolation) {
    const guard = run("git", ["rev-parse", "HEAD:electron/packagedMacAcceptance.cjs"], checkout, true);
    const main = await readFile(path.join(checkout, "electron", "main.cjs"), "utf8");
    if (guard !== "2cd8e24d1242cc00e2a3a1f87c1ed57889538508" || !main.includes("isolatePackagedMacAcceptance(app);")) {
      throw new Error("Candidate does not contain the reviewed packaged test isolation guard.");
    }
  }
  const pkg = JSON.parse(await readFile(path.join(checkout, "package.json"), "utf8"));
  if (pkg.build?.publish !== null) throw new Error("Publication must be disabled.");
  run("npm", ["ci", "--ignore-scripts"], checkout);
  run("node", ["node_modules/electron/install.js"], checkout);
  run("npm", ["run", "verify"], checkout);
  run("npm", ["audit", "--omit=dev"], checkout);
  run("npm", ["run", "desktop:mac", "--", "--arm64", "--config.mac.identity=-"], checkout);
  assertExactCheckout(checkout, sha);
  const release = path.join(checkout, "release", "mac-arm64");
  const bundles = (await readdir(release)).filter((name) => name.endsWith(".app"));
  if (bundles.length !== 1) throw new Error("Expected one Apple Silicon application bundle.");
  const bundle = path.join(release, bundles[0]);
  const stat = await lstat(bundle);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("Invalid application bundle.");
  run("codesign", ["--verify", "--deep", "--strict", bundle], checkout);
  run("codesign", ["-d", "--verbose=4", bundle], checkout);
  // Local signature integrity is not Developer ID trust or notarization.
  const evidence = {
    schema: 1,
    source: SOURCE,
    branch: approved.branch,
    sha,
    version: pkg.version,
    bundle,
    strictLocalSignatureVerified: true,
    internalOnly: true,
    installed: false,
  };
  await writeFile(path.join(root, "candidate-evidence.json"), JSON.stringify(evidence, null, 2) + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  console.log(`Prepared internal candidate only: ${bundle}`);
  console.log("No app installation or data changes performed. Independent native acceptance is still required.");
  return evidence;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [, , sha, branch = "main", ...extra] = process.argv;
  if (extra.length) {
    throw new Error("Usage: node scripts/internal-mac-prepare.mjs FULL_SHA [main|feat/sticker-updater-policy]");
  }
  prepare({ sha, branch }).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
