import {countVisible, valid} from './pose/landmarks.js';

// Rappels de posture, mêmes règles que le Raspberry Pi (edge/posture/filtre.py) :
// une fenêtre glissante de 60 s par famille de postures (« le bocal »). Une
// alerte commence quand 70 % des images sont mauvaises pendant 1 min, finit
// sous 40 %, et la même cause ne revient pas avant 10 min. Les alertes ont les
// types du serveur (POST /analysis-sessions/:id/events).
export const WINDOW_MS = 60 * 1000;
export const ALERT_RATE = 0.7;
export const END_RATE = 0.4;
export const CONFIRM_MS = 60 * 1000;
export const COOLDOWN_MS = 10 * 60 * 1000;
export const SEATED_MAX_MS = 50 * 60 * 1000;
export const BREAK_MIN_MS = 60 * 1000;
// Une image retenue toutes les 0,5 s au plus : le bocal reste petit.
export const SAMPLE_MS = 500;

// Seuils « à corriger » de pose/evaluate.js.
const HEAD_PITCH_BAD = 32;
const HEAD_ROLL_BAD = 18;
const NECK_LATERAL_BAD = 23;
const neckForwardBad = source => (source === 'world' ? 0.35 : 0.6);

// LATERAL (épaules, tête inclinée, buste penché sur le côté) n'a pas de type
// côté serveur : rappel local seulement.
export const SERVER_TYPES = ['FORWARD_HEAD', 'TRUNK_FORWARD', 'TRUNK_BACKWARD', 'IMMOBILE'];
const SERVER_CAUSES = ['FORWARD_HEAD', 'NECK_FLEXION', 'TRUNK_FORWARD', 'TRUNK_BACKWARD'];

// Conseils repris du Pi (edge/poc.py, CONSEILS).
export const alertCopy = {
  FORWARD_HEAD: {
    title: 'Tête en avant ou baissée',
    advice: 'Relevez la tête (écran à hauteur des yeux) et reculez-vous de l’écran.',
  },
  TRUNK_FORWARD: {title: 'Dos penché', advice: 'Redressez-vous, le dos contre le dossier.'},
  TRUNK_BACKWARD: {title: 'Allongé dans la chaise', advice: 'Rasseyez-vous au fond de la chaise.'},
  IMMOBILE: {title: 'Assis trop longtemps', advice: 'Levez-vous 2 minutes.'},
  LATERAL: {title: 'Posture à corriger', advice: 'Redressez la tête et alignez les épaules.'},
};

/** Côté vers lequel regarde la personne de profil : 1, -1 ou 0 si inconnu. */
export function facingOf(assessment) {
  if (assessment?.view !== 'profile') return 0;
  const points = assessment.landmarks;
  const nose = points?.[0];
  const ear = [7, 8].map(i => points?.[i]).find(valid);
  return valid(nose) && ear ? Math.sign(nose.x - ear.x) : 0;
}

/**
 * Verdict d'une image pour chaque bocal : undefined = image ignorée (pas de
 * bille), null = bonne image, sinon la cause.
 */
export function verdicts(assessment) {
  if (!assessment || assessment.state === 'unknown') return null;
  const {metrics = {}, regions = {}} = assessment;
  const facing = facingOf(assessment);
  const torsoBad = regions.torso === 'bad' && Number.isFinite(metrics.torsoTilt);
  const lean = facing ? metrics.torsoTilt * facing : 0;

  let forward = null;
  if (torsoBad && lean > 0) forward = 'TRUNK_FORWARD';
  else if (Math.abs(metrics.headPitch) >= HEAD_PITCH_BAD) forward = 'NECK_FLEXION';
  else if (metrics.neckForward >= neckForwardBad(metrics.neckSource)) forward = 'FORWARD_HEAD';

  const backward = torsoBad && lean < 0 ? 'TRUNK_BACKWARD' : null;
  const lateral = regions.shoulders === 'bad' ||
    Math.abs(metrics.headTilt) >= HEAD_ROLL_BAD ||
    Math.abs(metrics.neckLateral) >= NECK_LATERAL_BAD ||
    (torsoBad && !facing)
    ? 'LATERAL'
    : null;

  return {
    forward,
    backward,
    lateral,
    angles: {
      head: Number.isFinite(metrics.headPitch) ? metrics.headPitch : null,
      trunk: Number.isFinite(metrics.torsoTilt)
        ? metrics.torsoTilt * (facing || 1)
        : null,
    },
  };
}

/** Fenêtre glissante d'une famille de postures (Bocal du Pi). */
export function createJar({
  windowMs = WINDOW_MS, confirmMs = CONFIRM_MS, cooldownMs = COOLDOWN_MS, group = {},
} = {}) {
  let beads = []; // {at, cause|null, angles}
  let since = null;
  let alert = null;
  let other = null;
  const ends = new Map();

  const rate = () => (beads.length ? beads.filter(b => b.cause).length / beads.length : 0);
  const cooled = (name, at) => at - (ends.get(name) ?? -Infinity) >= cooldownMs;

  function finish(at) {
    const old = alert;
    alert = since = other = null;
    ends.set(old, at);
    return [{phase: 'end', name: old}];
  }

  function prune(at) {
    beads = beads.filter(b => b.at > at - windowMs);
    if (beads.length) return [];
    since = other = null;
    return alert ? finish(at) : [];
  }

  function detail() {
    const counts = {};
    for (const b of beads) if (b.cause) counts[b.cause] = (counts[b.cause] ?? 0) + 1;
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    return Object.fromEntries(
      Object.entries(counts).map(([cause, n]) => [cause, Math.round((100 * n) / total)]),
    );
  }

  function averages() {
    const bad = beads.filter(b => b.cause);
    const pool = bad.length ? bad : beads;
    const mean = key => {
      const values = pool.map(b => b.angles?.[key]).filter(Number.isFinite);
      return values.length
        ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
        : null;
    };
    return pool.length ? {head: mean('head'), trunk: mean('trunk')} : null;
  }

  function add(at, cause, angles) {
    beads.push({at, cause, angles});
    const events = prune(at);
    const current = rate();
    const names = {};
    for (const b of beads) {
      if (!b.cause) continue;
      const name = group[b.cause] ?? b.cause;
      names[name] = (names[name] ?? 0) + 1;
    }
    const main = current
      ? Object.entries(names).sort((a, b) => b[1] - a[1])[0][0]
      : null;
    if (alert === null) {
      if (current < ALERT_RATE) {
        since = null;
        return events;
      }
      since ??= at;
      if (at - since >= confirmMs && cooled(main, at)) {
        alert = main;
        return [...events, {phase: 'start', name: main}];
      }
      return events;
    }
    if (current < END_RATE) return [...events, ...finish(at)];
    if (main === alert || current < ALERT_RATE) {
      other = null;
    } else if (!other || other.name !== main) {
      other = {name: main, at};
    } else if (at - other.at >= confirmMs && cooled(main, at)) {
      const old = alert;
      ends.set(old, at);
      alert = main;
      other = null;
      return [...events, {phase: 'end', name: old}, {phase: 'start', name: main}];
    }
    return events;
  }

  /** Pause ou fin de session : l'alerte en cours se termine, la fenêtre se vide. */
  function close(at) {
    beads = [];
    since = other = null;
    return alert ? finish(at) : [];
  }

  return {add, prune, close, detail, averages, current: () => alert};
}

/** Temps assis sans pause (TempsAssis du Pi) : une pause = absent au moins 1 min. */
export function createSeatedTimer({maxMs = SEATED_MAX_MS, breakMs = BREAK_MIN_MS} = {}) {
  let start = null;
  let lastSeen = null;
  let alert = false;
  return {
    update(at, seen) {
      const onBreak = lastSeen !== null && at - lastSeen >= breakMs;
      if (!seen) {
        if (onBreak && alert) {
          alert = false;
          return 'end';
        }
        return null;
      }
      if (start === null || onBreak) {
        start = at;
        alert = false;
      }
      lastSeen = at;
      if (!alert && at - start >= maxMs) {
        alert = true;
        return 'start';
      }
      return null;
    },
    // Pause ou fin de session : le temps assis repart de zéro à la reprise.
    close() {
      const was = alert;
      alert = false;
      start = null;
      lastSeen = null;
      return was ? 'end' : null;
    },
  };
}

/**
 * Suivi des alertes d'une session. observe() renvoie les débuts et fins
 * d'alerte, prêts à notifier et à envoyer au serveur :
 * {phase, name, type (null si local), clientId, startedAt, endedAt?, angles, causes}
 */
export function createPostureAlerts({tag = Date.now().toString(36), options = {}} = {}) {
  const jars = {
    forward: createJar({...options, group: {NECK_FLEXION: 'FORWARD_HEAD'}}),
    backward: createJar(options),
    lateral: createJar(options),
  };
  const seated = createSeatedTimer(options);
  const open = new Map(); // name → {clientId, startedAt}
  let count = 0;
  let lastSample = -Infinity;

  function describe(raw, jar, at) {
    return raw.map(({phase, name}) => {
      const angles = jar?.averages() ?? null;
      const causes = jar
        ? Object.fromEntries(
            Object.entries(jar.detail()).filter(([cause]) => SERVER_CAUSES.includes(cause)),
          )
        : null;
      if (phase === 'start') {
        const entry = {clientId: `evt_${tag}_${++count}`, startedAt: at};
        open.set(name, entry);
        return {
          phase, name, type: SERVER_TYPES.includes(name) ? name : null,
          clientId: entry.clientId, startedAt: at, angles,
          causes: causes && Object.keys(causes).length ? causes : null,
        };
      }
      const entry = open.get(name) ?? {clientId: `evt_${tag}_${++count}`, startedAt: at};
      open.delete(name);
      return {
        phase, name, type: SERVER_TYPES.includes(name) ? name : null,
        clientId: entry.clientId, startedAt: entry.startedAt, endedAt: at, angles,
        causes: causes && Object.keys(causes).length ? causes : null,
      };
    });
  }

  function seatedEvents(change, at) {
    return change ? describe([{phase: change, name: 'IMMOBILE'}], null, at) : [];
  }

  return {
    observe(assessment, at) {
      if (at - lastSample < SAMPLE_MS) return [];
      lastSample = at;
      const seen = countVisible(assessment?.landmarks) >= 3;
      const events = seatedEvents(seated.update(at, seen), at);
      const verdict = verdicts(assessment);
      for (const [key, jar] of Object.entries(jars)) {
        const raw = verdict ? jar.add(at, verdict[key], verdict.angles) : jar.prune(at);
        events.push(...describe(raw, jar, at));
      }
      return events;
    },
    /** Pause ou fin : toutes les alertes ouvertes se terminent maintenant. */
    close(at) {
      const events = [];
      for (const jar of Object.values(jars)) {
        const averages = jar.averages();
        const causes = jar.detail();
        events.push(...describe(jar.close(at), {averages: () => averages, detail: () => causes}, at));
      }
      events.push(...seatedEvents(seated.close(), at));
      lastSample = -Infinity;
      return events;
    },
  };
}
