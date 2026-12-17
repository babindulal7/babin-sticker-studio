#!/usr/bin/env node
// Checks the desktop app's security settings (see scripts/lib/electronSecurityRules.mjs).
// Run: node scripts/check-electron-security.mjs   (exits 1 when a rule is broken)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { checkElectronSecurity } from "./lib/electronSecurityRules.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const require = createRequire(import.meta.url);

const problems = checkElectronSecurity({
  main: read("electron/main.cjs"),
  preload: read("electron/preload.cjs"),
  guards: require(path.join(root, "electron/ipcGuards.cjs")),
  vite: read("vite.config.js"),
});

if (problems.length) {
  console.error("Desktop security check failed:");
  for (const p of problems) console.error(" - " + p);
  process.exit(1);
}
console.log("Desktop security check passed.");
