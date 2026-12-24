import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { changedFilesSince, selectSpecs } from "../scripts/select-affected-e2e.mjs";

// The real spec list, so the test notices a spec that the selector names but the repository does not have.
const ALL_SPECS = readdirSync("tests-e2e")
  .filter((f) => f.endsWith(".spec.js"))
  .sort()
  .map((f) => `tests-e2e/${f}`);
const EXISTS = (file) => ALL_SPECS.includes(file);
const CORE = ["tests-e2e/smoke.spec.js", "tests-e2e/win-finish.spec.js"];

const select = (scope, changed) => selectSpecs({ scope, changed, allSpecs: ALL_SPECS, exists: EXISTS });

describe("browser test selection", () => {
  it("runs every spec for the full scope", () => {
    expect(select("full", ["src/hooks/useThing.js"])).toEqual(ALL_SPECS);
  });

  it("runs every spec when the change set is unknown", () => {
    expect(select("affected", null)).toEqual(ALL_SPECS);
  });

  it("runs every spec when nothing changed", () => {
    expect(select("affected", [])).toEqual(ALL_SPECS);
  });

  it("runs every spec for a source module that no area covers", () => {
    expect(select("affected", ["src/hooks/useThing.js"])).toEqual(ALL_SPECS);
  });

  it("runs every spec for a change under electron/", () => {
    expect(select("affected", ["electron/main.js"])).toEqual(ALL_SPECS);
  });

  it("runs every spec for a unit-test change, which no area covers", () => {
    expect(select("affected", ["tests/appShell.test.jsx"])).toEqual(ALL_SPECS);
  });

  it("runs every spec for a change to an e2e helper that is not a spec", () => {
    expect(select("affected", ["tests-e2e/printedText.js"])).toEqual(ALL_SPECS);
  });

  it("runs every spec for a full-trigger change, even alongside a mapped one", () => {
    expect(select("affected", ["src/components/print/Sheet.jsx", "src/config/tokens.ts"])).toEqual(ALL_SPECS);
  });

  it("runs every spec when a mapped change is mixed with an unmapped one", () => {
    expect(select("affected", ["src/components/print/Sheet.jsx", "src/hooks/useThing.js"])).toEqual(ALL_SPECS);
  });

  it("runs only the core specs for documentation", () => {
    expect(select("affected", ["docs/notes.md", "README.md"])).toEqual(CORE);
  });

  it("runs the mapped area's specs and the core specs", () => {
    const selected = select("affected", ["src/components/print/Sheet.jsx"]);
    expect(selected).toEqual(expect.arrayContaining([...CORE, "tests-e2e/ui-print.spec.js"]));
    expect(selected).not.toContain("tests-e2e/ui-library.spec.js");
    expect(selected.length).toBeLessThan(ALL_SPECS.length);
  });

  it("runs a changed spec together with the core specs", () => {
    expect(select("affected", ["tests-e2e/ui-library.spec.js"])).toEqual(
      [...new Set([...CORE, "tests-e2e/ui-library.spec.js"])].sort()
    );
  });

  it("maps the free-design utilities to the designer specs", () => {
    const selected = select("affected", ["src/utils/freeDesignStore.js"]);
    expect(selected).toEqual(expect.arrayContaining([...CORE, "tests-e2e/ui-designer.spec.js"]));
    expect(selected).not.toContain("tests-e2e/ui-library.spec.js");
    expect(selected.length).toBeLessThan(ALL_SPECS.length);
  });
});

describe("changed files from the base ref (STICKER_E2E_BASE)", () => {
  it("diffs from the merge base of the base ref and HEAD first", () => {
    const calls = [];
    const runGit = (range) => {
      calls.push(range);
      return "src/hooks/useThing.js\r\ndocs/notes.md\n";
    };
    expect(changedFilesSince("abc123", runGit)).toEqual(["src/hooks/useThing.js", "docs/notes.md"]);
    expect(calls).toEqual([["abc123...HEAD"]]);
  });

  it("compares the base ref with HEAD directly when there is no merge base", () => {
    const runGit = (range) => {
      if (range.length === 1) throw new Error("no merge base");
      return "tests-e2e/smoke.spec.js\n";
    };
    expect(changedFilesSince("abc123", runGit)).toEqual(["tests-e2e/smoke.spec.js"]);
  });

  it("returns null when no diff can be computed, so every spec runs", () => {
    const runGit = () => {
      throw new Error("unknown revision");
    };
    expect(changedFilesSince("missing", runGit)).toBeNull();
  });
});
