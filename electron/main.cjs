const { app, BrowserWindow, ipcMain, shell } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const APP_STORE_FILE = "app-storage.json";
let storeCache = null;

async function getStorePath() {
  const userData = app.getPath("userData");
  await fs.mkdir(userData, { recursive: true });
  return path.join(userData, APP_STORE_FILE);
}

async function loadStore() {
  if (storeCache) return storeCache;
  try {
    const storePath = await getStorePath();
    const raw = await fs.readFile(storePath, "utf8");
    const parsed = JSON.parse(raw);
    storeCache = parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    storeCache = {};
  }
  return storeCache;
}

// Atomic file write to protect against power loss or crashes during save
async function saveStore(nextStore) {
  const storePath = await getStorePath();
  const tmpPath = `${storePath}.tmp-${process.pid}-${crypto.randomUUID()}`;
  storeCache = nextStore;
  await fs.writeFile(tmpPath, JSON.stringify(storeCache, null, 2), "utf8");
  await fs.rename(tmpPath, storePath);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 980,
    minWidth: 1200,
    minHeight: 720,
    autoHideMenuBar: true,
    backgroundColor: "#0F0F0F",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }

  // Strict allowlist for internal local print windows (about:blank or "")
  // External URLs are opened safely in the system browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === "about:blank" || url === "") {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 1100,
          height: 850,
          autoHideMenuBar: true,
          backgroundColor: "#FFFFFF",
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }

    if (url.startsWith("http://") || url.startsWith("https://")) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });
}

// Storage IPC
ipcMain.handle("storage:get", async (_event, key) => {
  const store = await loadStore();
  const value = store[String(key)];
  return value == null ? null : { value };
});

// Saves run one at a time. Two saves at once (a backup restore saves items, queue and settings
// together) would each start from the same old store, and the later write would drop the other's change.
let saveChain = Promise.resolve();
ipcMain.handle("storage:set", (_event, key, value) => {
  const run = saveChain.then(async () => {
    const store = await loadStore();
    await saveStore({ ...store, [String(key)]: value });
    return { ok: true };
  });
  saveChain = run.catch(() => {});
  return run;
});

// Native Desktop Printing IPC Handler
ipcMain.handle("print:html", async (_event, payload) => {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Invalid print payload: expected object" };
  }
  const { html, title = "Print Stickers" } = payload;
  if (typeof html !== "string" || !html.trim()) {
    return { ok: false, error: "Invalid print payload: HTML content required" };
  }
  // Every label carries its logo, so a big job runs to tens of MB. It is loaded from a temporary file:
  // a data: URL stops working past about 2 MB.
  if (html.length > 200 * 1024 * 1024) {
    return { ok: false, error: "Print job is too large. Print fewer labels at a time." };
  }

  let printWin = null;
  const tmpHtml = path.join(app.getPath("temp"), `babin-print-${process.pid}-${crypto.randomUUID()}.html`);
  const removeTmp = () => fs.unlink(tmpHtml).catch(() => {});
  try {
    printWin = new BrowserWindow({
      show: false,
      title: String(title),
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    await fs.writeFile(tmpHtml, html, "utf8");
    await printWin.loadFile(tmpHtml);

    // Wait deterministically for document fonts and images to load
    try {
      await printWin.webContents.executeJavaScript(`
        Promise.all([
          document.fonts ? document.fonts.ready : Promise.resolve(),
          Promise.all(Array.from(document.images).map(function(img) {
            return img.complete ? Promise.resolve() : new Promise(function(r) { img.onload = img.onerror = r; });
          }))
        ])
      `);
    } catch (_) {}

    return new Promise((resolve) => {
      printWin.webContents.print(
        {
          silent: false, // Never silently print without dialog unless explicitly configured
          printBackground: true,
          color: true,
        },
        (success, failureReason) => {
          if (printWin && !printWin.isDestroyed()) {
            printWin.close();
          }
          removeTmp();
          if (!success && failureReason !== "cancelled") {
            resolve({ ok: false, error: failureReason || "Print failed" });
          } else {
            resolve({ ok: true, cancelled: failureReason === "cancelled" });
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
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
