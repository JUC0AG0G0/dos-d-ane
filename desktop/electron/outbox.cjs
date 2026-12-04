// File d'envoi vers le serveur, gardée sur disque : un résumé ou une alerte
// produits hors ligne partent dès que le serveur répond (même principe que la
// file SQLite du Raspberry Pi). Les clientId stables évitent les doublons.
const fs = require("node:fs/promises");
const path = require("node:path");

const MAX_ITEMS = 5000;
const RETRY_MIN_MS = 2000;
const RETRY_MAX_MS = 30000;
// Une capture de points n'est utile que pendant la session : on abandonne
// vite plutôt que de bloquer les messages importants derrière elle.
const CAPTURE_ATTEMPTS = 5;

const isCapture = (item) => /\/captures$/.test(item?.route ?? "");

/** Que faire d'un message après un essai d'envoi. */
function outcome(error, item) {
  if (!error) return "done";
  const status = error.status;
  // Délai dépassé : le serveur a peut-être enregistré la capture. La renvoyer
  // créerait un doublon (les captures n'ont pas d'identifiant client).
  if (isCapture(item) && error.name === "TimeoutError") return "drop";
  if (isCapture(item) && (item.attempts ?? 0) >= CAPTURE_ATTEMPTS) return "drop";
  // Session expirée : on garde le message pour après la reconnexion.
  if (status === 401) return "hold";
  // Réseau coupé, délai dépassé ou serveur en panne : on réessaie plus tard.
  if (status === undefined || status === 408 || status === 429 || status >= 500) {
    return "retry";
  }
  // Refus définitif (400, 404, 409…) : le renvoyer ne changerait rien.
  return "drop";
}

const nextDelay = (previous) =>
  previous ? Math.min(RETRY_MAX_MS, previous * 2) : RETRY_MIN_MS;

const isItem = (item) =>
  item &&
  typeof item.owner === "string" &&
  typeof item.method === "string" &&
  typeof item.route === "string";

/**
 * send(method, route, body) : appel HTTP qui lève une erreur avec `status`.
 * owner() : id de l'utilisateur connecté, ou null. Un message n'est envoyé
 * qu'avec le compte qui l'a produit.
 */
function createOutbox({
  file,
  send,
  owner,
  onChange = () => {},
  timers = { setTimeout, clearTimeout },
  log = (...args) => console.warn(...args),
}) {
  let items = [];
  let seq = 0;
  let status = "idle"; // idle | sending | offline | held
  let delay = 0;
  let timer = null;
  let running = null;
  let again = false;
  let writing = Promise.resolve();
  let last = "";

  const mine = () => {
    const who = owner();
    return who ? items.filter((item) => item.owner === who) : [];
  };
  const snapshot = () => ({ pending: mine().length, status });

  function emit() {
    const next = snapshot();
    const key = `${next.pending}:${next.status}`;
    if (key === last) return;
    last = key;
    onChange(next);
  }

  function save() {
    const data = JSON.stringify(items);
    writing = writing
      .then(() => fs.mkdir(path.dirname(file), { recursive: true }))
      .then(() => fs.writeFile(file, data, "utf8"))
      .catch((error) => log("File d'envoi non enregistrée :", error.message));
    return writing;
  }

  const ready = (async () => {
    try {
      const data = JSON.parse(await fs.readFile(file, "utf8"));
      // Les messages ajoutés pendant la lecture du fichier passent après.
      if (Array.isArray(data)) items = [...data.filter(isItem), ...items];
    } catch {
      // Pas encore de file, ou fichier illisible : on repart d'une file vide.
    }
  })();

  async function drain() {
    await ready;
    if (timer) {
      timers.clearTimeout(timer);
      timer = null;
    }
    for (;;) {
      const item = mine()[0];
      if (!item) {
        status = "idle";
        delay = 0;
        emit();
        return;
      }
      status = "sending";
      emit();
      let error = null;
      try {
        await send(item.method, item.route, item.body);
      } catch (caught) {
        error = caught ?? new Error("Envoi impossible");
      }
      item.attempts = (item.attempts ?? 0) + 1;
      const result = outcome(error, item);
      if (result === "done" || result === "drop") {
        if (result === "drop") {
          log(`Message abandonné (${error.status ?? error.name}) :`, item.route, error.message);
        }
        items = items.filter((other) => other !== item);
        delay = 0;
        save();
        continue;
      }
      if (result === "hold") {
        status = "held";
        emit();
        return;
      }
      status = "offline";
      delay = nextDelay(delay);
      timer = timers.setTimeout(flush, delay);
      emit();
      return;
    }
  }

  function flush() {
    if (running) {
      again = true;
      return running;
    }
    running = drain().finally(() => {
      running = null;
      if (again) {
        again = false;
        flush();
      }
    });
    return running;
  }

  function add(method, route, body) {
    const who = owner();
    if (!who) return false;
    items.push({ id: `${Date.now().toString(36)}-${seq++}`, owner: who, method, route, body });
    // File pleine : on retire d'abord les plus vieilles captures, jamais un
    // arrêt de session, une alerte ou un résumé tant qu'il reste des captures.
    while (items.length > MAX_ITEMS) {
      const oldest = items.findIndex(isCapture);
      items.splice(oldest >= 0 ? oldest : 0, 1);
    }
    save();
    emit();
    // Hors ligne, on attend la prochaine tentative prévue au lieu d'insister.
    if (status !== "offline") flush();
    return true;
  }

  /** Envoie ce qui peut l'être, sans attendre plus de `ms`. */
  function flushWithin(ms) {
    return Promise.race([flush(), new Promise((resolve) => timers.setTimeout(resolve, ms))]);
  }

  return {
    add,
    flush,
    flushWithin,
    state: snapshot,
    ready,
    settled: () => writing,
  };
}

module.exports = { createOutbox, outcome, nextDelay, MAX_ITEMS };
