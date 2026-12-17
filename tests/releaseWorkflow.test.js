// Checks on the manual release workflow (.github/workflows/release-desktop.yml). Plain file reads: no CI, network or Electron.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import "./helpers/nodeRequire.js";
import guards from "../electron/updateGuards.cjs";

const workflow = readFileSync(new URL("../.github/workflows/release-desktop.yml", import.meta.url), "utf8");
const builderCalls = workflow.split("\n").filter((line) => line.includes("npx electron-builder"));

describe("release-desktop.yml update metadata (DK-04)", () => {
  it("runs electron-builder for Windows and for macOS", () => {
    expect(builderCalls).toHaveLength(2);
  });

  it("writes latest*.yml while publishing stays off", () => {
    // package.json sets publish: null, which makes electron-builder skip latest*.yml. The -c.publish.* flags give it
    // a publish target again, and --publish=never keeps uploads off.
    for (const line of builderCalls) {
      expect(line).toContain("--publish=never");
      expect(line).toContain("-c.publish.provider=github");
      expect(line).toContain(`-c.publish.owner=${guards.DEFAULT_GITHUB_RELEASES_OWNER}`);
      expect(line).toContain(`-c.publish.repo=${guards.DEFAULT_GITHUB_RELEASES_REPO}`);
    }
  });

  it("keeps the publication gates", () => {
    expect(workflow).toContain("publish_approved");
    expect(workflow).toContain("Only main-branch candidates with publication disabled are allowed.");
    expect(workflow).toContain("Missing latest.yml manifest.");
    expect(workflow).toContain("Refusing to publish unsigned Windows installer");
    expect(workflow).toContain("Refusing to publish unsigned/unnotarized macOS app bundle.");
  });
});

describe("release workflow hygiene (DK-17)", () => {
  it("accepts only canonical MAJOR.MINOR.PATCH before the build starts", () => {
    // The version check is a bash [[ =~ ]] test. Read its pattern out of the workflow and test it the same way.
    const gate = workflow.split("\n").find((line) => line.includes("=~"));
    const pattern = gate.match(/=~\s+(\S+)\s+\]\]/)[1];
    const accepts = new RegExp(pattern);
    expect(accepts.test("0.2.0")).toBe(true);
    expect(accepts.test("10.20.30")).toBe(true);
    expect(accepts.test("00.2.0")).toBe(false);
    expect(accepts.test("0.02.0")).toBe(false);
    expect(accepts.test("1.2.03")).toBe(false);
  });

  it("installs with --ignore-scripts in every workflow, so dependency install scripts do not run in CI", () => {
    const dir = new URL("../.github/workflows/", import.meta.url);
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".yml"))) {
      const text = readFileSync(new URL(file, dir), "utf8");
      const installs = text
        .split("\n")
        .filter((line) => /\bnpm(\.cmd)? ci\b/.test(line) && !line.trimStart().startsWith("#"));
      for (const line of installs) expect(line, file).toContain("--ignore-scripts");
    }
  });
});
