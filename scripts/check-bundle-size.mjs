#!/usr/bin/env node
// Reports the size of the built production bundle and fails when a chunk grows past the budget.
//
// Usage: node scripts/check-bundle-size.mjs [--budget-kb 1500]
//
// The build output is expected in dist/ (run `npm run build` first). The script prints a
// table so the CI log shows exactly which file is responsible for a failure.
import { readdir, stat } from "node:fs/promises";
import path from "node:path";

const DIST_DIR = "dist";
const args = process.argv.slice(2);

function readBudgetKb() {
  const index = args.indexOf("--budget-kb");
  if (index === -1) return 1500;
  const value = Number(args[index + 1]);
  if (!Number.isFinite(value) || value <= 0) {
    console.error("--budget-kb needs a positive number.");
    process.exit(2);
  }
  return value;
}

async function collectFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(full)));
    } else {
      files.push(full);
    }
  }
  return files;
}

async function main() {
  const budgetKb = readBudgetKb();

  let files;
  try {
    files = await collectFiles(DIST_DIR);
  } catch {
    console.error(`No ${DIST_DIR}/ directory found. Run \`npm run build\` first.`);
    process.exit(2);
  }

  const assets = [];
  for (const file of files) {
    const info = await stat(file);
    assets.push({ file, bytes: info.size });
  }

  assets.sort((a, b) => b.bytes - a.bytes);

  const total = assets.reduce((sum, a) => sum + a.bytes, 0);
  const toKb = (bytes) => (bytes / 1024).toFixed(1);

  console.log("Production bundle:");
  for (const asset of assets) {
    console.log(`  ${toKb(asset.bytes).padStart(9)} kB  ${asset.file}`);
  }
  console.log(`  ${toKb(total).padStart(9)} kB  total`);

  const budgetBytes = budgetKb * 1024;
  const oversized = assets.filter((a) => a.bytes > budgetBytes);

  if (oversized.length) {
    console.error(`\nBundle budget exceeded (${budgetKb} kB per file):`);
    for (const asset of oversized) {
      console.error(` - ${asset.file}: ${toKb(asset.bytes)} kB`);
    }
    process.exit(1);
  }

  console.log(`\nBundle size check passed (budget ${budgetKb} kB per file).`);
}

main();
