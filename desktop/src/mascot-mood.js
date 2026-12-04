// Humeur de la mascotte : exagère volontairement les mauvaises postures pour
// qu'elles se voient, même dans la vue compacte. Tout le mouvement dans le
// temps (montée de l'alerte, affaissement, tremblement, joie) est calculé ici ;
// le fichier Rive ne contient que des poses fixes mélangées par ces valeurs.
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export const MOOD_AXES = ["alert", "slump", "shake", "joy"];
// Plages des axes de pose dans le fichier Rive (scripts/create-mascot.mjs).
export const POSE_LIMITS = {
  pitch: [-45, 70],
  forward: [0, 140],
  roll: [-55, 55],
  lateral: [-40, 40],
  yaw: [-60, 60],
  torsoRoll: [-35, 35],
  torsoLean: [-30, 50],
  shoulders: [-30, 30],
};

const ALERT_TARGET = { bad: 100, warning: 45 };
const RISE_MS = 1500;
const FALL_MS = 800;
const SLUMP_FULL_MS = 20000;
const JOY_MS = 1100;
// Une correction n'est fêtée qu'après une gêne qui a vraiment duré.
const STRAIN_BEFORE_JOY_MS = 2500;

export const calmMood = () => ({
  alert: 0,
  slump: 0,
  shake: 0,
  joy: 0,
  badMs: 0,
  strainMs: 0,
  joyMs: null,
  phase: 0,
  label: "calm",
});

// Atteint environ 95 % de la cible après `duration` ms.
const approach = (value, target, dt, duration) =>
  value + (target - value) * (1 - Math.exp((-3 * dt) / duration));

/**
 * Avance l'humeur de `dtMs`. Lit l'état stabilisé du suivi (`state`), pas
 * `rawState`, pour ne pas clignoter d'une image à l'autre.
 */
export function nextMood(previous, assessment, active, dtMs, { reduced = false } = {}) {
  const prev = previous ?? calmMood();
  if (!active) return calmMood();
  const dt = clamp(Number.isFinite(dtMs) ? dtMs : 0, 0, 250);
  const state = assessment?.state ?? "unknown";
  const strained = state === "bad" || state === "warning";

  let joyMs = prev.joyMs === null ? null : prev.joyMs + dt;
  if (state === "good" && prev.strainMs >= STRAIN_BEFORE_JOY_MS) joyMs = 0;
  if (joyMs !== null && (joyMs >= JOY_MS || strained)) joyMs = null;
  const joyful = joyMs !== null;

  const badMs = state === "bad" ? prev.badMs + dt : 0;
  const strainMs = strained ? prev.strainMs + dt : 0;
  const duration = Math.min(1, badMs / SLUMP_FULL_MS);

  const alertTarget = joyful ? 0 : (ALERT_TARGET[state] ?? 0);
  const alert = joyful
    ? 0
    : approach(prev.alert, alertTarget, dt, alertTarget > prev.alert ? RISE_MS : FALL_MS);
  const slumpTarget = state === "bad" ? 30 + 70 * duration : 0;
  const slump = approach(prev.slump, slumpTarget, dt, slumpTarget > prev.slump ? RISE_MS : FALL_MS);

  // Le tremblement s'accélère et s'amplifie tant que la mauvaise posture dure.
  const frequency = 2 + 3 * duration;
  const phase = (prev.phase + (dt / 1000) * frequency * 2 * Math.PI) % (2 * Math.PI);
  const amplitude = (alert / 100) * (35 + 65 * duration);
  const shake = reduced ? 0 : amplitude * Math.sin(phase);

  // Un seul saut de joie, sans mouvement si l'utilisateur limite les animations.
  const joy = joyful && !reduced ? 100 * Math.sin((Math.PI * joyMs) / JOY_MS) : 0;

  return {
    alert: clamp(alert, 0, 100),
    slump: clamp(slump, 0, 100),
    shake: clamp(shake, -100, 100),
    joy: clamp(joy, 0, 100),
    badMs,
    strainMs,
    joyMs,
    phase,
    label: joyful ? "joy" : state === "bad" ? "bad" : state === "warning" ? "warning" : "calm",
  };
}

/**
 * Amplifie les axes des régions en défaut, en gardant le sens du mouvement
 * mesuré. `mascotPose` reste la mesure fidèle ; ceci n'est que l'affichage.
 */
export function exaggeratePose(pose, assessment, alert = 0) {
  if (!pose?.tracked || !assessment) return pose;
  const k = clamp(alert, 0, 100) / 100;
  const regions = assessment.regions ?? {};
  const level = (region) => (region === "bad" ? 1 : region === "warning" ? 0.5 : 0);
  const head = level(regions.head) * k;
  const neck = level(regions.neck) * k;
  const torso = level(regions.torso) * k;
  const shoulders = level(regions.shoulders) * k;
  // Plancher caricatural, seulement pour une région franchement mauvaise.
  const floor = (region, value) => (regions[region] === "bad" ? value * k : 0);
  const amplify = (axis, value, strength, minimum, noise) => {
    const [min, max] = POSE_LIMITS[axis];
    if (!Number.isFinite(value) || strength === 0) return clamp(value || 0, min, max);
    const magnitude = Math.abs(value) < noise ? Math.abs(value) : Math.max(Math.abs(value) * (1 + 1.2 * strength), minimum);
    return clamp(Math.sign(value) * magnitude, min, max);
  };
  return {
    ...pose,
    pitch: amplify("pitch", pose.pitch, head, floor("head", pose.pitch > 0 ? 55 : 35), 8),
    roll: amplify("roll", pose.roll, head, floor("head", 35), 6),
    yaw: amplify("yaw", pose.yaw, head, 0, 0),
    forward: amplify("forward", pose.forward, neck, floor("neck", 95), 5),
    lateral: amplify("lateral", pose.lateral, neck, floor("neck", 25), 5),
    torsoRoll: amplify("torsoRoll", pose.torsoRoll, torso, floor("torso", 20), 3),
    // Sans mesure du dos, l'inclinaison suit le cou : on l'amplifie avec lui.
    torsoLean: amplify(
      "torsoLean",
      pose.torsoLean,
      Math.max(torso, neck),
      Math.max(floor("torso", 30), floor("neck", 25)),
      3,
    ),
    shoulders: amplify("shoulders", pose.shoulders, shoulders, floor("shoulders", 16), 3),
  };
}
