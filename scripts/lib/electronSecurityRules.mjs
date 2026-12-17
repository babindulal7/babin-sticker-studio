// Rules for the desktop app's security settings, checked against the source text of
// electron/main.cjs and electron/preload.cjs. Used by tests/electronSecurity.test.js and by
// scripts/check-electron-security.mjs (run in CI). Returns a list of problems; empty means fine.

const REQUIRED_WORLD_NAMES = ["desktopPrint", "storage"];
const ALLOWED_WORLD_NAMES = ["desktopPrint", "desktopUpdate", "storage"];
const ALLOWED_CHANNELS = [
  "print:html",
  "print:pdf",
  "storage:get",
  "storage:set",
  "update:check",
  "update:download",
  "update:getState",
  "update:install",
  "update:setPreferences",
];
const ALLOWED_EVENT_CHANNELS = ["update:state"];

// Remove // and /* */ comments so a comment cannot hide or fake a setting.
function stripComments(src) {
  return String(src)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
}

function uniqueSorted(list) {
  return [...new Set(list)].sort();
}

export function checkMainSource(rawSrc) {
  const src = stripComments(rawSrc);
  const problems = [];
  const forbid = (re, msg) => {
    if (re.test(src)) problems.push(msg);
  };
  const require_ = (re, msg) => {
    if (!re.test(src)) problems.push(msg);
  };

  forbid(/nodeIntegration\s*:\s*true/, "main.cjs turns on nodeIntegration");
  forbid(/nodeIntegrationInSubFrames\s*:\s*true/, "main.cjs turns on nodeIntegrationInSubFrames");
  forbid(/contextIsolation\s*:\s*false/, "main.cjs turns off contextIsolation");
  forbid(/webSecurity\s*:\s*false/, "main.cjs turns off webSecurity");
  forbid(/allowRunningInsecureContent\s*:\s*true/, "main.cjs allows insecure content");
  forbid(/enableRemoteModule/, "main.cjs mentions enableRemoteModule");
  forbid(/@electron\/remote/, "main.cjs uses @electron/remote");
  forbid(/\{[^}]*\bremote\b[^}]*\}\s*=\s*require\(\s*["']electron["']\s*\)/, "main.cjs takes remote from electron");
  forbid(/webviewTag\s*:\s*true/, "main.cjs turns on webview tags");

  require_(/\.\.\.MAIN_WINDOW_WEB_PREFERENCES/, "main window does not use MAIN_WINDOW_WEB_PREFERENCES");
  require_(/\.\.\.PRINT_WINDOW_WEB_PREFERENCES/, "print windows do not use PRINT_WINDOW_WEB_PREFERENCES");
  require_(/setWindowOpenHandler\s*\(/, "main.cjs has no setWindowOpenHandler");
  require_(/windowOpenDecision\s*\(/, "window-open handler does not use windowOpenDecision");
  require_(/return\s*\{\s*action\s*:\s*["']deny["']\s*\}/, "window-open handler never denies");
  require_(/["']will-navigate["']/, "main.cjs does not handle will-navigate");
  require_(/navigationDecision\s*\(/, "will-navigate handler does not use navigationDecision");
  require_(/preventDefault\s*\(\s*\)/, "main.cjs never calls preventDefault on navigation");
  require_(/checkStorageKey\s*\(/, "storage key length is not checked");
  require_(/checkStorageValue\s*\(/, "storage value size is not checked");
  require_(/checkPrintPayload\s*\(/, "print payload is not checked");
  require_(/["']closed["']/, "print temporary file is not removed when the print window closes");
  require_(/isStalePrintTempFile\s*\(/, "old print temporary files are not cleaned up at start");
  require_(/resolveDevUrl\s*\(\s*app\.isPackaged/, "ELECTRON_START_URL is not gated off in packaged builds");
  forbid(/process\.env\.ELECTRON_START_URL/, "main.cjs reads ELECTRON_START_URL directly instead of resolveDevUrl");
  require_(
    /contents\.setWindowOpenHandler\s*\(/,
    "web-contents-created does not install a deny-by-default setWindowOpenHandler"
  );
  require_(/["']will-attach-webview["']/, "main.cjs does not block embedded webview tags");
  require_(/withPrintCsp\s*\(/, "print documents are written without the print Content-Security-Policy");
  require_(
    /requestSingleInstanceLock\s*\(/,
    "main.cjs does not keep a single running copy (saves would overwrite each other)"
  );

  // Every IPC handler must check who sent the message before doing anything.
  const parts = src.split(/ipcMain\.(?:handle|on|handleOnce|once)\s*\(/).slice(1);
  if (parts.length === 0) problems.push("main.cjs has no IPC handlers (unexpected)");
  parts.forEach((part) => {
    const channel = (part.match(/^\s*["']([^"']+)["']/) || [])[1] || "(unknown)";
    // Look only at the start of the handler, up to its first await or return of real work.
    const head = part.slice(0, 400);
    if (!/isTrustedSender\s*\(/.test(head)) problems.push(`IPC handler ${channel} does not check the sender first`);
  });
  const channels = uniqueSorted(parts.map((p) => (p.match(/^\s*["']([^"']+)["']/) || [])[1]).filter(Boolean));
  const extra = channels.filter((c) => !ALLOWED_CHANNELS.includes(c));
  if (extra.length) problems.push(`main.cjs handles unexpected IPC channels: ${extra.join(", ")}`);
  return problems;
}

export function checkPreloadSource(rawSrc) {
  const src = stripComments(rawSrc);
  const problems = [];
  const worlds = uniqueSorted([...src.matchAll(/exposeInMainWorld\(\s*["']([^"']+)["']/g)].map((m) => m[1]));
  const missingWorlds = REQUIRED_WORLD_NAMES.filter((w) => !worlds.includes(w));
  const extraWorlds = worlds.filter((w) => !ALLOWED_WORLD_NAMES.includes(w));
  if (missingWorlds.length || extraWorlds.length) {
    problems.push(
      `preload exposes ${worlds.join(", ") || "nothing"}; expected storage, desktopPrint, and optional desktopUpdate`
    );
  }
  const channels = uniqueSorted([...src.matchAll(/ipcRenderer\.invoke\(\s*["']([^"']+)["']/g)].map((m) => m[1]));
  const extra = channels.filter((c) => !ALLOWED_CHANNELS.includes(c));
  if (extra.length) problems.push(`preload calls unexpected IPC channels: ${extra.join(", ")}`);
  const eventChannels = uniqueSorted(
    [...src.matchAll(/ipcRenderer\.(?:on|removeListener)\(\s*["']([^"']+)["']/g)].map((m) => m[1])
  );
  const extraEvents = eventChannels.filter((c) => !ALLOWED_EVENT_CHANNELS.includes(c));
  if (extraEvents.length) problems.push(`preload listens on unexpected IPC event channels: ${extraEvents.join(", ")}`);
  if (/ipcRenderer\.(send|sendSync|once|postMessage)\b/.test(src)) {
    problems.push(
      "preload uses ipcRenderer.send/once/postMessage; only invoke and allowlisted state listeners are expected"
    );
  }
  if (/exposeInMainWorld\([^)]*,\s*ipcRenderer\s*\)/.test(src) || /:\s*ipcRenderer\s*[,}]/.test(src)) {
    problems.push("preload hands ipcRenderer itself to the page");
  }
  const requires = uniqueSorted([...src.matchAll(/require\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1]));
  const badRequires = requires.filter((r) => r !== "electron");
  if (badRequires.length) problems.push(`preload requires ${badRequires.join(", ")}; only electron is expected`);
  if (/\bremote\b/.test(src)) problems.push("preload mentions the remote module");
  return problems;
}

/** guards: the exports of electron/ipcGuards.cjs */
export function checkGuardSettings(guards) {
  const problems = [];
  const main = guards?.MAIN_WINDOW_WEB_PREFERENCES || {};
  const print = guards?.PRINT_WINDOW_WEB_PREFERENCES || {};
  if (main.contextIsolation !== true) problems.push("main window: contextIsolation must be true");
  if (main.nodeIntegration !== false) problems.push("main window: nodeIntegration must be false");
  if (main.sandbox !== true) problems.push("main window: sandbox must be true");
  if (main.webSecurity === false) problems.push("main window: webSecurity must not be false");
  if (print.contextIsolation !== true) problems.push("print window: contextIsolation must be true");
  if (print.nodeIntegration !== false) problems.push("print window: nodeIntegration must be false");
  if (print.sandbox !== true) problems.push("print window: sandbox must be true");
  if (print.webSecurity !== true) problems.push("print window: webSecurity must be true");
  if (print.allowRunningInsecureContent !== false)
    problems.push("print window: allowRunningInsecureContent must be false");
  if (!(guards?.MAX_STORAGE_KEY_LENGTH > 0 && guards.MAX_STORAGE_KEY_LENGTH <= 200))
    problems.push("storage key limit missing or above 200");
  if (!(guards?.MAX_STORAGE_VALUE_LENGTH > 0 && guards.MAX_STORAGE_VALUE_LENGTH <= 50 * 1024 * 1024)) {
    problems.push("storage value limit missing or above 50 MB");
  }
  return problems;
}

/** The page policy is added by the build config (vite.config.js); it must exist and must stay strict. */
export function checkViteConfigSource(rawSrc) {
  const src = stripComments(rawSrc);
  const problems = [];
  if (!/Content-Security-Policy/.test(src))
    problems.push("vite.config.js does not add a Content-Security-Policy to the app page");
  const policy = (src.match(/const APP_CSP\s*=\s*\[([\s\S]*?)\]\s*\.join/) || [])[1] || "";
  if (/unsafe-eval/.test(policy)) problems.push("app Content-Security-Policy allows unsafe-eval");
  if (/script-src[^"]*unsafe-inline/.test(policy)) problems.push("app Content-Security-Policy allows inline scripts");
  if (!/default-src\s+'self'/.test(policy))
    problems.push("app Content-Security-Policy does not start from default-src 'self'");
  if (/host\s*:\s*["']0\.0\.0\.0["']/.test(src))
    problems.push("vite.config.js binds the dev server to 0.0.0.0 (every network interface); use 127.0.0.1");
  return problems;
}

export function checkGuardPrintCsp(guards) {
  const csp = String(guards?.PRINT_DOCUMENT_CSP || "");
  const problems = [];
  if (!/default-src\s+'none'/.test(csp))
    problems.push("print Content-Security-Policy must start from default-src 'none'");
  if (/script-src|unsafe-eval|connect-src|https?:/.test(csp))
    problems.push("print Content-Security-Policy must not allow scripts or network");
  return problems;
}

export function checkElectronSecurity({ main, preload, guards, vite }) {
  return [
    ...checkMainSource(main),
    ...checkPreloadSource(preload),
    ...checkGuardSettings(guards),
    ...checkGuardPrintCsp(guards),
    ...(vite === undefined ? [] : checkViteConfigSource(vite)),
  ];
}
