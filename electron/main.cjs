const { app, BrowserWindow, ipcMain, net, shell } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { isolatePackagedMacAcceptance } = require("./packagedMacAcceptance.cjs");
isolatePackagedMacAcceptance(app);
const {
  MAIN_WINDOW_WEB_PREFERENCES,
  PRINT_WINDOW_WEB_PREFERENCES,
  makeTrustedOrigins,
  isTrustedSender,
  checkStorageKey,
  checkStorageValue,
  checkPrintPayload,
  windowOpenDecision,
  navigationDecision,
  isStalePrintTempFile,
  withPrintCsp,
  resolveDevUrl,
} = require("./ipcGuards.cjs");
const { createFileStore } = require("./fileStore.cjs");
const { createUpdateManager } = require("./updater.cjs");
const { createUpdateInterlock } = require("./updateInterlock.cjs");
const updateInterlock = createUpdateInterlock();
const updateBusy = () => ({ ok: false, error: "An update is preparing to restart. Changes and printing are locked." });

// Saved data lives in the app's data folder (on Windows %APPDATA%\<productName>\app-storage.json,
// on Mac ~/Library/Application Support/<productName>/app-storage.json).
const APP_STORE_FILE = "app-storage.json";
const APP_INDEX_FILE = path.join(__dirname, "..", "dist", "index.html");
const DEV_URL = resolveDevUrl(app.isPackaged, process.env);

const store = createFileStore({
  getDir: () => app.getPath("userData"),
  fileName: APP_STORE_FILE,
});

// Only the app's own page may use storage and printing.
const trustedOrigins = makeTrustedOrigins({ indexFilePath: APP_INDEX_FILE, devUrl: DEV_URL });

function rejectSender(channel) {
  console.warn(`Blocked ${channel} request from an unknown page`);
  return { ok: false, error: "Request blocked: it did not come from the app window" };
}

function openExternalSafely(url) {
  shell.openExternal(url).catch(() => {});
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 640,
    minHeight: 480,
    autoHideMenuBar: true,
    backgroundColor: "#F7F7F8",
    webPreferences: {
      ...MAIN_WINDOW_WEB_PREFERENCES,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });

  if (DEV_URL) {
    win.loadURL(DEV_URL);
  } else {
    win.loadFile(APP_INDEX_FILE);
  }

  // Strict allowlist for internal local print windows (about:blank or "")
  // External URLs are opened safely in the system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    const decision = windowOpenDecision(url);
    if (decision === "print-window") {
      if (updateInterlock.isInstalling()) return { action: "deny" };
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 1100,
          height: 850,
          autoHideMenuBar: true,
          backgroundColor: "#FFFFFF",
          webPreferences: { ...PRINT_WINDOW_WEB_PREFERENCES },
        },
      };
    }
    if (decision === "external") openExternalSafely(url);
    return { action: "deny" };
  });
}

// No window may leave the app's page: web links open in the normal browser, anything else is blocked.
// Reloading the same page (for example during development) is still allowed.
app.on("web-contents-created", (_event, contents) => {
  // Deny popups by default on every window (printWin, pdfWin, and any child window); createWindow overrides main.
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  contents.on("will-navigate", (event, url) => {
    const decision = navigationDecision(contents.getURL(), url);
    if (decision === "allow") return;
    event.preventDefault();
    if (decision === "external") openExternalSafely(url);
  });
  // Pages must not create embedded web views.
  contents.on("will-attach-webview", (event) => event.preventDefault());
});

// Storage IPC
ipcMain.handle("storage:get", async (event, key) => {
  if (!isTrustedSender(event, trustedOrigins)) return null;
  if (checkStorageKey(key)) return null;
  try {
    const data = await store.load();
    const value = data[key];
    return value == null ? null : { value };
  } catch (err) {
    // The app falls back to its browser copy when this returns nothing. The error is also sent back, so a
    // caller that must not treat a failed read as an empty store (the job history) can tell the two apart.
    console.warn("Could not read saved data:", err);
    return { error: String(err?.message || err) };
  }
});

// Saves run one at a time. Two saves at once (a backup restore saves items, queue and settings
// together) would each start from the same old store, and the later write would drop the other's change.
let saveChain = Promise.resolve();
const flushSaves = () => saveChain.catch(() => {});
// Saves started and not yet finished. Quitting waits for them (see before-quit below).
let savesInFlight = 0;

const updateManager = createUpdateManager({
  app,
  net,
  BrowserWindow,
  storeFileName: APP_STORE_FILE,
  flushSaves,
});

ipcMain.handle("update:getState", async (event) => {
  if (!isTrustedSender(event, trustedOrigins)) return rejectSender("update:getState");
  return { ok: true, state: updateManager.getSnapshot() };
});

ipcMain.handle("update:check", async (event) => {
  if (!isTrustedSender(event, trustedOrigins)) return rejectSender("update:check");
  return updateManager.checkForUpdates();
});

ipcMain.handle("update:download", async (event) => {
  if (!isTrustedSender(event, trustedOrigins)) return rejectSender("update:download");
  return updateManager.downloadUpdate();
});

ipcMain.handle("update:install", async (event, safetyContext) => {
  if (!isTrustedSender(event, trustedOrigins)) return rejectSender("update:install");
  // Existing secondary print windows can still contain an open system print dialog.
  if (BrowserWindow.getAllWindows().some((win) => win.webContents !== event.sender)) {
    return { ok: false, error: "Close other windows before installing an update." };
  }
  const unlock = updateInterlock.beginInstall();
  if (!unlock) return { ok: false, error: "Printing, saving or a failed save must be resolved before updating." };
  let restarting = false;
  try {
    const result = await updateManager.installUpdate(safetyContext);
    restarting = result.ok === true;
    return result;
  } finally {
    // On success retain the exclusive lock until the installer restarts the process.
    if (!restarting) unlock();
  }
});

ipcMain.handle("update:setPreferences", async (event, prefs) => {
  if (!isTrustedSender(event, trustedOrigins)) return rejectSender("update:setPreferences");
  return updateManager.setPreferences(prefs);
});
ipcMain.handle("storage:set", (event, key, value) => {
  if (!isTrustedSender(event, trustedOrigins)) return rejectSender("storage:set");
  const problem = checkStorageKey(key) || checkStorageValue(value);
  if (problem) return { ok: false, error: problem };

  const release = updateInterlock.beginOperation();
  if (!release) return updateBusy();
  savesInFlight += 1;
  const run = saveChain
    .then(async () => {
      try {
        const current = await store.load();
        await store.write({ ...current, [key]: value });
        updateInterlock.recordSaveResult(key, true);
        return { ok: true };
      } catch (err) {
        // The previous save file is still in place; tell the app so it can warn the user.
        updateInterlock.recordSaveResult(key, false);
        console.warn("Could not save data:", err);
        return { ok: false, error: (err && err.message) || "Could not save data" };
      }
    })
    .finally(() => {
      savesInFlight -= 1;
      release();
    });
  saveChain = run.catch(() => {});
  return run;
});

// A save still being written when the app quits is cut off, because the process exits without finishing it. The
// page-hide flush sends a change made just before the window closes, so quitting waits for the saves in flight, for
// at most QUIT_SAVE_WAIT_MS so a stuck write cannot hang the app. Closing the last window quits through app.quit(),
// so that case is covered too. With nothing in flight, quitting is unchanged.
const QUIT_SAVE_WAIT_MS = 3000;
let quitTimer = null;
let quitMayProceed = false;
function quitAfterSaves() {
  if (!quitTimer) return;
  clearTimeout(quitTimer);
  quitTimer = null;
  quitMayProceed = true;
  app.quit();
}
app.on("before-quit", (event) => {
  if (quitMayProceed || savesInFlight === 0) return;
  event.preventDefault();
  if (quitTimer) return;
  quitTimer = setTimeout(() => {
    if (savesInFlight > 0) console.warn("The app quit before a save finished; the previous save file is kept.");
    quitAfterSaves();
  }, QUIT_SAVE_WAIT_MS);
  flushSaves().then(quitAfterSaves);
});

// Waits until a loaded print page has its document fonts and images, so a print or PDF has them all.
async function waitForPrintReady(win) {
  try {
    await win.webContents.executeJavaScript(`
      Promise.all([
        document.fonts ? document.fonts.ready : Promise.resolve(),
        Promise.all(Array.from(document.images).map(function(img) {
          return img.complete ? Promise.resolve() : new Promise(function(r) { img.onload = img.onerror = r; });
        }))
      ])
    `);
  } catch (_) {}
}

// Native Desktop Printing IPC Handler
ipcMain.handle("print:html", async (event, payload) => {
  if (!isTrustedSender(event, trustedOrigins)) return rejectSender("print:html");
  const problem = checkPrintPayload(payload);
  if (problem) return { ok: false, error: problem };
  const { html, title = "Print Stickers" } = payload;
  // A landscape sheet's @page is wider than it is tall: the dialog must start in landscape to match it.
  const landscape = payload.landscape === true;

  // Every label carries its logo, so a big job runs to tens of MB. It is loaded from a temporary file:
  // a data: URL stops working past about 2 MB.
  let printWin = null;
  const tmpHtml = path.join(app.getPath("temp"), `babin-print-${process.pid}-${crypto.randomUUID()}.html`);
  let tmpRemoved = false;
  const removeTmp = () => {
    if (tmpRemoved) return;
    tmpRemoved = true;
    fs.unlink(tmpHtml).catch(() => {});
  };
  const release = updateInterlock.beginOperation();
  if (!release) return updateBusy();
  try {
    printWin = new BrowserWindow({
      show: false,
      title: String(title),
      webPreferences: { ...PRINT_WINDOW_WEB_PREFERENCES },
    });
    // However the print window ends, its temporary file goes with it.
    printWin.on("closed", removeTmp);

    await fs.writeFile(tmpHtml, withPrintCsp(html), "utf8");
    await printWin.loadFile(tmpHtml);
    await waitForPrintReady(printWin);

    // await: a failed print must reach the catch below, so the print window and its temporary file are cleaned up.
    return await new Promise((resolve) => {
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        if (printWin && !printWin.isDestroyed()) printWin.close();
        removeTmp();
        resolve(result);
      };
      // If the window is closed before the print dialog answers, do not leave the app waiting.
      printWin.once("closed", () => finish({ ok: false, error: "Print window was closed" }));
      printWin.webContents.print(
        {
          silent: false, // Never silently print without dialog unless explicitly configured
          printBackground: true,
          color: true,
          landscape,
        },
        (success, failureReason) => {
          if (!success && failureReason !== "cancelled") {
            finish({ ok: false, error: failureReason || "Print failed" });
          } else {
            finish({ ok: true, cancelled: failureReason === "cancelled" });
          }
        }
      );
    });
  } catch (err) {
    if (printWin && !printWin.isDestroyed()) {
      printWin.close();
    }
    removeTmp();
    return { ok: false, error: err.message || "Desktop print error" };
  } finally {
    release();
  }
});

// PDF of a print document (ST-10): the same page the print uses, written by Chromium's PDF writer.
// Nothing is printed. The bytes go back to the app, which pairs the PDF with its cut files.
ipcMain.handle("print:pdf", async (event, payload) => {
  if (!isTrustedSender(event, trustedOrigins)) return rejectSender("print:pdf");
  const problem = checkPrintPayload(payload);
  if (problem) return { ok: false, error: problem };
  const { html, title = "Babin job" } = payload;

  let pdfWin = null;
  const tmpHtml = path.join(app.getPath("temp"), `babin-print-${process.pid}-${crypto.randomUUID()}.html`);
  let tmpRemoved = false;
  const removeTmp = () => {
    if (tmpRemoved) return;
    tmpRemoved = true;
    fs.unlink(tmpHtml).catch(() => {});
  };
  const release = updateInterlock.beginOperation();
  if (!release) return updateBusy();
  try {
    pdfWin = new BrowserWindow({
      show: false,
      title: String(title),
      webPreferences: { ...PRINT_WINDOW_WEB_PREFERENCES },
    });
    pdfWin.on("closed", removeTmp);
    await fs.writeFile(tmpHtml, withPrintCsp(html), "utf8");
    await pdfWin.loadFile(tmpHtml);
    await waitForPrintReady(pdfWin);
    // Each page takes the size its @page rule gives, so the PDF pages are the planned sheets.
    const bytes = await pdfWin.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
    });
    return { ok: true, bytes };
  } catch (err) {
    return { ok: false, error: (err && err.message) || "PDF export failed" };
  } finally {
    try {
      if (pdfWin && !pdfWin.isDestroyed()) pdfWin.close();
      removeTmp();
    } finally {
      release();
    }
  }
});

// Remove print files left behind by a crash or power cut (older than one day).
async function removeStalePrintFiles() {
  try {
    const dir = app.getPath("temp");
    const names = await fs.readdir(dir);
    const now = Date.now();
    await Promise.all(
      names
        .filter((name) => name.startsWith("babin-print-"))
        .map(async (name) => {
          const full = path.join(dir, name);
          try {
            const st = await fs.stat(full);
            if (st.isFile() && isStalePrintTempFile(name, st.mtimeMs, now)) await fs.unlink(full);
          } catch (_) {}
        })
    );
  } catch (_) {}
}

// Only one copy of the app may run. Each copy keeps the save file in memory after its first read, so a
// second copy's saves would silently overwrite the first copy's changes. A second launch brings the
// first copy's window forward and exits.
const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();
    removeStalePrintFiles();
    updateManager.init().catch((err) => {
      console.warn("Updater init failed:", err?.message || err);
    });
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
