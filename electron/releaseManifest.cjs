// Verify exact signed manifest bytes before interpreting any release fields.
// Trust anchors and expected release identity must come from trusted main-process policy,
// never from the feed, renderer, environment, or an accompanying public key.
const crypto = require("node:crypto");
const { isNewerStableVersion } = require("./updatePolicy.cjs");

const MAX_MANIFEST_BYTES = 16384;
const TARGETS = Object.freeze({ win32: { arch: "x64", suffix: ".exe" }, darwin: { arch: "arm64", suffix: ".zip" } });
const FIELDS = ["schema", "version", "sourceSha", "platform", "arch", "artifact", "size", "sha256"];

function reject(reason) {
  return { ok: false, reason };
}

function verifyReleaseManifest({ bytes, signature, trustedKey, installedVersion, platform, arch } = {}) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > MAX_MANIFEST_BYTES) {
    return reject("invalid-manifest-size");
  }
  if (!Buffer.isBuffer(signature) || signature.length !== 64 || !trustedKey) return reject("missing-trust");
  try {
    const key = trustedKey instanceof crypto.KeyObject ? trustedKey : crypto.createPublicKey(trustedKey);
    if (key.type !== "public" || key.asymmetricKeyType !== "ed25519" || !crypto.verify(null, bytes, key, signature)) {
      return reject("invalid-signature");
    }
  } catch {
    return reject("invalid-signature");
  }
  let manifest;
  try {
    manifest = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return reject("invalid-manifest");
  }
  if (
    !manifest ||
    typeof manifest !== "object" ||
    Array.isArray(manifest) ||
    Object.keys(manifest).length !== FIELDS.length ||
    FIELDS.some((field) => !Object.hasOwn(manifest, field)) ||
    manifest.schema !== 1
  ) {
    return reject("invalid-schema");
  }
  const target = Object.hasOwn(TARGETS, platform) ? TARGETS[platform] : null;
  if (!target || target.arch !== arch || manifest.platform !== platform || manifest.arch !== arch) {
    return reject("wrong-target");
  }
  if (!isNewerStableVersion(installedVersion, manifest.version)) return reject("invalid-version");
  if (typeof manifest.sourceSha !== "string" || !/^[a-f0-9]{40}$/.test(manifest.sourceSha)) {
    return reject("invalid-source");
  }
  if (
    typeof manifest.artifact !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]{0,159}$/.test(manifest.artifact) ||
    !manifest.artifact.endsWith(target.suffix) ||
    !Number.isSafeInteger(manifest.size) ||
    manifest.size <= 0 ||
    typeof manifest.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(manifest.sha256)
  ) {
    return reject("invalid-artifact");
  }
  return { ok: true, manifest: Object.freeze({ ...manifest }) };
}

// Accept the exact bytes that will be handed to the installer, not a path supplied by the feed.
// Native publisher verification and protected staging of those bytes remain separate mandatory gates.
function verifyArtifactBytes(manifestResult, artifactName, bytes) {
  if (!manifestResult?.ok || !Buffer.isBuffer(bytes)) return reject("unverified-artifact");
  const manifest = manifestResult.manifest;
  if (!manifest || artifactName !== manifest.artifact || bytes.length !== manifest.size) {
    return reject("artifact-mismatch");
  }
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  return digest === manifest.sha256 ? { ok: true } : reject("artifact-mismatch");
}

module.exports = { verifyReleaseManifest, verifyArtifactBytes };
