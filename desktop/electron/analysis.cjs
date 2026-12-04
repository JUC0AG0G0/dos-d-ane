// Sessions d'analyse côté serveur : création, alertes, résumés de 5 min et
// points du squelette. Les routes sont celles qu'utilise déjà le Raspberry Pi
// (server/src/analysis/*.controller.ts) ; rien n'est ajouté au serveur.
const { app, ipcMain } = require("electron");
const path = require("node:path");
const { createOutbox } = require("./outbox.cjs");
const { isId, cleanEvent, cleanSummary, cleanCapture } = require("./analysis-input.cjs");

const SMOKE_SESSION = "00000000-0000-4000-8000-000000000000";
// Conseils du serveur (GET /advice/posture-tips) utiles pour chaque alerte.
const TIP_FOR = {
  FORWARD_HEAD: "ecran",
  TRUNK_FORWARD: "dossier",
  TRUNK_BACKWARD: "dossier",
  IMMOBILE: "pauses",
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitUntil(condition, ms) {
  for (let left = ms; left > 0 && !condition(); left -= 50) await wait(50);
}

function createAnalysis(auth) {
  const listeners = new Set();
  // Dernier compte connecté : un arrêt de session produit pendant une
  // déconnexion (jeton expiré) reste en file et part à la reconnexion.
  let lastUser = null;
  const outbox = createOutbox({
    file: path.join(app.getPath("userData"), "outbox.json"),
    send: (method, route, body) => auth.request(method, route, body),
    owner: () => {
      const state = auth.current();
      if (state.status === "signed-in" && state.user?.id) lastUser = state.user.id;
      return lastUser;
    },
    onChange: (state) => listeners.forEach((listener) => listener(state)),
  });
  let tips = null;
  // Session serveur en cours sur ce PC, et moyen de demander à l'interface
  // de la terminer (dernier résumé, fin des alertes, puis stop).
  let openId = null;
  let requestClose = () => {};

  auth.subscribe((state) => {
    if (state.status === "signed-in") outbox.flush();
    else tips = null;
  });

  const queue = (route, body) =>
    auth.smoke() ? true : outbox.add("POST", route, body);

  // Session restée ouverte sur le serveur (appli fermée brutalement, coupure) :
  // le serveur refuse alors de démarrer une nouvelle capture sur cet appareil.
  async function releaseStaleSessions(currentId) {
    const deviceId = auth.deviceId();
    if (!deviceId) return;
    const open = await auth.request("GET", "/analysis-sessions?status=open&limit=20");
    // Une préparation (setup) ne bloque pas la capture : on n'y touche pas.
    const ignore = (error) => {
      if (error?.status !== 404 && error?.status !== 409) throw error;
    };
    for (const session of Array.isArray(open) ? open : []) {
      if (session.id === currentId || session.status === "setup") continue;
      const devices = session.devices ?? [];
      const mine = devices.find((device) => device.id === deviceId && !device.leftAt);
      if (!mine) continue;
      const others = devices.filter((device) => device.id !== deviceId && !device.leftAt);
      // Seul ce PC y capturait : on l'arrête. Sinon on retire seulement ce PC,
      // pour ne pas couper un Raspberry Pi lancé depuis le site.
      if (others.length) {
        await auth.request("DELETE", `/analysis-sessions/${session.id}/devices/${deviceId}`).catch(ignore);
      } else {
        await auth.request("POST", `/analysis-sessions/${session.id}/stop`).catch(ignore);
      }
    }
  }

  // Démarrage en cours : une sortie ou une déconnexion l'attend, pour ne pas
  // laisser sur le serveur une session créée mais jamais terminée.
  let beginning = null;

  function begin() {
    beginning ??= startSession().finally(() => {
      beginning = null;
    });
    return beginning;
  }

  async function startSession() {
    if (auth.smoke()) return { ok: true, id: SMOKE_SESSION };
    let session;
    try {
      // Un arrêt encore en file (session précédente) doit partir avant.
      await outbox.flushWithin(3000);
      // Sans deviceIds, le serveur ajoute l'appareil qui appelle (ce PC).
      session = await auth.request("POST", "/analysis-sessions", {});
      if (!session?.devices?.length) {
        await auth.request("DELETE", `/analysis-sessions/${session.id}`).catch(() => {});
        return { ok: false, offline: false, error: "Ce compte ne peut pas enregistrer depuis cet ordinateur." };
      }
      try {
        await auth.request("POST", `/analysis-sessions/${session.id}/start`);
      } catch (error) {
        if (error?.status !== 409) throw error;
        await releaseStaleSessions(session.id);
        await auth.request("POST", `/analysis-sessions/${session.id}/start`);
      }
      openId = session.id;
      return { ok: true, id: session.id };
    } catch (error) {
      if (session?.id) {
        await auth.request("DELETE", `/analysis-sessions/${session.id}`).catch(() => {});
      }
      return {
        ok: false,
        offline: !error?.status,
        error: error?.status
          ? error.message
          : "Serveur injoignable : la session reste sur cet ordinateur.",
      };
    }
  }

  function end(id) {
    if (!isId(id)) return false;
    if (id === openId) openId = null;
    return queue(`/analysis-sessions/${id}/stop`);
  }

  /**
   * Avant de quitter ou de se déconnecter : l'interface termine la session
   * (résumé et alertes), sinon on envoie au moins le stop ; puis on vide la
   * file aussi vite que possible.
   */
  async function closeOpen(ms = 3000) {
    if (auth.smoke()) return;
    if (beginning) await Promise.race([beginning, wait(3000)]);
    if (openId) {
      requestClose();
      await waitUntil(() => !openId, 1500);
      if (openId) end(openId);
    }
    await outbox.flushWithin(ms);
  }

  async function stats() {
    if (auth.smoke()) {
      return { thisWeek: { sessions: 3, durationSeconds: 5400, captures: 120 }, lastWeek: { sessions: 2 } };
    }
    try {
      return await auth.request("GET", "/analysis-sessions/stats");
    } catch {
      return null;
    }
  }

  async function tip(type) {
    const key = TIP_FOR[type];
    if (!key || auth.smoke()) return null;
    if (!tips) {
      try {
        const list = await auth.request("GET", "/advice/posture-tips");
        tips = Array.isArray(list) ? list : [];
      } catch {
        return null;
      }
    }
    const found = tips.find((item) => item?.key === key);
    return found ? { title: String(found.title ?? ""), text: String(found.shortText ?? "") } : null;
  }

  return {
    begin,
    pause: (id) => isId(id) && queue(`/analysis-sessions/${id}/pause`),
    resume: (id) => isId(id) && queue(`/analysis-sessions/${id}/resume`),
    end,
    closeOpen,
    hasOpen: () => openId !== null,
    setRequestClose: (fn) => {
      requestClose = fn;
    },
    event(id, body) {
      const event = cleanEvent(body);
      return isId(id) && !!event && queue(`/analysis-sessions/${id}/events`, event);
    },
    summary(id, body) {
      const summary = cleanSummary(body);
      return isId(id) && !!summary && queue(`/analysis-sessions/${id}/summaries`, summary);
    },
    capture(id, body) {
      const capture = cleanCapture(body);
      return isId(id) && !!capture && queue(`/analysis-sessions/${id}/captures`, capture);
    },
    stats,
    tip,
    sync: () => (auth.smoke() ? { pending: 0, status: "idle" } : outbox.state()),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function registerAnalysisHandlers(analysis, windowController) {
  const { trusted, current } = windowController;
  const handle = (channel, run, refused = false) =>
    ipcMain.handle(channel, (event, ...args) => (trusted(event) ? run(...args) : refused));

  handle("analysis:begin", () => analysis.begin(), { ok: false, offline: false, error: "Refusé." });
  handle("analysis:pause", (id) => analysis.pause(id));
  handle("analysis:resume", (id) => analysis.resume(id));
  handle("analysis:end", (id) => analysis.end(id));
  handle("analysis:event", (id, body) => analysis.event(id, body));
  handle("analysis:summary", (id, body) => analysis.summary(id, body));
  handle("analysis:capture", (id, body) => analysis.capture(id, body));
  handle("analysis:stats", () => analysis.stats(), null);
  handle("analysis:tip", (type) => analysis.tip(type), null);
  handle("analysis:sync", () => analysis.sync(), null);
  analysis.setRequestClose(() => {
    const win = current();
    if (win && !win.isDestroyed()) win.webContents.send("analysis:closing");
  });
  analysis.subscribe((state) => {
    const win = current();
    if (win && !win.isDestroyed()) win.webContents.send("analysis:sync-changed", state);
  });
}

module.exports = { createAnalysis, registerAnalysisHandlers };
