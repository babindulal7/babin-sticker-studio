// Verify exact signed manifest bytes before interpreting any release fields.
// Trust anchors and expected release identity must come from trusted main-process policy,
// never from the feed, renderer, environment, or an accompanying public key.
const crypto = require("node:crypto");
const { isNewerStableVersion } = require("./updatePolicy.cjs");

const MAX_MANIFEST_BYTES = 16384;
const TARGETS = Object.freeze({ win32: { arch: "x64", suffix: ".exe" }, darwin: { arch: "arm64", suffix: ".zip" } });
const FIELDS = ["schema", "version", "sourceSha", "platform", "arch", "artifact", "size", "sha256", "sha512"];
// Only successful signature checks can create an in-process verification result.
// A copied or renderer-supplied JSON object is not a verification proof.
const verifiedResults = new WeakSet();

function reject(reason) {
  return { ok: false, reason };
}

function verifyReleaseManifest({
  bytes,
  signature,
  trustedKey,
  installedVersion,
  platform,
  arch,
  approvedVersion,
  approvedSourceSha,
} = {}) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > MAX_MANIFEST_BYTES) {
    return reject("invalid-manifest-size");
  }
  if (!Buffer.isBuffer(signature) || signature.length !== 64 || !trustedKey) return reject("missing-trust");
  if (
    !isNewerStableVersion(installedVersion, approvedVersion) ||
    typeof approvedSourceSha !== "string" ||
    !/^[a-f0-9]{40}$/.test(approvedSourceSha)
  ) {
    return reject("missing-release-approval");
  }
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
  if (manifest.version !== approvedVersion || manifest.sourceSha !== approvedSourceSha) {
    return reject("unapproved-release");
  }
  if (
    typeof manifest.artifact !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,159}$/.test(manifest.artifact) ||
    !manifest.artifact.endsWith(target.suffix) ||
    !Number.isSafeInteger(manifest.size) ||
    manifest.size <= 0 ||
    typeof manifest.sha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(manifest.sha256) ||
    typeof manifest.sha512 !== "string" ||
    !/^[A-Za-z0-9+/]{86}==$/.test(manifest.sha512) ||
    Buffer.from(manifest.sha512, "base64").toString("base64") !== manifest.sha512
  ) {
    return reject("invalid-artifact");
  }
  const verified = Object.freeze({ ok: true, manifest: Object.freeze({ ...manifest }) });
  verifiedResults.add(verified);
  return verified;
}

// Accept the exact bytes that will be handed to the installer, not a path supplied by the feed.
// Native publisher verification and protected staging of those bytes remain separate mandatory gates.
function verifyArtifactBytes(manifestResult, artifactName, bytes) {
  if (!verifiedResults.has(manifestResult) || !Buffer.isBuffer(bytes)) return reject("unverified-artifact");
  const manifest = manifestResult.manifest;
  if (!manifest || artifactName !== manifest.artifact || bytes.length !== manifest.size) {
    return reject("artifact-mismatch");
  }
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  const updaterDigest = crypto.createHash("sha512").update(bytes).digest("base64");
  return digest === manifest.sha256 && updaterDigest === manifest.sha512 ? { ok: true } : reject("artifact-mismatch");
}

// Bind the transport metadata to the signed artifact BEFORE allowing any native download.
// Restrict the transport to one exact artifact; no alternate files or web-installer packages.
function verifyUpdateMetadata(verified, info) {
  if (!verifiedResults.has(verified) || !info || info.version !== verified.manifest.version) {
    return reject("version-mismatch");
  }
  const { manifest } = verified;
  if (info.packages || !Array.isArray(info.files) || info.files.length !== 1) {
    return reject("unexpected-download-files");
  }
  const [file] = info.files;
  if (
    !file ||
    file.url !== manifest.artifact ||
    file.size !== manifest.size ||
    file.sha512 !== manifest.sha512 ||
    (info.path !== undefined && info.path !== manifest.artifact) ||
    (info.sha512 !== undefined && info.sha512 !== manifest.sha512)
  ) {
    return reject("metadata-mismatch");
  }
  return { ok: true };
}

module.exports = { verifyReleaseManifest, verifyArtifactBytes, verifyUpdateMetadata };
