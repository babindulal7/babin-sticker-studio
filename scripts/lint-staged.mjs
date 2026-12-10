#!/usr/bin/env node
// Formats and lints the files that are staged for the next commit.
//
// Why this script exists instead of a plain `prettier --write && eslint --fix`
// command string: lint-staged runs commands through cmd.exe on Windows, and the
// `.CMD` shims in node_modules/.bin mangle quoted arguments badly enough that the
// pre-commit hook can hang. Driving both tools through their Node APIs keeps the
// hook fast and reliable on every platform.
//
// The list of files is read from the git index rather than from argv, so the
// result never depends on how the parent process quoted the arguments.
//
// Usage: node scripts/lint-staged.mjs

import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import prettier from "prettier";
import { ESLint } from "eslint";

const ROOT = process.cwd();
const PRETTIER_EXTENSIONS = new Set([".js", ".jsx", ".mjs", ".cjs", ".json", ".md", ".css", ".yml", ".yaml"]);
const ESLINT_EXTENSIONS = new Set([".js", ".jsx", ".mjs", ".cjs"]);

/** Returns the paths staged for the next commit, relative to the repository root. */
function stagedFiles() {
  const output = execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
  return output.split("\0").filter(Boolean);
}

/** Returns true when Prettier is configured to ignore the file. */
async function isPrettierIgnored(file) {
  const info = await prettier.getFileInfo(path.resolve(ROOT, file), { ignorePath: ".prettierignore" });
  return Boolean(info.ignored);
}

async function formatFiles(files) {
  const changed = [];

  for (const file of files) {
    if (!PRETTIER_EXTENSIONS.has(path.extname(file).toLowerCase())) continue;
    if (await isPrettierIgnored(file)) continue;

    const absolute = path.resolve(ROOT, file);
    const source = await readFile(absolute, "utf8");
    const options = { ...(await prettier.resolveConfig(absolute)), filepath: absolute };
    const formatted = await prettier.format(source, options);

    if (formatted !== source) {
      await writeFile(absolute, formatted, "utf8");
      changed.push(file);
    }
  }

  return changed;
}

async function lintFiles(files) {
  const targets = files.filter((file) => ESLINT_EXTENSIONS.has(path.extname(file).toLowerCase()));
  if (!targets.length) return { errors: 0, warnings: 0, fixed: [] };

  const eslint = new ESLint({ fix: true });
  const results = await eslint.lintFiles(targets);

  // ESLint reports the fixed source in result.output; write it back to disk.
  const fixed = [];
  for (const result of results) {
    if (!result.output) continue;
    await writeFile(result.filePath, result.output, "utf8");
    fixed.push(path.relative(ROOT, result.filePath));
  }

  const formatter = await eslint.loadFormatter("stylish");
  const output = await formatter.format(results);
  if (output.trim()) process.stdout.write(output);

  let errors = 0;
  let warnings = 0;
  for (const result of results) {
    errors += result.errorCount;
    warnings += result.warningCount;
  }

  return { errors, warnings, fixed };
}

async function main() {
  const files = stagedFiles();
  if (!files.length) {
    console.log("lint-staged: nothing staged, nothing to do.");
    return;
  }

  const formatted = await formatFiles(files);
  if (formatted.length) {
    console.log(`lint-staged: reformatted ${formatted.length} file(s).`);
  }

  const { errors, warnings, fixed } = await lintFiles(files);

  // Re-stage whatever the tools rewrote so the commit contains the fixed files.
  const toRestage = [...new Set([...formatted, ...fixed])];
  if (toRestage.length) {
    console.log(`lint-staged: updated ${toRestage.length} file(s).`);
    execFileSync("git", ["add", "--", ...toRestage], { cwd: ROOT, stdio: "inherit" });
  }

  if (errors > 0) {
    console.error(`lint-staged: ${errors} error(s) must be fixed before committing.`);
    process.exit(1);
  }

  if (warnings > 0) {
    console.log(`lint-staged: ${warnings} warning(s) (not blocking).`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
