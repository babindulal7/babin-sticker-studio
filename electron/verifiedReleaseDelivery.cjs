// Main-process trust boundary for an isolated update delivery adapter.
// No Electron, network, filesystem, credentials, or native installer calls here.
// A platform adapter must independently prove that its publisher check and
// installer consume the exact validated bytes; never wire this to renderer IPC.
const { verifyReleaseManifest, verifyUpdateMetadata, verifyArtifactBytes } = require("./releaseManifest.cjs");

function createVerifiedReleaseDelivery({
  trustedKey,
  approvedVersion,
  approvedSourceSha,
  installedVersion,
  platform,
  arch,
  fetchManifest,
  fetchArtifact,
  verifyPublisher,
  installVerifiedArtifact,
} = {}) {
  let pending = null;
  let busy = false;

  function reject(reason) {
    return { ok: false, reason };
  }

  async function prepare() {
    if (busy) return reject("operation-in-progress");
    busy = true;
    pending = null;
    try {
      if (!trustedKey || !approvedVersion || !approvedSourceSha) return reject("missing-release-approval");
      if (typeof fetchManifest !== "function" || typeof fetchArtifact !== "function") {
        return reject("transport-unavailable");
      }
      if (typeof verifyPublisher !== "function" || typeof installVerifiedArtifact !== "function") {
        return reject("native-adapter-unavailable");
      }
      // The manifest source is selected by trusted policy, not by an unverified feed URL.
      const envelope = await fetchManifest({ version: approvedVersion, sourceSha: approvedSourceSha, platform, arch });
      const verified = verifyReleaseManifest({
        bytes: envelope?.bytes,
        signature: envelope?.signature,
        trustedKey,
        approvedVersion,
        approvedSourceSha,
        installedVersion,
        platform,
        arch,
      });
      if (!verified.ok) return verified;
      const metadata = verifyUpdateMetadata(verified, envelope.metadata);
      if (!metadata.ok) return metadata;
      const artifact = await fetchArtifact(verified.manifest);
      if (!Buffer.isBuffer(artifact)) return reject("invalid-artifact");
      // Keep a private copy; the download adapter must not be able to mutate it later.
      const bytes = Buffer.from(artifact);
      const checked = verifyArtifactBytes(verified, verified.manifest.artifact, bytes);
      if (!checked.ok) return checked;
      if ((await verifyPublisher({ manifest: verified.manifest, bytes: Buffer.from(bytes) })) !== true) {
        return reject("publisher-unverified");
      }
      pending = { verified, bytes };
      return { ok: true, version: verified.manifest.version, sourceSha: verified.manifest.sourceSha };
    } catch {
      return reject("preparation-failed");
    } finally {
      busy = false;
    }
  }

  async function install({ confirmed = false } = {}) {
    if (busy) return reject("operation-in-progress");
    if (confirmed !== true) return reject("confirmation-required");
    if (!pending) return reject("no-verified-artifact");
    busy = true;
    // A failed or successful attempt consumes the approval; prepare again before retrying.
    const { verified, bytes } = pending;
    pending = null;
    try {
      const checked = verifyArtifactBytes(verified, verified.manifest.artifact, bytes);
      if (!checked.ok) return checked;
      if ((await verifyPublisher({ manifest: verified.manifest, bytes: Buffer.from(bytes) })) !== true) {
        return reject("publisher-unverified");
      }
      const result = await installVerifiedArtifact({ manifest: verified.manifest, bytes: Buffer.from(bytes) });
      return result === true ? { ok: true } : reject("installation-not-confirmed");
    } catch {
      return reject("installation-failed");
    } finally {
      busy = false;
    }
  }

  function discard() {
    if (busy) return reject("operation-in-progress");
    pending = null;
    return { ok: true };
  }

  return Object.freeze({ prepare, install, discard });
}

module.exports = { createVerifiedReleaseDelivery };
