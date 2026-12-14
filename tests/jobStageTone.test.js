import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { jobStageTone } from "../src/components/print/jobStageTone.js";

// Table of stage to tone and word. Every stage the job history writes must map to exactly one tone.
describe("jobStageTone", () => {
  it.each([
    ["draft", "gray", "Draft"],
    ["ready", "blue", "Ready"],
    ["exported", "blue", "Exported"],
    ["partly printed", "orange", "Partly printed"],
    ["print submitted", "amber", "Waiting for result"],
    ["needs reprint", "red", "Needs reprint"],
    ["printed", "green", "Printed"],
    ["cut", "green", "Cut"],
    ["verified", "green", "Verified"],
    ["applied", "green", "Applied"],
  ])("%s is %s and reads %s", (stage, tone, label) => {
    expect(jobStageTone(stage)).toEqual({ tone, label });
  });

  it("uses only the tones the StatusChip knows", () => {
    const known = ["gray", "blue", "green", "amber", "orange", "red", "dim"];
    for (const stage of ["draft", "ready", "exported", "partly printed", "print submitted", "needs reprint"]) {
      expect(known).toContain(jobStageTone(stage).tone);
    }
  });

  it("falls back to a gray sentence-case word for an unknown stage", () => {
    expect(jobStageTone("SOMETHING new")).toEqual({ tone: "gray", label: "Something new" });
  });

  it("treats a missing stage as a draft", () => {
    expect(jobStageTone(undefined)).toEqual({ tone: "gray", label: "Draft" });
    expect(jobStageTone("")).toEqual({ tone: "gray", label: "Draft" });
  });

  it("does not return the shared table object (callers may not mutate it)", () => {
    const a = jobStageTone("printed");
    a.tone = "red";
    expect(jobStageTone("printed").tone).toBe("green");
  });
});

// The job history panel shows this module's labels. It must not keep its own copy, which could drift.
describe("job history panel stage labels", () => {
  it("imports the shared stage labels instead of keeping its own map", () => {
    const panel = readFileSync(new URL("../src/components/print/JobHistoryPanel.jsx", import.meta.url), "utf8");
    expect(panel).toContain('import { jobStageTone } from "./jobStageTone.js";');
    expect(panel).not.toContain("STAGE_CHIPS");
  });
});
