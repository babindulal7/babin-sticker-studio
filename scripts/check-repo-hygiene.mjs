#!/usr/bin/env node
// Fails when a pull request adds debug screenshots at the top level or spreadsheet exports.
// Usage: node scripts/check-repo-hygiene.mjs --base origin/main
//    or: node scripts/check-repo-hygiene.mjs file1 file2 ...   (check given paths)
// Files already in the repository are not flagged; only files this change adds.
import { execFileSync } from "node:child_process";
import { findForbiddenFiles, parseGitNameList } from "./lib/repoHygiene.mjs";

const args = process.argv.slice(2);
let added;
const baseIdx = args.indexOf("--base");
if (baseIdx !== -1) {
  const base = args[baseIdx + 1];
  if (!base) {
    console.error("--base needs a git ref, for example origin/main");
    process.exit(2);
  }
  const out = execFileSync("git", ["diff", "--name-only", "-z", "--diff-filter=A", `${base}...HEAD`], {
    encoding: "utf8",
  });
  added = parseGitNameList(out);
} else {
  added = args;
}

const bad = findForbiddenFiles(added);
if (bad.length) {
  console.error("These files should not be added to the repository:");
  for (const b of bad) console.error(` - ${b.path}: ${b.why}`);
  console.error("Remove them from the change (they are listed in .gitignore). See docs/REPO-HYGIENE.md.");
  process.exit(1);
}
console.log(`Repository hygiene check passed (${added.length} added file(s) checked).`);
