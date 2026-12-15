import { describe, it, expect, vi } from "vitest";
import crypto from "node:crypto";
import "./helpers/nodeRequire.js";
import { createVerifiedReleaseDelivery } from "../electron/verifiedReleaseDelivery.cjs";

function fixture(overrides = {}) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const artifact = Buffer.from("synthetic desktop installer");
  const manifest = {
    schema: 1,
    version: "0.2.0",
    sourceSha: "a".repeat(40),
    platform: "win32",
    arch: "x64",
    artifact: "Sticker-0.2.0.exe",
    size: artifact.length,
    sha256: crypto.createHash("sha256").update(artifact).digest("hex"),
    sha512: crypto.createHash("sha512").update(artifact).digest("base64"),
  };
  const bytes = Buffer.from(JSON.stringify(manifest));
  const envelope = {
    bytes,
    signature: crypto.sign(null, bytes, privateKey),
    metadata: {
      version: manifest.version,
      files: [{ url: manifest.artifact, size: manifest.size, sha512: manifest.sha512 }],
    },
  };
  const fetchManifest = vi.fn(async () => envelope);
  const fetchArtifact = vi.fn(async () => artifact);
  const verifyPublisher = vi.fn(async () => true);
  const installVerifiedArtifact = vi.fn(async () => true);
  const delivery = createVerifiedReleaseDelivery({
    trustedKey: publicKey,
    approvedVersion: manifest.version,
    approvedSourceSha: manifest.sourceSha,
    installedVersion: "0.1.0",
    platform: "win32",
    arch: "x64",
    fetchManifest,
    fetchArtifact,
    verifyPublisher,
    installVerifiedArtifact,
    ...overrides,
  });
  return { delivery, envelope, artifact, fetchManifest, fetchArtifact, verifyPublisher, installVerifiedArtifact };
}

describe("verified release delivery adapter (synthetic only)", () => {
  it("verifies before download and installs only after explicit confirmation", async () => {
    const f = fixture();
    expect((await f.delivery.install({ confirmed: true })).ok).toBe(false);
    expect((await f.delivery.prepare()).ok).toBe(true);
    expect(f.installVerifiedArtifact).not.toHaveBeenCalled();
    expect((await f.delivery.install()).ok).toBe(false);
    expect(f.installVerifiedArtifact).not.toHaveBeenCalled();
    const expected = Buffer.from(f.artifact);
    f.artifact.fill(0);
    expect((await f.delivery.install({ confirmed: true })).ok).toBe(true);
    expect(f.verifyPublisher).toHaveBeenCalledTimes(2);
    expect(f.installVerifiedArtifact).toHaveBeenCalledWith(expect.objectContaining({ bytes: expected }));
    expect((await f.delivery.install({ confirmed: true })).ok).toBe(false);
  });

  it("rejects missing approval without contacting the transport", async () => {
    const f = fixture({ approvedVersion: undefined });
    expect((await f.delivery.prepare()).ok).toBe(false);
    expect(f.fetchManifest).not.toHaveBeenCalled();
  });

  it("rejects tampered signatures and metadata before downloading bytes", async () => {
    const f = fixture();
    f.envelope.signature.fill(0);
    expect((await f.delivery.prepare()).ok).toBe(false);
    expect(f.fetchArtifact).not.toHaveBeenCalled();
    const g = fixture();
    g.envelope.metadata.files[0].url = "other.exe";
    expect((await g.delivery.prepare()).ok).toBe(false);
    expect(g.fetchArtifact).not.toHaveBeenCalled();
  });

  it("rejects changed bytes before publisher verification", async () => {
    const f = fixture();
    f.artifact.fill(0);
    expect((await f.delivery.prepare()).ok).toBe(false);
    expect(f.verifyPublisher).not.toHaveBeenCalled();
    expect((await f.delivery.install({ confirmed: true })).ok).toBe(false);
  });

  it("rejects an untrusted publisher or a publisher check that later fails", async () => {
    const f = fixture();
    f.verifyPublisher.mockResolvedValueOnce(false);
    expect((await f.delivery.prepare()).ok).toBe(false);
    expect((await f.delivery.install({ confirmed: true })).ok).toBe(false);
    expect((await f.delivery.prepare()).ok).toBe(true);
    f.verifyPublisher.mockResolvedValueOnce(false);
    expect((await f.delivery.install({ confirmed: true })).ok).toBe(false);
    expect(f.installVerifiedArtifact).not.toHaveBeenCalled();
  });

  it("cannot reuse a verified artifact after failed installation or discarded approval", async () => {
    const f = fixture();
    await f.delivery.prepare();
    f.installVerifiedArtifact.mockResolvedValueOnce(false);
    expect((await f.delivery.install({ confirmed: true })).ok).toBe(false);
    expect((await f.delivery.install({ confirmed: true })).ok).toBe(false);
    await f.delivery.prepare();
    expect(f.delivery.discard().ok).toBe(true);
    expect((await f.delivery.install({ confirmed: true })).ok).toBe(false);
  });

  it("clears stale approval when a new manifest check fails offline", async () => {
    const f = fixture();
    expect((await f.delivery.prepare()).ok).toBe(true);
    f.fetchManifest.mockRejectedValueOnce(new Error("offline"));
    expect((await f.delivery.prepare()).ok).toBe(false);
    expect((await f.delivery.install({ confirmed: true })).ok).toBe(false);
  });
});
