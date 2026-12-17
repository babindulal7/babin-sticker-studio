// Isolated-Electron helper for the desktop audit. Profiles live under the session scratchpad only.
const { _electron: electron } = require('C:/Users/use/Documents/GitHub/bss-v1-1-improvements/node_modules/playwright');
const fs = require('node:fs');
const path = require('node:path');
const SCRATCH = 'C:/Users/use/AppData/Local/Temp/claude/s/737714896471/scratchpad';
const ELECTRON = 'C:/Users/use/Documents/GitHub/babin-sticker-studio/node_modules/electron/dist/electron.exe';
const ENTRY = path.join(SCRATCH, 'esave', 'entry.cjs');
const MAIN_WT = path.join(SCRATCH, 'audit-main-wt');
function rootFor(label, fresh = true) {
  const root = path.join(SCRATCH, 'dk-profiles', label);
  if (fresh) fs.rmSync(root, { recursive: true, force: true });
  fs.mkdirSync(path.join(root, 'userdata'), { recursive: true });
  return root;
}
async function launch(root, appDir = MAIN_WT, { waitMs = 2500 } = {}) {
  const app = await electron.launch({
    executablePath: ELECTRON, args: [ENTRY],
    env: { ...process.env, STICKER_TEST_ROOT: root, STICKER_APP_MAIN: path.join(appDir, 'electron', 'main.cjs'), ELECTRON_START_URL: '' },
  });
  const logs = [];
  app.process().stdout.on('data', (d) => logs.push(String(d).trim()));
  app.process().stderr.on('data', (d) => logs.push(String(d).trim()));
  const page = await app.firstWindow();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push('console.' + m.type() + ': ' + m.text().slice(0, 200)); });
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(waitMs);
  return { app, page, errors, logs };
}
const store = (root) => path.join(root, 'userdata', 'app-storage.json');
const bak = (root) => path.join(root, 'userdata', 'app-storage.bak.json');
function listStoreFiles(root) {
  const dir = path.join(root, 'userdata');
  return fs.readdirSync(dir).filter((n) => /^app-storage|update-pref|pre-update/.test(n)).map((n) => n + ' (' + fs.statSync(path.join(dir, n)).size + ' B)');
}
async function uiSummary(page) {
  return page.evaluate(() => ({
    saveStatus: document.querySelector('[data-testid="save-status"]')?.innerText || null,
    alerts: [...document.querySelectorAll('[role=alert],[role=status]')].map((e) => e.innerText.trim()).filter(Boolean).join(' | ').slice(0, 400),
    bodyStart: document.body.innerText.replace(/\s+/g, ' ').slice(0, 260),
    theme: document.documentElement.dataset.theme,
  }));
}
const mainLogs = (logs) => logs.filter((l) => l && !/Debugger|nodejs.org/.test(l)).join(' | ').slice(0, 900) || 'none';
module.exports = { launch, rootFor, store, bak, listStoreFiles, uiSummary, mainLogs, MAIN_WT, SCRATCH, fs, path };
