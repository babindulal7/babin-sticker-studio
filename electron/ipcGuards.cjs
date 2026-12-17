// Small checks used by electron/main.cjs before it acts on a message from the app window.
// This file must not require("electron"), so the tests can load it in plain Node.

const { pathToFileURL } = require("node:url");

// Limits for what the app window may send.
const MAX_STORAGE_KEY_LENGTH = 200;
const MAX_STORAGE_VALUE_LENGTH = 50 * 1024 * 1024; // 50 MB of text: the saved logo picture is the big part
const MAX_PRINT_HTML_LENGTH = 200 * 1024 * 1024; // every label carries its logo, so big jobs run to tens of MB
const MAX_PRINT_TITLE_LENGTH = 200;

// Settings for the main app window and for print windows. main.cjs uses these, and the
// security tests check them, so a change here is caught.
const MAIN_WINDOW_WEB_PREFERENCES = Object.freeze({
  contextIsolation: true,
  nodeIntegration: false,
  // The preload uses only sandbox-compatible Electron IPC and contextBridge APIs.
  sandbox: true,
  webSecurity: true,
  allowRunningInsecureContent: false,
});

const PRINT_WINDOW_WEB_PREFERENCES = Object.freeze({
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  webSecurity: true,
  allowRunningInsecureContent: false,
});

// Print documents are plain pages: styles, fonts and pictures are all inside the HTML (data: addresses),
// and they never need scripts, network or frames. This policy is put at the top of every print document,
// so anything unexpected in a label (for example text from an imported file) cannot run or load anything.
const PRINT_DOCUMENT_CSP =
  "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'";

/** The same HTML with the print policy as the first thing in <head>. */
function withPrintCsp(html) {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${PRINT_DOCUMENT_CSP}">`;
  const source = String(html);
  const head = /<head(?:\s[^>]*)?>/i.exec(source);
  if (head) {
    const at = head.index + head[0].length;
    return source.slice(0, at) + meta + source.slice(at);
  }
  const root = /<html(?:\s[^>]*)?>/i.exec(source);
  if (root) {
    const at = root.index + root[0].length;
    return `${source.slice(0, at)}<head>${meta}</head>${source.slice(at)}`;
  }
  return meta + source;
}

/** Dev server URL is honored only outside packaged builds and only for http(s) URLs. */
function resolveDevUrl(isPackaged, env = {}) {
  if (isPackaged) return "";
  const raw = typeof env?.ELECTRON_START_URL === "string" ? env.ELECTRON_START_URL.trim() : "";
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "";
  } catch {
    return "";
  }
}

// Temporary print files are named babin-print-<pid>-<uuid>.html.
const PRINT_TEMP_FILE_RE = /^babin-print-[A-Za-z0-9-]+\.html$/;
const STALE_PRINT_FILE_AGE_MS = 24 * 60 * 60 * 1000; // one day

// URL without the #part and ?part, so the same page compares equal.
function stripUrl(url) {
  try {
    const u = new URL(String(url));
    u.hash = "";
    u.search = "";
    return u.href;
  } catch {
    return null;
  }
}

function normaliseFileUrl(url, platform) {
  const stripped = stripUrl(url);
  if (!stripped) return null;
  let out;
  try {
    out = decodeURIComponent(stripped);
  } catch {
    out = stripped;
  }
  // Windows paths ignore letter case (C:\ and c:\ are the same folder).
  return platform === "win32" ? out.toLowerCase() : out;
}

/**
 * The places the app is allowed to be loaded from:
 * - indexFilePath: the built app, dist/index.html (file://)
 * - devUrl: ELECTRON_START_URL while developing (only its origin is compared)
 */
function makeTrustedOrigins({ indexFilePath, devUrl, platform = process.platform } = {}) {
  let devOrigin = null;
  if (devUrl) {
    try {
      devOrigin = new URL(devUrl).origin;
    } catch {
      devOrigin = null;
    }
  }
  const indexUrl = indexFilePath ? normaliseFileUrl(pathToFileURL(indexFilePath).href, platform) : null;
  return { indexUrl, devOrigin, platform };
}

/** True when a message came from the app's own page, not from a print window or another site. */
function isTrustedSenderUrl(url, trusted) {
  if (!url || typeof url !== "string" || !trusted) return false;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol === "file:") {
    return Boolean(trusted.indexUrl) && normaliseFileUrl(url, trusted.platform) === trusted.indexUrl;
  }
  if (parsed.protocol === "http:" || parsed.protocol === "https:") {
    return Boolean(trusted.devOrigin) && parsed.origin === trusted.devOrigin;
  }
  return false;
}

/** The page address of whoever sent an IPC message. Null when it cannot be told. */
function senderUrlOf(event) {
  if (!event) return null;
  const frame = event.senderFrame;
  if (frame && typeof frame.url === "string") return frame.url;
  // senderFrame is null when the frame has already gone away; treat that as untrusted.
  return null;
}

function isTrustedSender(event, trusted) {
  return isTrustedSenderUrl(senderUrlOf(event), trusted);
}

/** Returns an error message, or null when the key is fine. */
function checkStorageKey(key) {
  if (typeof key !== "string") return "Storage key must be text";
  if (key.length === 0) return "Storage key is empty";
  if (key.length > MAX_STORAGE_KEY_LENGTH) return `Storage key is longer than ${MAX_STORAGE_KEY_LENGTH} characters`;
  return null;
}

/** Returns an error message, or null when the value is fine. */
function checkStorageValue(value) {
  if (typeof value !== "string") return "Storage value must be text";
  if (value.length > MAX_STORAGE_VALUE_LENGTH) return "Data is too large to save (over 50 MB)";
  return null;
}

/** Returns an error message, or null when the print request is fine. */
function checkPrintPayload(payload) {
  if (!payload || typeof payload !== "object") return "Invalid print payload: expected object";
  const { html } = payload;
  if (typeof html !== "string" || !html.trim()) return "Invalid print payload: HTML content required";
  if (html.length > MAX_PRINT_HTML_LENGTH) return "Print job is too large. Print fewer labels at a time.";
  // Optional: a landscape sheet asks the print dialog for landscape. Anything else than yes or no is refused.
  if (payload.landscape !== undefined && typeof payload.landscape !== "boolean")
    return "Invalid print payload: landscape must be yes or no";
  if (
    payload.title !== undefined &&
    (typeof payload.title !== "string" || payload.title.length > MAX_PRINT_TITLE_LENGTH)
  ) {
    return `Invalid print payload: title must be text up to ${MAX_PRINT_TITLE_LENGTH} characters`;
  }
  return null;
}

function isWebUrl(url) {
  return typeof url === "string" && /^https?:\/\//i.test(url);
}

/**
 * What to do when the page asks to open a new window:
 * "print-window" for the blank print window, "external" for a web link (open in the browser),
 * "deny" for anything else.
 */
function windowOpenDecision(url) {
  if (url === "about:blank" || url === "") return "print-window";
  if (isWebUrl(url)) return "external";
  return "deny";
}

/**
 * What to do when a window tries to go to another page:
 * "allow" for a reload of the same page, "external" for a web link, "deny" for anything else.
 */
function navigationDecision(currentUrl, targetUrl) {
  const a = stripUrl(currentUrl);
  const b = stripUrl(targetUrl);
  if (a && b && a === b) return "allow";
  if (isWebUrl(targetUrl)) return "external";
  return "deny";
}

/** True for one of our own print files that is older than a day. */
function isStalePrintTempFile(name, mtimeMs, nowMs = Date.now()) {
  if (!PRINT_TEMP_FILE_RE.test(String(name))) return false;
  if (typeof mtimeMs !== "number" || !Number.isFinite(mtimeMs)) return false;
  return nowMs - mtimeMs > STALE_PRINT_FILE_AGE_MS;
}

module.exports = {
  MAX_STORAGE_KEY_LENGTH,
  MAX_STORAGE_VALUE_LENGTH,
  MAX_PRINT_HTML_LENGTH,
  MAX_PRINT_TITLE_LENGTH,
  MAIN_WINDOW_WEB_PREFERENCES,
  PRINT_WINDOW_WEB_PREFERENCES,
  PRINT_DOCUMENT_CSP,
  PRINT_TEMP_FILE_RE,
  STALE_PRINT_FILE_AGE_MS,
  withPrintCsp,
  resolveDevUrl,
  makeTrustedOrigins,
  isTrustedSenderUrl,
  isTrustedSender,
  senderUrlOf,
  checkStorageKey,
  checkStorageValue,
  checkPrintPayload,
  windowOpenDecision,
  navigationDecision,
  isStalePrintTempFile,
};
