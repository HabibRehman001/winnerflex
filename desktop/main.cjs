const { app, BrowserWindow, Menu, ipcMain, net, protocol, session, shell } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const APP_URL = "studiocad://app/";
const PROMPT_URL = "studiocad://dialog/prompt.html";
const ROOT = path.join(__dirname, "..");
const webRoot = app.isPackaged
  ? path.join(ROOT, "renderer")
  : path.join(ROOT, "packages", "app-shell", "dist");
const devUrl = process.env.STUDIOCAD_DESKTOP_DEV_URL;
const launchUrl = !app.isPackaged && /^http:\/\/127\.0\.0\.1:\d+\/$/.test(devUrl ?? "")
  ? devUrl
  : APP_URL;
const allowedOrigin = launchUrl.slice(0, -1);
const preload = path.join(__dirname, "preload.cjs");
const securePreferences = { contextIsolation: true, sandbox: true, nodeIntegration: false };

protocol.registerSchemesAsPrivileged([
  { scheme: "studiocad", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);
app.enableSandbox();
app.setName("StudioCAD");

const contentPolicy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https:",
  "connect-src 'self' blob: data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
].join("; ");

function isAppPage(url) {
  try {
    const target = new URL(url);
    return `${target.protocol}//${target.host}` === allowedOrigin &&
      (target.pathname === "/" || target.pathname === "/index.html");
  } catch {
    return false;
  }
}

async function serveAppFile(request) {
  const url = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405 });
  try {
    if (url.href === PROMPT_URL) {
      const result = await net.fetch(pathToFileURL(path.join(__dirname, "prompt.html")).href);
      const headers = new Headers(result.headers);
      headers.set("Content-Security-Policy", contentPolicy);
      return new Response(result.body, { status: result.status, headers });
    }
    if (url.host !== "app") return new Response(null, { status: 404 });
    const requested = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    const file = path.resolve(webRoot, `.${requested}`);
    if (!file.startsWith(`${webRoot}${path.sep}`)) return new Response(null, { status: 404 });
    const result = await net.fetch(pathToFileURL(file).href, { method: request.method });
    if (!file.endsWith(".html")) return result;
    const headers = new Headers(result.headers);
    headers.set("Content-Security-Policy", contentPolicy);
    return new Response(result.body, { status: result.status, headers });
  } catch {
    return new Response(null, { status: 404 });
  }
}

let mainWindow;
let activePrompt;

function configureWindowContents(contents) {
  contents.on("will-navigate", (event, url) => {
    if (isAppPage(url)) return;
    event.preventDefault();
    if (isAppPage(contents.getURL()) && url.startsWith("mailto:")) {
      void shell.openExternal(url).catch(console.error);
    }
  });
  contents.setWindowOpenHandler(({ url }) => {
    if (!isAppPage(contents.getURL())) return { action: "deny" };
    if (isAppPage(url) && new URL(url).searchParams.get("clone") === "perspective") {
      return {
        action: "allow",
        overrideBrowserWindowOptions: { webPreferences: { ...securePreferences, preload } },
      };
    }
    if (url === "about:blank" || url.startsWith(`blob:${allowedOrigin}/`)) {
      return { action: "allow", overrideBrowserWindowOptions: { webPreferences: securePreferences } };
    }
    return { action: "deny" };
  });
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 920,
    minWidth: 800,
    minHeight: 560,
    title: "StudioCAD",
    backgroundColor: "#eef4f2",
    webPreferences: { ...securePreferences, preload },
  });
  mainWindow.on("closed", () => { mainWindow = undefined; });
  void mainWindow.loadURL(launchUrl).catch((error) => {
    console.error("Could not load StudioCAD", error);
    app.exit(1);
  });
}

// Electron does not provide window.prompt. Keep the same return value and
// cancel semantics for the CAD commands that ask for names or dimensions.
ipcMain.on("studiocad:prompt", (event, message, initialValue) => {
  const parent = BrowserWindow.fromWebContents(event.sender);
  if (!parent || event.senderFrame !== event.sender.mainFrame ||
      !isAppPage(event.senderFrame.url) || activePrompt ||
      typeof message !== "string" || typeof initialValue !== "string") {
    event.returnValue = null;
    return;
  }
  const prompt = new BrowserWindow({
    parent,
    modal: true,
    width: 460,
    height: 200,
    resizable: false,
    minimizable: false,
    maximizable: false,
    show: false,
    title: "StudioCAD",
    webPreferences: {
      ...securePreferences,
      preload: path.join(__dirname, "prompt-preload.cjs"),
    },
  });
  activePrompt = {
    window: prompt,
    message: message.slice(0, 4000),
    initialValue: initialValue.slice(0, 4000),
    value: null,
  };
  prompt.once("ready-to-show", () => prompt.show());
  prompt.once("closed", () => {
    const value = activePrompt.value;
    activePrompt = undefined;
    event.returnValue = value;
  });
  void prompt.loadURL(PROMPT_URL).catch(() => prompt.close());
});

function isPromptSender(event) {
  return activePrompt && event.sender === activePrompt.window.webContents &&
    event.senderFrame === event.sender.mainFrame && event.senderFrame.url === PROMPT_URL;
}

ipcMain.handle("studiocad:prompt-options", (event) => isPromptSender(event)
  ? { message: activePrompt.message, initialValue: activePrompt.initialValue }
  : null);

ipcMain.on("studiocad:prompt-result", (event, value) => {
  if (!isPromptSender(event) || (value !== null && typeof value !== "string")) return;
  activePrompt.value = typeof value === "string" ? value.slice(0, 4000) : null;
  activePrompt.window.close();
});

app.on("web-contents-created", (_event, contents) => configureWindowContents(contents));
app.whenReady().then(() => {
  protocol.handle("studiocad", serveAppFile);
  Menu.setApplicationMenu(null);
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
  session.defaultSession.on("will-download", (_event, item) => {
    item.setSaveDialogOptions({
      defaultPath: path.join(app.getPath("downloads"), path.basename(item.getFilename())),
      title: "Save StudioCAD file",
    });
  });
  createMainWindow();
  app.on("activate", () => { if (!mainWindow) createMainWindow(); });
}).catch((error) => {
  console.error(error);
  app.exit(1);
});

app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
