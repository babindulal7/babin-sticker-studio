import { describe, it, expect } from "vitest";
import { validateCandidateIdentity, validateMetadataVersion } from "../scripts/release-candidate.mjs";

const sha = "a".repeat(40);
const valid = {
  version: "0.2.0",
  sourceSha: sha,
  ref: "refs/heads/main",
  head: sha,
  packageVersion: "0.2.0",
  lockVersion: "0.2.0",
  rootVersion: "0.2.0",
};

describe("release candidate identity", () => {
  it("accepts matching stable version and exact main commit", () => {
    expect(() => validateCandidateIdentity(valid)).not.toThrow();
  });

  it.each([
    { version: "00.2.0" },
    { version: "0.2.0-beta.1" },
    { version: "9007199254740992.2.0" },
    { ref: "refs/heads/feature" },
    { ref: "refs/tags/v0.2.0" },
    { sourceSha: "aabb" },
    { head: "b".repeat(40) },
    { packageVersion: "0.1.0" },
    { lockVersion: "0.1.0" },
    { rootVersion: "0.1.0" },
  ])("rejects mismatched release identity: %j", (overrides) => {
    expect(() => validateCandidateIdentity({ ...valid, ...overrides })).toThrow();
  });

  it("requires a single matching metadata version", () => {
    expect(() => validateMetadataVersion("version: 0.2.0\nfiles:\n", "0.2.0")).not.toThrow();
    expect(() => validateMetadataVersion("version: '0.2.0'\r\n", "0.2.0")).not.toThrow();
    expect(() => validateMetadataVersion("version: 0.1.0\n", "0.2.0")).toThrow();
    expect(() => validateMetadataVersion("version: 0.2.0\nversion: 0.1.0\n", "0.2.0")).toThrow();
    expect(() => validateMetadataVersion("files:\n", "0.2.0")).toThrow();
  });
});
