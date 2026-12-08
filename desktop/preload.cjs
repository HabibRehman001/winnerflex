const { contextBridge, ipcRenderer } = require("electron");

if (process.isMainFrame) {
  contextBridge.exposeInMainWorld("studioCadDesktop", {
    prompt: (message, initialValue) => ipcRenderer.sendSync("studiocad:prompt", message, initialValue),
  });
}
