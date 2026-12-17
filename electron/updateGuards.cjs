// Pure validation, SemVer, release-note sanitization, and safety-gate helpers for in-app updates.
// Must not require("electron") so unit tests can load it in plain Node.

const { isNewerStableVersion } = require("./updatePolicy.cjs");

// Release activation requires an independently reviewed source change and signed release approval.
// Never derive this gate from environment variables, renderer preferences or downloaded metadata.
const PACKAGED_RELEASE_UPDATES_APPROVED = false;
const DEFAULT_GITHUB_RELEASES_OWNER = "babindulal7";
const DEFAULT_GITHUB_RELEASES_REPO = "babin-sticker-studio-releases";
const ALLOWED_UPDATE_CHANNELS = Object.freeze(["stable", "test"]);
const SUPPORTED_DESKTOP_TARGETS = Object.freeze({
  win32: ["x64"],
  darwin: ["arm64"],
});
const MAX_RELEASE_NOTES_LENGTH = 8000;

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

function parseSemver(version) {
  if (typeof version !== "string") return null;
  const trimmed = version.trim();
  const match = SEMVER_RE.exec(trimmed);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split(".") : [],
    raw: trimmed.replace(/^v/, ""),
  };
}

function comparePrerelease(aParts, bParts) {
  if (aParts.length === 0 && bParts.length === 0) return 0;
  if (aParts.length === 0) return 1;
  if (bParts.length === 0) return -1;
  const len = Math.max(aParts.length, bParts.length);
  for (let i = 0; i < len; i++) {
    const a = aParts[i];
    const b = bParts[i];
    if (a === undefined) return -1;
    if (b === undefined) return 1;
    if (a === b) continue;
    const aNum = /^\d+$/.test(a);
    const bNum = /^\d+$/.test(b);
    if (aNum && bNum) {
      return Number(a) < Number(b) ? -1 : 1;
    }
    if (aNum !== bNum) {
      return aNum ? -1 : 1;
    }
    return a < b ? -1 : 1;
  }
  return 0;
}

function compareSemver(a, b) {
  const pa = typeof a === "string" ? parseSemver(a) : a;
  const pb = typeof b === "string" ? parseSemver(b) : b;
  if (!pa || !pb) return null;
  if (pa.major !== pb.major) return pa.major < pb.major ? -1 : 1;
  if (pa.minor !== pb.minor) return pa.minor < pb.minor ? -1 : 1;
  if (pa.patch !== pb.patch) return pa.patch < pb.patch ? -1 : 1;
  return comparePrerelease(pa.prerelease, pb.prerelease);
}

function evaluateCandidateVersion(
  candidateVersion,
  currentVersion,
  { allowPrerelease = false, allowDowngrade = false } = {}
) {
  const candidate = parseSemver(candidateVersion);
  const current = parseSemver(currentVersion);
  if (!candidate) {
    return { ok: false, reason: "invalid-candidate", message: "Update version is not valid SemVer." };
  }
  if (!current) {
    return { ok: false, reason: "invalid-current", message: "Installed version is not valid SemVer." };
  }
  if (candidate.prerelease.length > 0 && !allowPrerelease) {
    return {
      ok: false,
      reason: "prerelease-blocked",
      message: `Pre-release version ${candidate.raw} is ignored on the stable channel.`,
    };
  }
  if (!allowPrerelease && !allowDowngrade) {
    if (!isNewerStableVersion(current.raw, candidate.raw)) {
      const cmp = compareSemver(candidate, current);
      if (cmp === 0) {
        return { ok: false, reason: "up-to-date", message: "You are already on the latest version." };
      }
      if (cmp !== null && cmp < 0) {
        return {
          ok: false,
          reason: "downgrade-blocked",
          message: `Downgrade from ${current.raw} to ${candidate.raw} is blocked.`,
        };
      }
      return {
        ok: false,
        reason: "policy-rejected",
        message: `Version ${candidate.raw} does not satisfy the stable update policy.`,
      };
    }
    return { ok: true, reason: "newer", version: candidate.raw };
  }
  const cmp = compareSemver(candidate, current);
  if (cmp === 0) {
    return { ok: false, reason: "up-to-date", message: "You are already on the latest version." };
  }
  if (cmp < 0 && !allowDowngrade) {
    return {
      ok: false,
      reason: "downgrade-blocked",
      message: `Downgrade from ${current.raw} to ${candidate.raw} is blocked.`,
    };
  }
  return { ok: true, reason: "newer", version: candidate.raw };
}

const HTML_ENTITY_TEXT = Object.freeze({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " " });

// One pass, so an encoded ampersand stays text: "&amp;lt;" becomes "&lt;", not "<".
function decodeHtmlEntities(text) {
  return String(text).replace(
    /&(amp|lt|gt|quot|apos|#39|nbsp);/gi,
    (_match, name) => HTML_ENTITY_TEXT[name.toLowerCase()]
  );
}

function removeTags(text) {
  return text.replace(/<[^>]+>/g, "");
}

function stripHtmlTags(raw) {
  // Tags are removed before and after decoding, so an encoded tag such as &lt;img ...&gt; does not come back as markup.
  const withoutMarkup = removeTags(
    decodeHtmlEntities(
      removeTags(
        String(raw)
          .replace(/<\s*br\s*\/?>/gi, "\n")
          .replace(/<\/\s*(p|div|li|h[1-6]|tr)\s*>/gi, "\n")
          .replace(/<\s*li[^>]*>/gi, "• ")
      )
    )
  );
  return withoutMarkup
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function sanitizeReleaseNotes(notes) {
  if (!notes) return "";
  let text = "";
  if (Array.isArray(notes)) {
    text = notes
      .map((entry) => {
        if (!entry || typeof entry !== "object") return "";
        const ver = typeof entry.version === "string" ? entry.version.trim() : "";
        const body = typeof entry.note === "string" ? stripHtmlTags(entry.note) : "";
        if (!ver && !body) return "";
        return ver ? `v${ver.replace(/^v/, "")}\n${body}`.trim() : body;
      })
      .filter(Boolean)
      .join("\n\n");
  } else if (typeof notes === "string") {
    text = stripHtmlTags(notes);
  }
  if (text.length > MAX_RELEASE_NOTES_LENGTH) {
    return `${text.slice(0, MAX_RELEASE_NOTES_LENGTH - 1).trimEnd()}…`;
  }
  return text;
}

function validateUpdatePreferences(prefs) {
  if (!prefs || typeof prefs !== "object" || Array.isArray(prefs)) {
    return { ok: false, error: "Invalid update preferences: expected object." };
  }
  const next = {};
  if (prefs.checkOnStartup !== undefined) {
    if (typeof prefs.checkOnStartup !== "boolean") {
      return { ok: false, error: "checkOnStartup must be true or false." };
    }
    next.checkOnStartup = prefs.checkOnStartup;
  }
  if (prefs.autoDownload !== undefined) {
    if (typeof prefs.autoDownload !== "boolean") {
      return { ok: false, error: "autoDownload must be true or false." };
    }
    next.autoDownload = prefs.autoDownload;
  }
  if (prefs.channel !== undefined) {
    if (typeof prefs.channel !== "string" || !ALLOWED_UPDATE_CHANNELS.includes(prefs.channel)) {
      return { ok: false, error: "channel must be 'stable' or 'test'." };
    }
    next.channel = prefs.channel;
  }
  return { ok: true, value: next };
}

function validateInstallRequest(request) {
  if (request !== undefined && (request === null || typeof request !== "object" || Array.isArray(request))) {
    return { ok: false, blockers: ["invalid-request"], error: "Invalid install request." };
  }
  const state = request || {};
  const blockers = [];
  if (state.isPrinting === true) {
    blockers.push("A print job or PDF export is currently in progress.");
  }
  if (state.isBackupBusy === true) {
    blockers.push("A backup or restore operation is currently in progress.");
  }
  if (state.hasUnsavedChanges === true) {
    blockers.push("There are unsaved changes waiting to be saved.");
  }
  if (state.saveStatus === "saving") {
    blockers.push("Data is currently being saved to disk.");
  }
  if (state.saveStatus === "error") {
    blockers.push("The latest changes failed to save. Resolve the save error before updating.");
  }
  if (blockers.length > 0) {
    return {
      ok: false,
      blockers,
      error: `Cannot install update right now: ${blockers.join(" ")}`,
    };
  }
  return { ok: true, blockers: [] };
}

function isAllowedTestFeedUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "https:") return true;
    if (parsed.protocol === "http:" && (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function resolveUpdateFeedConfig({ isPackaged = false, env = process.env, channel = "stable" } = {}) {
  if (isPackaged && !PACKAGED_RELEASE_UPDATES_APPROVED) {
    return { mode: "disabled", reason: "Desktop update distribution has not been approved for this build." };
  }
  // Packaged builds must never accept an environment-selected update server.
  const testFeedUrl = isPackaged ? undefined : env?.BABIN_UPDATE_TEST_FEED;
  if (typeof testFeedUrl === "string" && testFeedUrl.trim()) {
    if (!isAllowedTestFeedUrl(testFeedUrl)) {
      return {
        mode: "disabled",
        reason: "Configured test update feed URL is invalid (must use HTTPS or localhost HTTP).",
      };
    }
    return {
      mode: "generic",
      provider: "generic",
      url: testFeedUrl.trim().replace(/\/+$/, ""),
      channel: channel === "test" ? "test" : "latest",
    };
  }
  if (channel === "test") {
    return {
      mode: "disabled",
      reason: "Test update channel requires a dedicated test feed configuration.",
    };
  }
  if (!isPackaged) {
    return {
      mode: "disabled",
      reason: "In-app updates are only active in packaged desktop builds.",
    };
  }
  return {
    mode: "github",
    provider: "github",
    owner: DEFAULT_GITHUB_RELEASES_OWNER,
    repo: DEFAULT_GITHUB_RELEASES_REPO,
    private: false,
    releaseType: "release",
  };
}

function isSupportedDesktopTarget(platform = process.platform, arch = process.arch) {
  const arches = SUPPORTED_DESKTOP_TARGETS[platform];
  return Boolean(arches && arches.includes(arch));
}

function classifyUpdateError(err, { isOnline = true } = {}) {
  const raw = String((err && (err.message || err)) || "Unknown update error");
  const lower = raw.toLowerCase();
  if (!isOnline || /err_internet_disconnected|enotfound|enetunreach|eai_again|offline|network/.test(lower)) {
    return {
      code: "offline",
      message: "Unable to reach the update server. Check your internet connection and try again.",
      retryable: true,
    };
  }
  if (/sha512|checksum|signature|signed|publisher|tamper|verification|code signature|not valid/.test(lower)) {
    return {
      code: "verification-failed",
      message: "Update verification failed (signature or checksum mismatch). The update was rejected for safety.",
      retryable: true,
    };
  }
  if (/downgrade/.test(lower)) {
    return {
      code: "downgrade-blocked",
      message: "Installing an older version over a newer version is not allowed.",
      retryable: false,
    };
  }
  if (/404|not found|no published versions/.test(lower)) {
    return {
      code: "feed-unavailable",
      message: "No published update release was found on the configured GitHub Releases feed yet.",
      retryable: true,
    };
  }
  return {
    code: "update-error",
    message: raw,
    retryable: true,
  };
}

module.exports = {
  DEFAULT_GITHUB_RELEASES_OWNER,
  DEFAULT_GITHUB_RELEASES_REPO,
  ALLOWED_UPDATE_CHANNELS,
  SUPPORTED_DESKTOP_TARGETS,
  MAX_RELEASE_NOTES_LENGTH,
  parseSemver,
  compareSemver,
  evaluateCandidateVersion,
  sanitizeReleaseNotes,
  validateUpdatePreferences,
  validateInstallRequest,
  isAllowedTestFeedUrl,
  resolveUpdateFeedConfig,
  isSupportedDesktopTarget,
  classifyUpdateError,
};
