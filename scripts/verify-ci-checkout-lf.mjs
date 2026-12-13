// Repair only stale CRLF checkout bytes that exactly match the indexed LF blob.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";

const git = (...args) => execFileSync("git", args, { maxBuffer: 64 * 1024 * 1024 });
const entries = () =>
  git("ls-files", "--eol", "-z")
    .toString("utf8")
    .split("\0")
    .filter((entry) => /^i\/lf\s+w\/(crlf|mixed)\s+/.test(entry));

assert.equal(process.platform, "win32");
assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.RUNNER_NAME, "BABIN-WIN-STICKER");
assert.equal(git("config", "--get", "core.autocrlf").toString().trim(), "false");
assert.equal(git("config", "--get", "core.eol").toString().trim(), "lf");
const root = realpathSync(git("rev-parse", "--show-toplevel").toString().trim());
assert.equal(realpathSync(process.cwd()), root);
const stale = entries();
console.log(`Stale LF-index files: ${stale.length}`);
for (const entry of stale) {
  const relative = entry.slice(entry.indexOf("\t") + 1);
  const target = path.resolve(root, relative);
  const fromRoot = path.relative(root, target);
  assert(fromRoot && !fromRoot.startsWith("..") && !path.isAbsolute(fromRoot), "Unsafe checkout path");
  assert(lstatSync(target).isFile() && realpathSync(target) === target, "Refusing redirected file");
  const blob = git("cat-file", "blob", `:${relative}`);
  const actual = readFileSync(target);
  // Latin-1 is a lossless byte mapping, including non-ASCII and BOM bytes.
  const normalized = Buffer.from(actual.toString("latin1").replace(/\r\n/g, "\n"), "latin1");
  assert(normalized.equals(blob), `Non-line-ending changes in ${relative}; refusing to overwrite`);
  writeFileSync(target, blob);
  assert(readFileSync(target).equals(blob), `Checkout verification failed: ${relative}`);
}
assert.equal(entries().length, 0, "LF checkout policy not satisfied");
git("diff", "--exit-code");
git("diff", "--cached", "--exit-code");
console.log("LF checkout verified; tracked content unchanged.");
