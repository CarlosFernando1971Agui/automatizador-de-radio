const { app } = require("electron");

function createUpdaterManager(getMainWindow) {
  let autoUpdater = null;
  let listenersAttached = false;

  const isPortable = () =>
    Boolean(process.env.PORTABLE_EXECUTABLE_FILE || process.env.PORTABLE_EXECUTABLE_DIR);

  function emit(payload) {
    const win = getMainWindow?.();
    if (win && !win.isDestroyed()) {
      win.webContents.send("mlr:updateStatus", payload);
    }
  }

  function ensureUpdater() {
    if (!app.isPackaged) {
      return { ok: false, state: "dev", message: "Modo desarrollo: actualizaciones desactivadas." };
    }
    if (isPortable()) {
      return {
        ok: false,
        state: "portable",
        message: "Version portatil: descarga la actualizacion desde Releases."
      };
    }
    if (!autoUpdater) {
      try {
        ({ autoUpdater } = require("electron-updater"));
        autoUpdater.autoDownload = false;
      } catch (err) {
        return { ok: false, state: "error", message: `electron-updater no disponible: ${err.message}` };
      }
    }
    if (!listenersAttached && autoUpdater) {
      listenersAttached = true;
      autoUpdater.on("checking-for-update", () =>
        emit({ state: "checking", message: "Buscando actualizaciones..." })
      );
      autoUpdater.on("update-available", (info) =>
        emit({
          state: "available",
          version: info?.version || "",
          message: `Nueva version disponible: ${info?.version || "nueva"}`
        })
      );
      autoUpdater.on("update-not-available", () =>
        emit({ state: "uptodate", message: "Ya tienes la ultima version instalada." })
      );
      autoUpdater.on("download-progress", (p) =>
        emit({
          state: "downloading",
          percent: Math.round(p?.percent || 0),
          message: `Descargando actualizacion: ${Math.round(p?.percent || 0)}%`
        })
      );
      autoUpdater.on("update-downloaded", (info) =>
        emit({
          state: "downloaded",
          version: info?.version || "",
          message: "Actualizacion lista. Reinicia para instalar."
        })
      );
      autoUpdater.on("error", (err) =>
        emit({
          state: "error",
          message: `Error de actualizacion: ${err?.message || err}`
        })
      );
    }
    return { ok: true };
  }

  async function checkForUpdates() {
    const status = ensureUpdater();
    if (!status.ok) {
      emit(status);
      return status;
    }
    try {
      await autoUpdater.checkForUpdates();
      return { ok: true };
    } catch (err) {
      const res = { ok: false, state: "error", message: err?.message || String(err) };
      emit(res);
      return res;
    }
  }

  async function downloadUpdate() {
    const status = ensureUpdater();
    if (!status.ok) {
      emit(status);
      return status;
    }
    try {
      await autoUpdater.downloadUpdate();
      return { ok: true };
    } catch (err) {
      const res = { ok: false, state: "error", message: err?.message || String(err) };
      emit(res);
      return res;
    }
  }

  function installUpdate() {
    const status = ensureUpdater();
    if (!status.ok) {
      emit(status);
      return status;
    }
    setImmediate(() => autoUpdater.quitAndInstall(false, true));
    return { ok: true };
  }

  return {
    checkForUpdates,
    downloadUpdate,
    installUpdate
  };
}

module.exports = { createUpdaterManager };
