// Rules for files that should not be added to the repository: debug screenshots at the top
// level and spreadsheet exports (they can hold the inventory, which is private business data).
// Used by scripts/check-repo-hygiene.mjs (run in CI on pull requests) and its test.

// Places where such files are allowed on purpose (for example test inputs).
const ALLOWED_PREFIXES = ["tests/fixtures/", "tests-e2e/fixtures/"];

export const RULES = [
  {
    id: "root-screenshot",
    test: (p) => !p.includes("/") && /\.png$/i.test(p),
    why: "debug screenshot at the top of the repository",
  },
  {
    id: "spreadsheet",
    test: (p) => /\.(xlsx|xls|xlsm)$/i.test(p),
    why: "spreadsheet export (may contain private inventory data)",
  },
];

/** Normalises a path from `git diff --name-only` (forward slashes, no leading ./). */
export function normalisePath(p) {
  return String(p).trim().replace(/\\/g, "/").replace(/^\.\//, "");
}

/** Returns [{ path, rule, why }] for every added path that breaks a rule. */
export function findForbiddenFiles(addedPaths) {
  const out = [];
  for (const raw of addedPaths || []) {
    const p = normalisePath(raw);
    if (!p) continue;
    if (ALLOWED_PREFIXES.some((prefix) => p.startsWith(prefix))) continue;
    for (const rule of RULES) {
      if (rule.test(p)) {
        out.push({ path: p, rule: rule.id, why: rule.why });
        break;
      }
    }
  }
  return out;
}

/** Splits `git diff --name-only -z` or newline output into paths. */
export function parseGitNameList(text) {
  return String(text || "")
    .split(/\0|\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}
