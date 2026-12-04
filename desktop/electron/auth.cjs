const { app, ipcMain, safeStorage } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");

const { API_URL, ApiError, createApiClient } = require("./api.cjs");

const SMOKE_USER = {
  id: "00000000-0000-0000-0000-000000000000",
  email: "smoke@dosdane.local",
  displayName: "Smoke",
  role: "user",
};

function createAuth() {
  const file = path.join(app.getPath("userData"), "session.json");
  // deviceId reste après une déconnexion : le serveur réutilise l'appareil.
  let saved = { deviceId: null, token: null, user: null, expiresAt: null };
  let state = { status: "loading", user: null, offline: false, apiUrl: API_URL };
  const listeners = new Set();

  function setState(next) {
    state = { ...next, apiUrl: API_URL };
    listeners.forEach((listener) => listener(state));
  }

  async function persist() {
    const { token, ...rest } = saved;
    const data = { ...rest, token: null };
    if (token && safeStorage.isEncryptionAvailable()) {
      data.token = safeStorage.encryptString(token).toString("base64");
    }
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(data), "utf8");
  }

  async function load() {
    try {
      const data = JSON.parse(await fs.readFile(file, "utf8"));
      let token = null;
      if (data.token && safeStorage.isEncryptionAvailable()) {
        token = safeStorage.decryptString(Buffer.from(data.token, "base64"));
      }
      saved = { ...saved, ...data, token };
    } catch {
      // Premier lancement ou fichier illisible : on repart de zéro.
    }
  }

  const request = createApiClient({
    userAgent: `DosDane-Desktop/${app.getVersion()}`,
    token: () => saved.token,
    onExpiresAt: (value) => {
      saved.expiresAt = value;
    },
  });

  async function clearSession() {
    saved = { ...saved, token: null, user: null, expiresAt: null };
    await persist().catch(() => {});
    setState({ status: "signed-out", user: null, offline: false });
  }

  async function restore() {
    if (process.argv.includes("--smoke")) {
      setState({ status: "signed-in", user: SMOKE_USER, offline: true });
      return;
    }
    await load();
    if (!saved.token) {
      setState({ status: "signed-out", user: null, offline: false });
      return;
    }
    try {
      saved.user = await request("GET", "/auth/me");
      await persist().catch(() => {});
      setState({ status: "signed-in", user: saved.user, offline: false });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await clearSession();
      } else if (saved.user) {
        // Serveur injoignable : le suivi de posture reste local, on garde
        // la session connue et on la vérifiera au prochain lancement.
        setState({ status: "signed-in", user: saved.user, offline: true });
      } else {
        await clearSession();
      }
    }
  }

  async function login(email, password) {
    if (typeof email !== "string" || typeof password !== "string") {
      return { ok: false, error: "Email et mot de passe requis." };
    }
    try {
      saved.token = null;
      const session = await request("POST", "/auth/login", {
        email: email.trim(),
        password,
        device: { id: saved.deviceId ?? undefined, type: "desktop" },
      });
      saved = {
        deviceId: session.deviceId,
        token: session.accessToken,
        user: session.user,
        expiresAt: session.expiresAt,
      };
      await persist().catch(() => {});
      setState({ status: "signed-in", user: session.user, offline: false });
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error:
          error instanceof ApiError && error.status === 401
            ? "Email ou mot de passe incorrect."
            : error instanceof ApiError
              ? error.message
              : "Serveur injoignable, réessayez dans un instant.",
      };
    }
  }

  // Travail à finir avant de révoquer la session (ex. arrêter la session
  // d'analyse en cours tant que le jeton est encore valide).
  const beforeLogout = new Set();
  let loggingOut = null;

  async function logout() {
    loggingOut ??= (async () => {
      for (const hook of beforeLogout) await hook().catch(() => {});
      await revoke();
    })().finally(() => {
      loggingOut = null;
    });
    await loggingOut;
    return true;
  }

  async function revoke() {
    if (saved.token) {
      await request("POST", "/auth/logout").catch(() => {});
    }
    await clearSession();
  }

  // Appel authentifié pour les autres modules (analyse). Un 401 veut dire que
  // la session serveur a expiré : retour à l'écran de connexion.
  async function authorized(method, route, body) {
    if (!saved.token) throw new ApiError(401, { message: "Non connecté" });
    try {
      const data = await request(method, route, body);
      if (state.status === "signed-in" && state.offline && !process.argv.includes("--smoke")) {
        setState({ status: "signed-in", user: state.user, offline: false });
      }
      return data;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) await clearSession();
      throw error;
    }
  }

  return {
    restore,
    login,
    logout,
    request: authorized,
    onBeforeLogout: (hook) => {
      beforeLogout.add(hook);
      return () => beforeLogout.delete(hook);
    },
    // Vérifie que la session serveur est encore valide (401 → déconnexion).
    verify: () => authorized("GET", "/auth/me").then(() => true, () => false),
    deviceId: () => saved.deviceId,
    // Session transmise au site web ouvert dans la grande fenêtre.
    webSession: () =>
      state.status === "signed-in" && saved.token && !process.argv.includes("--smoke")
        ? { token: saved.token, user: saved.user }
        : null,
    smoke: () => process.argv.includes("--smoke"),
    current: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function registerAuthHandlers(auth, windowController) {
  const { trusted, current } = windowController;
  ipcMain.handle("auth:state", (event) =>
    trusted(event) ? auth.current() : null,
  );
  ipcMain.handle("auth:login", (event, email, password) =>
    trusted(event)
      ? auth.login(email, password)
      : { ok: false, error: "Refusé." },
  );
  ipcMain.handle("auth:logout", (event) =>
    trusted(event) ? auth.logout() : false,
  );
  auth.subscribe((state) => {
    const win = current();
    if (win && !win.isDestroyed()) win.webContents.send("auth:changed", state);
  });
}

module.exports = { createAuth, registerAuthHandlers };
