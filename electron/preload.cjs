const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("storage", {
  get: (key) => ipcRenderer.invoke("storage:get", key),
  set: (key, value) => ipcRenderer.invoke("storage:set", key, value),
});

contextBridge.exposeInMainWorld("desktopPrint", {
  isElectron: true,
  printHtml: (payload) => ipcRenderer.invoke("print:html", payload),
  printPdf: (payload) => ipcRenderer.invoke("print:pdf", payload),
});

contextBridge.exposeInMainWorld("desktopUpdate", {
  isSupported: true,
  getState: () => ipcRenderer.invoke("update:getState"),
  check: () => ipcRenderer.invoke("update:check"),
  download: () => ipcRenderer.invoke("update:download"),
  install: (safetyContext) => ipcRenderer.invoke("update:install", safetyContext),
  setPreferences: (prefs) => ipcRenderer.invoke("update:setPreferences", prefs),
  subscribe: (listener) => {
    if (typeof listener !== "function") return () => {};
    const wrapped = (_event, state) => listener(state);
    ipcRenderer.on("update:state", wrapped);
    return () => {
      ipcRenderer.removeListener("update:state", wrapped);
    };
  },
});
