const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("mlrDesktop", {
  setOnAir: (status) => ipcRenderer.send("mlr:setOnAir", Boolean(status)),
  getRadioRoot: () => ipcRenderer.invoke("mlr:getRadioRoot"),
  setRadioRoot: (rootPath) => ipcRenderer.invoke("mlr:setRadioRoot", rootPath),
  pickRadioRoot: () => ipcRenderer.invoke("mlr:pickRadioRoot"),
  resolveAudioPath: (payload) => ipcRenderer.invoke("mlr:resolveAudioPath", payload),
  checkUpdates: () => ipcRenderer.invoke("mlr:checkUpdates"),
  downloadUpdate: () => ipcRenderer.invoke("mlr:downloadUpdate"),
  installUpdate: () => ipcRenderer.invoke("mlr:installUpdate"),
  writeNowPlaying: (text) => ipcRenderer.invoke("mlr:writeNowPlaying", text),
  appendDailyLog: (line) => ipcRenderer.invoke("mlr:appendDailyLog", line),
  exportReport: (filename, content) => ipcRenderer.invoke("mlr:exportReport", filename, content),
  saveConfigFile: (name, data) => ipcRenderer.invoke("mlr:saveConfigFile", name, data),
  loadConfigFile: (name) => ipcRenderer.invoke("mlr:loadConfigFile", name),
  pickMusicFolder: () => ipcRenderer.invoke("mlr:pickMusicFolder"),
  openVideoWindow: (videoUrl, title, startTime = 0) =>
    ipcRenderer.invoke("mlr:openVideoWindow", videoUrl, title, startTime),
  onGlobalShortcut: (cb) => {
    const handler = (_e, action) => cb(action);
    ipcRenderer.on("mlr:shortcut", handler);
    return () => ipcRenderer.removeListener("mlr:shortcut", handler);
  },
  onVideoWindowClosed: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on("mlr:videoWindowClosed", handler);
    return () => ipcRenderer.removeListener("mlr:videoWindowClosed", handler);
  },
  onUpdateStatus: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on("mlr:updateStatus", handler);
    return () => ipcRenderer.removeListener("mlr:updateStatus", handler);
  },
  onToast: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on("mlr:toast", handler);
    return () => ipcRenderer.removeListener("mlr:toast", handler);
  }
});
