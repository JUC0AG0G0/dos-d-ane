// Grande fenêtre qui affiche le site web Dos d'âne tel quel (même design,
// mêmes pages), déjà connecté avec le compte du desktop.
const { BrowserWindow, ipcMain, session, shell } = require("electron");
const path = require("node:path");
const { API_URL } = require("./api.cjs");

// En production le site et l'API partagent la même adresse (…/api). En dev,
// le site tourne à part : DOSDANE_WEB_URL=http://localhost:5180 par exemple.
const WEB_URL = (
  process.env.DOSDANE_WEB_URL || API_URL.replace(/\/api$/, "")
).replace(/\/$/, "");
const WEB_ORIGIN = new URL(WEB_URL).origin;
// Clé du store zustand du site (client/src/store/auth.store.ts).
const AUTH_KEY = "dos-d-ane.auth";
// Stockage à part du widget : le site garde ses propres permissions et on peut
// effacer sa session à la déconnexion sans toucher au reste.
const PARTITION = "persist:dosdane-web";
// Le site n'a besoin que du plein écran (vidéos) et du presse-papiers.
const WEB_PERMISSIONS = new Set(["fullscreen", "clipboard-sanitized-write"]);
// Déconnexion demandée par le site : elle passe par le desktop, qui arrête
// d'abord la session d'analyse en cours.
const LOGOUT_URLS = new Set([`${WEB_ORIGIN}/api/auth/logout`, `${API_URL}/auth/logout`]);

const sameOrigin = (url) => {
  try {
    return new URL(url).origin === WEB_ORIGIN;
  } catch {
    return false;
  }
};

function errorPage(title, text) {
  const escape = (value) => value.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const html = `<!doctype html><meta charset="utf-8"><title>Dos d'âne</title>
<body style="font-family:system-ui;background:#f2faf5;color:#18372a;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center;max-width:520px;padding:16px"><h1 style="font-size:20px">${escape(title)}</h1>
<p style="color:#718978">${escape(text)}</p>
<a href="${escape(WEB_URL)}/" style="display:inline-block;border-radius:20px;background:#119f48;color:#fff;padding:10px 20px;font-weight:600;text-decoration:none">Réessayer</a></div>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function createWebWindow({ appRoot, auth, widget, isQuitting = () => false }) {
  let win = null;
  const webSession = session.fromPartition(PARTITION);

  webSession.setPermissionCheckHandler((_contents, permission) => WEB_PERMISSIONS.has(permission));
  webSession.setPermissionRequestHandler((_contents, permission, callback) =>
    callback(WEB_PERMISSIONS.has(permission)),
  );
  webSession.webRequest.onBeforeRequest((details, callback) => {
    const url = details.url.split("?")[0];
    if (details.method === "POST" && LOGOUT_URLS.has(url)) {
      callback({ cancel: true });
      auth.logout();
      return;
    }
    callback({});
  });

  // Le preload du site demande la session au moment du chargement : seule la
  // grande fenêtre, et seulement sur l'adresse du site, la reçoit.
  ipcMain.on("web:session", (event) => {
    const trusted =
      win && !win.isDestroyed() && event.sender === win.webContents &&
      sameOrigin(event.senderFrame?.url ?? "");
    const current = trusted ? auth.webSession() : null;
    event.returnValue = current
      ? { key: AUTH_KEY, accessToken: current.token, user: current.user }
      : { key: AUTH_KEY, accessToken: null, user: null };
  });

  function hideWidget() {
    const w = widget.current();
    if (w && !w.isDestroyed()) w.hide();
  }

  function open() {
    // Déconnecté (ou mode test sans vrai compte) : on montre le widget.
    if (auth.current().status !== "signed-in" || !auth.webSession()) {
      widget.show();
      return;
    }
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      hideWidget();
      win.show();
      win.focus();
      return;
    }
    win = new BrowserWindow({
      width: 1280,
      height: 820,
      minWidth: 800,
      minHeight: 560,
      show: false,
      title: "Dos d’âne",
      icon: path.join(appRoot, "assets", "icon.ico"),
      backgroundColor: "#f2faf5",
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(appRoot, "electron", "web-preload.cjs"),
        partition: PARTITION,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
      },
    });
    win.removeMenu();
    win.once("ready-to-show", () => {
      win.maximize();
      win.show();
    });
    // Le petit widget reste au premier plan : on le cache pendant la grande
    // vue (le suivi de posture continue) et on le remet à la fermeture.
    hideWidget();
    win.on("closed", () => {
      win = null;
      // En quittant l'appli, ne jamais recréer le widget.
      const w = widget.current();
      if (!isQuitting() && w && !w.isDestroyed()) w.show();
    });
    win.webContents.on("before-input-event", (event, input) => {
      if (input.type !== "keyDown") return;
      const key = input.key.toLowerCase();
      if (key === "f11") {
        win.setFullScreen(!win.isFullScreen());
        event.preventDefault();
      } else if (key === "escape" && win.isFullScreen()) {
        win.setFullScreen(false);
        event.preventDefault();
      } else if (key === "f5" || ((input.control || input.meta) && key === "r")) {
        win.webContents.reload();
        event.preventDefault();
      }
    });
    // Les liens vers d'autres sites s'ouvrent dans le navigateur.
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (sameOrigin(url)) win.loadURL(url);
      else if (/^https?:/.test(url)) shell.openExternal(url);
      return { action: "deny" };
    });
    win.webContents.on("will-navigate", (event, url) => {
      if (sameOrigin(url) || url.startsWith("data:")) return;
      event.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    });
    win.webContents.on("did-fail-load", (_event, code, _description, url, isMainFrame) => {
      if (isMainFrame && code !== -3 && sameOrigin(url)) {
        win.loadURL(errorPage("Site Dos d’âne injoignable", `${WEB_URL} ne répond pas. Vérifiez la connexion puis réessayez.`));
      }
    });
    win.webContents.on("did-navigate", (_event, url, code) => {
      // Le site répond 200 sur toutes ses pages : une erreur ici veut dire
      // que l'adresse n'est pas celle du site (ex. DOSDANE_WEB_URL manquant).
      if (code >= 400 && sameOrigin(url)) {
        win.loadURL(errorPage(
          "Site Dos d’âne introuvable",
          `${WEB_URL} ne sert pas le site (erreur ${code}). En développement, lancez le desktop avec DOSDANE_WEB_URL : l’adresse du site web (port CLIENT_PORT de .env.dev).`,
        ));
        return;
      }
      checkLogin(url);
    });
    win.webContents.on("did-navigate-in-page", (_event, url, isMainFrame) => {
      if (isMainFrame) checkLogin(url);
    });
    win.loadURL(`${WEB_URL}/`);
  }

  // Le site affiche sa page de connexion quand son jeton est refusé : c'est
  // aussi celui du desktop, qui vérifie alors sa session (401 → déconnexion).
  function checkLogin(url) {
    if (sameOrigin(url) && new URL(url).pathname === "/login") auth.verify();
  }

  ipcMain.handle("window:web", (event) => {
    if (!widget.trusted(event) || auth.smoke() || auth.current().status !== "signed-in") {
      return false;
    }
    open();
    return true;
  });
  // Déconnexion du desktop : la grande fenêtre se ferme et le site oublie la
  // session (sinon il resterait connecté au prochain affichage).
  auth.subscribe((state) => {
    if (state.status !== "signed-out") return;
    close();
    webSession.clearStorageData({ origin: WEB_ORIGIN, storages: ["localstorage"] }).catch(() => {});
  });

  function close() {
    if (win && !win.isDestroyed()) win.close();
  }

  return { open, close, url: WEB_URL };
}

module.exports = { createWebWindow };
