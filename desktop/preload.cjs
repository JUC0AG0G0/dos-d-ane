const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld(
  "desktop",
  Object.freeze({
    resize: (expanded) =>
      ipcRenderer.invoke(
        "window:resize",
        expanded === "login" ? "login" : expanded === true,
      ),
    close: () => ipcRenderer.invoke("window:close"),
    // Ouvre le site web complet dans une grande fenêtre de l'application.
    openWeb: () => ipcRenderer.invoke("window:web"),
    isVisible: () => ipcRenderer.invoke("window:visible"),
    onVisibility: (callback) => {
      const listener = (_event, visible) => callback(visible === true);
      ipcRenderer.on("window:visibility", listener);
      return () => ipcRenderer.removeListener("window:visibility", listener);
    },
    notify: (title, body) =>
      ipcRenderer.invoke("notice:show", String(title), String(body)),
    auth: Object.freeze({
      state: () => ipcRenderer.invoke("auth:state"),
      login: (email, password) =>
        ipcRenderer.invoke("auth:login", String(email), String(password)),
      logout: () => ipcRenderer.invoke("auth:logout"),
      onChange: (callback) => {
        const listener = (_event, state) => callback(state);
        ipcRenderer.on("auth:changed", listener);
        return () => ipcRenderer.removeListener("auth:changed", listener);
      },
    }),
    // Enregistrement des sessions sur le compte (le jeton reste côté Electron).
    analysis: Object.freeze({
      begin: () => ipcRenderer.invoke("analysis:begin"),
      pause: (id) => ipcRenderer.invoke("analysis:pause", String(id)),
      resume: (id) => ipcRenderer.invoke("analysis:resume", String(id)),
      end: (id) => ipcRenderer.invoke("analysis:end", String(id)),
      event: (id, body) => ipcRenderer.invoke("analysis:event", String(id), body),
      summary: (id, body) =>
        ipcRenderer.invoke("analysis:summary", String(id), body),
      capture: (id, body) =>
        ipcRenderer.invoke("analysis:capture", String(id), body),
      stats: () => ipcRenderer.invoke("analysis:stats"),
      tip: (type) => ipcRenderer.invoke("analysis:tip", String(type)),
      sync: () => ipcRenderer.invoke("analysis:sync"),
      // L'appli va quitter ou se déconnecter : terminer la session en cours.
      onClosing: (callback) => {
        const listener = () => callback();
        ipcRenderer.on("analysis:closing", listener);
        return () => ipcRenderer.removeListener("analysis:closing", listener);
      },
      onSync: (callback) => {
        const listener = (_event, state) => callback(state);
        ipcRenderer.on("analysis:sync-changed", listener);
        return () =>
          ipcRenderer.removeListener("analysis:sync-changed", listener);
      },
    }),
  }),
);
