// Stable-channel version policy only. This is not a signature or download verifier.
function parseStableVersion(value) {
  if (
    typeof value !== "string" ||
    value.length > 50 ||
    value !== value.trim() ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)
  ) {
    return null;
  }
  const parts = value.split(".").map(Number);
  return parts.every(Number.isSafeInteger) ? parts : null;
}

function isNewerStableVersion(installed, candidate) {
  const current = parseStableVersion(installed);
  const next = parseStableVersion(candidate);
  if (!current || !next) return false;
  for (let i = 0; i < 3; i += 1) {
    if (next[i] !== current[i]) return next[i] > current[i];
  }
  return false;
}

module.exports = { isNewerStableVersion };
