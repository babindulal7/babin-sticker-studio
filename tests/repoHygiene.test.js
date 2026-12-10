import { describe, it, expect } from "vitest";
import { findForbiddenFiles, normalisePath, parseGitNameList } from "../scripts/lib/repoHygiene.mjs";

describe("repository hygiene rules", () => {
  it("flags new screenshots at the top level only", () => {
    const bad = findForbiddenFiles([
      "debug-step9.png",
      "Screenshot 2026.PNG",
      "src/assets/logo.png",
      "docs/img/flow.png",
    ]);
    expect(bad.map((b) => b.path)).toEqual(["debug-step9.png", "Screenshot 2026.PNG"]);
    expect(bad[0].rule).toBe("root-screenshot");
  });

  it("flags spreadsheet exports anywhere", () => {
    const bad = findForbiddenFiles(["products-export-2027.xlsx", "data/old.xls", "exports/x.XLSM"]);
    expect(bad).toHaveLength(3);
    expect(bad.every((b) => b.rule === "spreadsheet")).toBe(true);
  });

  it("allows test fixtures and ordinary source files", () => {
    expect(findForbiddenFiles(["tests/fixtures/sample.xlsx", "tests-e2e/fixtures/a.png"])).toEqual([]);
    expect(findForbiddenFiles(["src/utils/storage.js", "README.md", "package.json", "index.html"])).toEqual([]);
  });

  it("reads git output with newlines or NUL separators", () => {
    expect(parseGitNameList("a.png\nb/c.js\n")).toEqual(["a.png", "b/c.js"]);
    expect(parseGitNameList("a.png\0b c.xlsx\0")).toEqual(["a.png", "b c.xlsx"]);
    expect(parseGitNameList("")).toEqual([]);
    expect(normalisePath("./x\\y.png")).toBe("x/y.png");
    expect(findForbiddenFiles(["./top.png"])).toHaveLength(1);
  });
});
