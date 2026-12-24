const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  dialog,
  ipcMain,
  globalShortcut,
  nativeImage
} = require("electron");
const path = require("path");
const fs = require("fs");
const { toRelativeRadioPath, resolveRadioPath } = require("./radio-paths");
const { createUpdaterManager } = require("./updater");

const APP_TITLE = "Mundo Laboral Radio · Automatizador de Radio";

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let mainWindow = null;
let videoWindow = null;
let tray = null;
let isQuitting = false;
let isOnAir = false;

const dataDir = process.env.PORTABLE_EXECUTABLE_DIR
  ? path.join(process.env.PORTABLE_EXECUTABLE_DIR, "MLR_Datos")
  : path.join(app.getPath("userData"), "MLR_Datos");

const radioRootConfigFile = path.join(dataDir, "radio-root.json");
const updater = createUpdaterManager(() => mainWindow);

function ensureDataDir() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
}

function getRadioRoot() {
  ensureDataDir();
  try {
    if (fs.existsSync(radioRootConfigFile)) {
      const parsed = JSON.parse(fs.readFileSync(radioRootConfigFile, "utf8"));
      if (parsed?.radioRoot) return String(parsed.radioRoot);
    }
  } catch {
    // Ignora config corrupta
  }
  return "";
}

function setRadioRoot(rootPath) {
  ensureDataDir();
  const clean = rootPath ? path.resolve(String(rootPath)) : "";
  fs.writeFileSync(radioRootConfigFile, JSON.stringify({ radioRoot: clean }, null, 2), "utf8");
  return clean;
}

function sendToast(message, type = "info") {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("mlr:toast", { message: String(message || ""), type });
  }
}

function getIconPath() {
  const ico = path.join(__dirname, "assets", "icon.ico");
  const png = path.join(__dirname, "assets", "logo.png");
  if (fs.existsSync(ico)) return ico;
  return png;
}

function showCloseConfirmModal(parentWindow) {
  return new Promise((resolve) => {
    let settled = false;
    let modal = null;
    const channel = `mlr-close-choice-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const finish = (choice) => {
      if (settled) return;
      settled = true;
      ipcMain.removeListener(channel, onChoice);
      resolve(choice);
      if (modal && !modal.isDestroyed()) modal.destroy();
    };

    const onChoice = (_event, choice) => finish(choice);
    ipcMain.on(channel, onChoice);

    modal = new BrowserWindow({
      width: 454,
      height: 268,
      parent: parentWindow && !parentWindow.isDestroyed() ? parentWindow : null,
      modal: Boolean(parentWindow && !parentWindow.isDestroyed()),
      show: false,
      frame: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      icon: getIconPath(),
      backgroundColor: "#12171e",
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<style>
  *{box-sizing:border-box;user-select:none}
  body{margin:0;background:#12171e;color:#e6edf3;font:13px/1.45 "Segoe UI",Tahoma,sans-serif;border:1px solid #384454;border-radius:8px;overflow:hidden;height:100vh;display:flex;flex-direction:column}
  .hdr{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#19202a;border-bottom:1px solid #2b3440;-webkit-app-region:drag}
  .brand{font-size:12px;font-weight:700;letter-spacing:.3px;color:#f0f6fc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .brand span{color:#58a6ff;font-weight:600}
  .x{-webkit-app-region:no-drag;background:transparent;border:none;color:#8b949e;font-size:16px;cursor:pointer;padding:0 4px;line-height:1}
  .x:hover{color:#fff}
  .body{padding:14px 16px 12px;display:flex;flex-direction:column;gap:10px;flex:1}
  .lead{display:flex;align-items:center;gap:10px;font-weight:700;color:#fff;font-size:13.5px}
  .dot{width:9px;height:9px;border-radius:50%;background:#f85149;box-shadow:0 0 8px #f85149aa;flex:0 0 auto}
  .desc{margin:0;color:#9da7b3;font-size:12px}
  .actions{display:flex;flex-direction:column;gap:6px;margin-top:auto}
  button.opt{display:flex;align-items:center;justify-content:space-between;width:100%;padding:9px 12px;border-radius:6px;border:1px solid #303a47;background:#1b222c;color:#e6edf3;font:600 12.5px "Segoe UI",sans-serif;cursor:pointer;text-align:left}
  button.opt:hover{background:#242e3b;border-color:#4b5b70}
  button.opt.primary{background:#163324;border-color:#2ea043;color:#7ee787}
  button.opt.primary:hover{background:#1d4430}
  button.opt.danger:hover{background:#3a191d;border-color:#f85149;color:#ffa198}
  .hint{font-size:11px;color:#8b949e;font-weight:400}
</style>
</head>
<body>
  <div class="hdr">
    <div class="brand">Mundo Laboral Radio <span>· Automatizador de Radio</span></div>
    <button class="x" id="btnX" title="Cancelar">✕</button>
  </div>
  <div class="body">
    <div class="lead"><i class="dot"></i>La radio está transmitiendo o reproduciendo</div>
    <p class="desc">¿Deseas minimizarla a la bandeja para que siga sonando en segundo plano?</p>
    <div class="actions">
      <button class="opt primary" id="btnTray"><span>→ Minimizar a la bandeja</span><span class="hint">Sigue sonando</span></button>
      <button class="opt danger" id="btnQuit"><span>→ Cerrar de todos modos</span><span class="hint">Detiene el audio</span></button>
      <button class="opt" id="btnCancel"><span>→ Cancelar</span><span class="hint">Esc</span></button>
    </div>
  </div>
<script>
  const { ipcRenderer } = require("electron");
  const send = (v) => ipcRenderer.send(${JSON.stringify(channel)}, v);
  document.getElementById("btnTray").onclick = () => send("tray");
  document.getElementById("btnQuit").onclick = () => send("quit");
  document.getElementById("btnCancel").onclick = () => send("cancel");
  document.getElementById("btnX").onclick = () => send("cancel");
  window.addEventListener("keydown", (e) => { if (e.key === "Escape") send("cancel"); });
</script>
</body>
</html>`;

    modal.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
    modal.once("ready-to-show", () => {
      if (!settled && modal && !modal.isDestroyed()) modal.show();
    });
    modal.on("closed", () => finish("cancel"));
  });
}

function createWindow() {
  ensureDataDir();

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1024,
    minHeight: 640,
    title: APP_TITLE,
    icon: getIconPath(),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    }
  });

  mainWindow.removeMenu();
  mainWindow.loadFile(path.join(__dirname, "index.html"));

  mainWindow.webContents.on("preload-error", (_e, preloadPath, error) => {
    console.error("PRELOAD ERROR:", preloadPath, error);
    sendToast(`Error al cargar preload: ${error?.message || error}`, "error");
  });

  mainWindow.on("close", async (e) => {
    if (isQuitting) return;
    if (isOnAir) {
      e.preventDefault();
      const choice = await showCloseConfirmModal(mainWindow);
      if (choice === "tray") {
        mainWindow.hide();
      } else if (choice === "quit") {
        isQuitting = true;
        app.quit();
      }
    }
  });
}

function createTray() {
  const icon = nativeImage.createFromPath(getIconPath());
  tray = new Tray(icon.isEmpty() ? undefined : icon);
  tray.setToolTip(APP_TITLE);

  const menu = Menu.buildFromTemplate([
    {
      label: "Mostrar Estudio",
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      }
    },
    {
      label: "Detener todo (STOP)",
      click: () => mainWindow?.webContents.send("mlr:shortcut", "stop")
    },
    { type: "separator" },
    {
      label: "Salir",
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(menu);
  tray.on("double-click", () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

ipcMain.on("mlr:setOnAir", (_e, status) => {
  isOnAir = Boolean(status);
});

ipcMain.handle("mlr:getRadioRoot", async () => ({ radioRoot: getRadioRoot() }));

ipcMain.handle("mlr:setRadioRoot", async (_e, rootPath) => {
  try {
    const saved = setRadioRoot(rootPath);
    return { ok: true, radioRoot: saved };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle("mlr:pickRadioRoot", async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: "Seleccionar Carpeta Raíz de Radio",
    properties: ["openDirectory", "createDirectory"]
  });
  if (res.canceled || !res.filePaths.length) return { canceled: true };
  const saved = setRadioRoot(res.filePaths[0]);
  return { canceled: false, radioRoot: saved };
});

ipcMain.handle("mlr:resolveAudioPath", async (_e, { relPath, absPath }) => {
  return resolveRadioPath(getRadioRoot(), relPath, absPath);
});

ipcMain.handle("mlr:checkUpdates", async () => updater.checkForUpdates());
ipcMain.handle("mlr:downloadUpdate", async () => updater.downloadUpdate());
ipcMain.handle("mlr:installUpdate", async () => updater.installUpdate());

ipcMain.handle("mlr:writeNowPlaying", async (_e, text) => {
  try {
    ensureDataDir();
    const file = path.join(dataDir, "nowplaying.txt");
    fs.writeFileSync(file, String(text || ""), "utf8");
    return { ok: true, file };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle("mlr:appendDailyLog", async (_e, line) => {
  try {
    ensureDataDir();
    const logsDir = path.join(dataDir, "logs");
    if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });
    const day = new Date().toISOString().slice(0, 10);
    const file = path.join(logsDir, `mlr-${day}.txt`);
    fs.appendFileSync(file, `[${new Date().toLocaleTimeString("es-BO")}] ${line}\n`, "utf8");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle("mlr:exportReport", async (_e, filename, content) => {
  try {
    ensureDataDir();
    const reportsDir = path.join(dataDir, "reportes");
    if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });
    const safe = path.basename(String(filename || "reporte.txt")).replace(/[^a-zA-Z0-9._-]/g, "_");
    const fullPath = path.join(reportsDir, safe);
    fs.writeFileSync(fullPath, String(content || ""), "utf8");
    return { ok: true, file: fullPath };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle("mlr:saveConfigFile", async (_e, name, data) => {
  try {
    ensureDataDir();
    const safe = path.basename(String(name || "config.json"));
    fs.writeFileSync(path.join(dataDir, safe), JSON.stringify(data, null, 2), "utf8");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle("mlr:loadConfigFile", async (_e, name) => {
  try {
    ensureDataDir();
    const safe = path.basename(String(name || "config.json"));
    const p = path.join(dataDir, safe);
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, "utf8"));
  } catch {
    return null;
  }
});

ipcMain.handle("mlr:pickMusicFolder", async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: "Seleccionar carpeta de música o video",
    properties: ["openDirectory"]
  });
  if (res.canceled || !res.filePaths.length) return [];

  const folder = res.filePaths[0];
  const radioRoot = getRadioRoot();
  const audioExt = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|aiff|aif|wma)$/i;
  const videoExt = /\.(mp4|webm|mkv|mov|avi|m4v|ogv)$/i;
  const files = [];

  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const isAudio = audioExt.test(entry.name);
    const isVideo = videoExt.test(entry.name);
    if (!isAudio && !isVideo) continue;
    const fullPath = path.join(folder, entry.name);
    files.push({
      name: entry.name.replace(/\.[^.]+$/, ""),
      path: fullPath,
      relPath: toRelativeRadioPath(radioRoot, fullPath),
      url: "file:///" + fullPath.replace(/\\/g, "/"),
      isVideo
    });
  }
  return files;
});

ipcMain.handle("mlr:openVideoWindow", async (_e, videoUrl, title, startTime = 0) => {
  if (!videoUrl || String(videoUrl).startsWith("blob:")) {
    return { ok: false, error: "BLOB_NOT_SHAREABLE" };
  }
  if (videoWindow && !videoWindow.isDestroyed()) {
    videoWindow.removeAllListeners("closed");
    videoWindow.close();
  }
  const safeTime = Math.max(0, Number(startTime) || 0);
  videoWindow = new BrowserWindow({
    width: 960,
    height: 540,
    title: title || "Monitor de Video - Mundo Laboral Radio",
    icon: getIconPath(),
    autoHideMenuBar: true,
    backgroundColor: "#000000",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    }
  });
  const safeSrc = String(videoUrl).replace(/"/g, "&quot;");
  const html = `<!doctype html><html><body style="margin:0;background:#000;overflow:hidden;display:flex;align-items:center;justify-content:center;height:100vh"><video id="v" src="${safeSrc}" autoplay controls style="width:100%;height:100%;object-fit:contain"></video><script>const v=document.getElementById("v");v.addEventListener("loadedmetadata",()=>{if(${safeTime}>0)v.currentTime=${safeTime};},{once:true});</script></body></html>`;

  videoWindow.on("closed", () => {
    videoWindow = null;
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("mlr:videoWindowClosed", { resumed: true });
    }
  });

  await videoWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  return { ok: true };
});

process.on("uncaughtException", (err) => {
  console.error("UNCAUGHT EXCEPTION:", err);
  sendToast(`Error inesperado: ${err?.message || err}`, "error");
});

process.on("unhandledRejection", (reason) => {
  console.error("UNHANDLED REJECTION:", reason);
  sendToast(`Error de promesa: ${reason?.message || reason}`, "warn");
});

app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  createWindow();
  createTray();

  globalShortcut.register("CommandOrControl+Shift+X", () => {
    mainWindow?.webContents.send("mlr:shortcut", "stop");
  });
  globalShortcut.register("CommandOrControl+Alt+M", () => {
    mainWindow?.webContents.send("mlr:shortcut", "toggleAuto");
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
