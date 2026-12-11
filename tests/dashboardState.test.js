// ST-20: the Production overview says what to do in each state: loading, unreadable history,
// no jobs yet, and totals that disagree with the history.

import { describe, it, expect } from "vitest";
import { dashboardState, productionCounts } from "../src/utils/productionCounts.js";

describe("dashboard state", () => {
  it("shows loading until the history is read", () => {
    expect(dashboardState({ status: "loading" }, null).kind).toBe("loading");
  });

  it("does not claim an empty history when counts are missing", () => {
    const s = dashboardState({ status: "ready" }, null);
    expect(s.kind).toBe("loading");
  });

  it("explains an unreadable history without claiming data was lost", () => {
    const s = dashboardState({ status: "error", error: "file is not JSON" }, null);
    expect(s.kind).toBe("error");
    expect(s.message).toContain("file is not JSON");
    expect(s.message).toContain("Nothing was changed");
    expect(s.message).toContain("printing stays blocked");
  });

  it("gives an empty-state message with a next step when no jobs are recorded", () => {
    const counts = productionCounts([]);
    const s = dashboardState({ status: "ready" }, counts);
    expect(s.kind).toBe("empty");
    expect(s.action).toBe("print");
    expect(s.message).toMatch(/Print Queue/);
  });

  it("is ready with no message when the history has jobs and reconciles", () => {
    const s = dashboardState({ status: "ready" }, { jobs: 1, labels: { total: 1 }, reconciled: true });
    expect(s).toEqual({ kind: "ready", message: "" });
  });

  it("flags totals that disagree with the history", () => {
    const s = dashboardState({ status: "ready" }, { jobs: 1, labels: { total: 1 }, reconciled: false });
    expect(s.kind).toBe("mismatch");
  });
});
