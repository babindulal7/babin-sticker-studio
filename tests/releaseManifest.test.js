import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import "./helpers/nodeRequire.js";
import { verifyReleaseManifest, verifyArtifactBytes } from "../electron/releaseManifest.cjs";

describe("signed release manifest foundation", () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const artifact = Buffer.from("synthetic installer bytes");
  const manifest = {
    schema: 1,
    version: "0.2.0",
    sourceSha: "a".repeat(40),
    platform: "win32",
    arch: "x64",
    artifact: "Sticker-0.2.0.exe",
    size: artifact.length,
    sha256: crypto.createHash("sha256").update(artifact).digest("hex"),
  };
  function signed(overrides = {}) {
    const bytes = Buffer.from(JSON.stringify({ ...manifest, ...overrides }));
    return {
      bytes,
      signature: crypto.sign(null, bytes, privateKey),
      trustedKey: publicKey,
      installedVersion: "0.1.0",
      platform: "win32",
      arch: "x64",
    };
  }

  it("authenticates the exact bytes and binds artifact name, length and digest", () => {
    const verified = verifyReleaseManifest(signed());
    expect(verified.ok).toBe(true);
    expect(verified.manifest.sourceSha).toBe(manifest.sourceSha);
    expect(verifyArtifactBytes(verified, manifest.artifact, artifact).ok).toBe(true);
    expect(verifyArtifactBytes(verified, "different.exe", artifact).ok).toBe(false);
    expect(verifyArtifactBytes(verified, manifest.artifact, Buffer.alloc(artifact.length)).ok).toBe(false);
    expect(verifyArtifactBytes(verified, manifest.artifact, Buffer.alloc(1)).ok).toBe(false);
  });

  it("rejects unsigned, modified and attacker-signed metadata", () => {
    const input = signed();
    expect(verifyReleaseManifest({ ...input, trustedKey: null }).ok).toBe(false);
    expect(verifyReleaseManifest({ ...input, signature: Buffer.alloc(64) }).ok).toBe(false);
    expect(verifyReleaseManifest({ ...input, bytes: signed({ version: "0.3.0" }).bytes }).ok).toBe(false);
    const attacker = crypto.generateKeyPairSync("ed25519");
    const attackerSignature = crypto.sign(null, input.bytes, attacker.privateKey);
    expect(verifyReleaseManifest({ ...input, signature: attackerSignature }).ok).toBe(false);
    expect(verifyArtifactBytes({ ok: false }, manifest.artifact, artifact).ok).toBe(false);
  });

  it.each([
    { version: "0.0.9" },
    { version: "0.1.0" },
    { version: "0.2.0-beta.1" },
    { platform: "darwin" },
    { arch: "arm64" },
    { sourceSha: "unknown" },
    { artifact: "../malicious.exe" },
    { artifact: "Sticker.zip" },
    { size: 0 },
    { sha256: "invalid" },
    { schema: 2 },
    { unexpectedField: true },
  ])("rejects signed metadata that violates release policy: %j", (overrides) => {
    expect(verifyReleaseManifest(signed(overrides)).ok).toBe(false);
  });

  it("accepts only the matching macOS ARM64 ZIP target", () => {
    const input = signed({ platform: "darwin", arch: "arm64", artifact: "Sticker-0.2.0.zip" });
    expect(verifyReleaseManifest({ ...input, platform: "darwin", arch: "arm64" }).ok).toBe(true);
    expect(verifyReleaseManifest({ ...input, platform: "darwin", arch: "x64" }).ok).toBe(false);
  });
});
