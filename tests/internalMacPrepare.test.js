import { describe, it, expect } from "vitest";
import { validateInternalCandidate } from "../scripts/internal-mac-prepare.mjs";

const valid = { sha: "a".repeat(40), branch: "main", platform: "darwin", arch: "arm64" };

describe("internal Mac candidate policy", () => {
  it("pins the private source and exact approved commit", () => {
    expect(validateInternalCandidate(valid)).toEqual({
      sha: valid.sha,
      branch: "main",
      source: "https://github.com/babindulal7/babin-sticker-studio.git",
    });
    expect(validateInternalCandidate({ ...valid, branch: "feat/sticker-updater-policy" }).branch).toBe(
      "feat/sticker-updater-policy"
    );
  });

  it.each([
    { sha: "main" },
    { sha: "abc123" },
    { sha: "--help" },
    { sha: "A".repeat(40) },
    { branch: "unknown" },
    { branch: "--upload-pack=anything" },
    { platform: "win32" },
    { arch: "x64" },
  ])("rejects unapproved source or unsupported host: %j", (overrides) => {
    expect(() => validateInternalCandidate({ ...valid, ...overrides })).toThrow();
  });
});
