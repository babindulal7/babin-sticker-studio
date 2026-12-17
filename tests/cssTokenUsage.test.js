import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APP_CSS } from "../src/config/theme.js";

// A reference to an undefined token falls back silently. The update progress track once used
// var(--surface-muted, #e4e4e7), so dark mode showed a light grey track. This test fails on any such reference.

const SRC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");

// Properties the app writes at runtime from a template literal, so no static declaration exists for them.
const DYNAMIC_PREFIXES = ["--lib-width-"];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.jsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

// Drops block comments and line comments. A line comment must start a line or follow whitespace, so the
// double slashes inside URLs survive.
function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/[^\n]*/g, "$1");
}

const sources = [stripComments(APP_CSS), ...walk(SRC_DIR).map((file) => stripComments(fs.readFileSync(file, "utf8")))];

// A declaration is --name followed by a colon, after a delimiter or a quote (a CSS block, or a JSX style key).
const DECLARATION = /(?:^|[;{\s"'`,(])["']?--([A-Za-z0-9_-]+)["']?\s*:/g;
const USE = /(?<![A-Za-z0-9_])var\(\s*--([A-Za-z0-9_-]+)/g;

const declared = new Set();
for (const text of sources) for (const match of text.matchAll(DECLARATION)) declared.add(match[1]);

const undeclared = new Set();
let useCount = 0;
for (const text of sources) {
  for (const match of text.matchAll(USE)) {
    useCount += 1;
    if (!declared.has(match[1])) undeclared.add(match[1]);
  }
}

describe("CSS custom property references", () => {
  it("the scan sees the app's token uses", () => {
    expect(useCount).toBeGreaterThan(500);
  });

  it("every var(--name) is declared by the theme or by app code", () => {
    const missing = [...undeclared].filter(
      (name) => !DYNAMIC_PREFIXES.some((prefix) => `--${name}`.startsWith(prefix))
    );
    expect(missing).toEqual([]);
  });

  it("each runtime prefix is still written by the app", () => {
    const code = sources.join("\n");
    for (const prefix of DYNAMIC_PREFIXES) expect(code).toContain(prefix);
  });
});
