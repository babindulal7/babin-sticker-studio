import { describe, expect, it } from "vitest";
import policy from "../electron/updatePolicy.cjs";

describe("stable desktop update version policy", () => {
  it.each([
    ["0.1.0", "0.2.0", true],
    ["1.9.9", "2.0.0", true],
    ["1.2.9", "1.2.10", true],
    ["1.2.3", "1.2.3", false],
    ["2.0.0", "1.9.9", false],
    ["1.0.0", "2.0.0-beta.1", false],
    ["1.0.0", "02.0.0", false],
    ["1.0.0", "2.0.0+build", false],
    ["1.0.0", "2.0.0\n", false],
    ["1.0.0", "9007199254740992.0.0", false],
    [null, "2.0.0", false],
    ["1.0.0", null, false],
  ])("compares installed %s and candidate %s", (installed, candidate, expected) => {
    expect(policy.isNewerStableVersion(installed, candidate)).toBe(expected);
  });
});
