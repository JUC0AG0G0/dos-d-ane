import { mascotPose } from "./mascot-pose.js";

// Entrées de la mascotte SVG, dans son repère : y vers le bas, rotation
// positive dans le sens horaire, et image en miroir comme l'aperçu caméra.
const clamp = (value, min, max) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : 0;
const LEVELS = { good: "good", warning: "warn", bad: "bad" };
const RANK = { bad: 2, warning: 1 };
// Par ordre de priorité à gravité égale.
const REGIONS = ["neck", "head", "torso", "shoulders"];

export const IDLE_TARGETS = {
  forward: 0,
  slouch: 0,
  headTilt: 0,
  headShift: 0,
  shoulderTilt: 0,
  torsoRoll: 0,
  level: "idle",
  issue: null,
};

function mainIssue(regions, pose, profile) {
  const region = REGIONS.filter((name) => RANK[regions[name]]).sort(
    (a, b) => RANK[regions[b]] - RANK[regions[a]],
  )[0];
  if (region === "head")
    return Math.abs(pose.roll) > 12 && Math.abs(pose.roll) >= pose.pitch
      ? "tilt"
      : "forward";
  if (region === "neck")
    return Math.abs(pose.lateral) >= 12 && pose.forward < 44
      ? "tilt"
      : "forward";
  if (region === "torso") return profile ? "slouch" : "shoulders";
  if (region === "shoulders") return "shoulders";
  return "forward";
}

export function mascotTargets(assessment, active = true) {
  const pose = mascotPose(assessment, active);
  const level = LEVELS[assessment?.state];
  if (!pose.tracked || !level) return IDLE_TARGETS;
  const m = assessment.metrics ?? {};
  const profile = assessment.view === "profile";
  return {
    // Tête en avant : translation du cou ou tête penchée vers le bas.
    forward: clamp(Math.max(pose.forward / 100, pose.pitch / 45), 0, 1),
    // Sans hanches visibles, torsoLean suit déjà le cou (le « dos d'âne »).
    slouch: clamp(pose.torsoLean / 30, 0, 1),
    // mascotPose suit la convention Rive (y vers le haut) : on l'inverse.
    headTilt: clamp(-pose.roll, -25, 25),
    headShift: clamp(pose.lateral, -25, 25),
    shoulderTilt: clamp(m.shoulderTilt, -15, 15),
    torsoRoll: clamp(pose.torsoRoll, -15, 15),
    level,
    issue:
      level === "good"
        ? null
        : mainIssue(assessment.regions ?? {}, pose, profile),
  };
}

const WARN = {
  forward: "Ta tête part en vacances ?",
  slouch: "Ça se tasse un peu, là…",
  shoulders: "Ça penche un peu…",
  tilt: "Tête un peu de travers.",
};
const BAD = {
  forward: "TÊTE DE TORTUE ! RECULE-LA !",
  slouch: "DOS EN BANANE ! REDRESSE-TOI !",
  shoulders: "ÉPAULES EN VRAC ! ON RÉÉQUILIBRE !",
  tilt: "TÊTE DE TRAVERS ! REMETS-LA DROITE !",
};
export const ONOMATOPOEIA = {
  forward: "AÏE !",
  slouch: "CRAC !",
  shoulders: "OUPS !",
  tilt: "BOING !",
};

export function mascotSpeech(level, issue, active) {
  if (level === "idle")
    return active ? "Je ne te vois pas… Mets-toi face à la caméra." : "Au repos";
  if (level === "warn") return WARN[issue] ?? WARN.forward;
  if (level === "bad") return BAD[issue] ?? BAD.forward;
  return "Dos droit, tête haute. Respect.";
}
