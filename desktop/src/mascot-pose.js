import { mascotLimbs } from "./mascot-limbs.js";
import { valid } from "./pose.js";
const limit = (value, min, max) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : 0;
// Couleur des zones de la mascotte : 0 bonne ou inconnue, 50 moyenne, 100 mauvaise.
export const REGION_AXES = [
  "headState",
  "neckState",
  "shouldersState",
  "torsoState",
];
const REGION_LEVEL = { warning: 50, bad: 100 };
// De profil, le sens du regard (nez devant l'oreille) dit où est « l'avant ».
function profileFacing(landmarks) {
  const ear = [7, 8].find((i) => valid(landmarks?.[i]));
  if (ear === undefined || !valid(landmarks?.[0])) return 0;
  return Math.sign(landmarks[0].x - landmarks[ear].x);
}
export function mascotPose(assessment, active = true) {
  const tracked = Boolean(
    active &&
      assessment &&
      (assessment.rawState ?? assessment.state) !== "unknown",
  );
  const m = tracked ? (assessment.metrics ?? {}) : {};
  // Separate head rotation and neck translation. Never bend an unseen back.
  const pitch = limit(m.headPitch, -45, 55);
  const forward = limit(
    (m.neckForward / (m.neckSource === "world" ? 0.45 : 0.75)) * 100,
    0,
    100,
  );
  // Mirror lateral motion in the same way as the webcam preview.
  // Face matrices use Y-up; the 2D landmark fallback uses image Y-down.
  const roll = limit(assessment?.face ? m.headTilt : -m.headTilt, -40, 40),
    lateral = limit(-m.neckLateral, -30, 30),
    yaw = limit(-m.headYaw, -60, 60);
  // Buste : torsoTilt est latéral face caméra, avant/arrière de profil.
  const profile = assessment?.view === "profile";
  const torsoRoll = profile ? 0 : limit(-m.torsoTilt, -30, 30);
  const facing = profile ? profileFacing(assessment?.landmarks) : 0;
  const measuredLean =
    facing && Number.isFinite(m.torsoTilt)
      ? limit(m.torsoTilt * facing, -25, 40)
      : null;
  // Hanches hors cadre : le haut du dos accompagne l'avancée de la tête.
  // C'est une illustration du « dos d'âne », pas une mesure du dos.
  const torsoLean = measuredLean ?? forward * 0.2;
  // Inclinaison des épaules par rapport au buste, qui porte déjà son roulis.
  const shoulders = Number.isFinite(m.shoulderTilt)
    ? limit(m.shoulderTilt - torsoRoll, -25, 25)
    : 0;
  const regionStates = Object.fromEntries(
    REGION_AXES.map((axis) => [
      axis,
      tracked
        ? (REGION_LEVEL[assessment.regions?.[axis.replace("State", "")]] ?? 0)
        : 0,
    ]),
  );
  const bend = Math.max(0, (pitch / 55) * 100, forward);
  const caption = !tracked
    ? active
      ? "En attente du suivi"
      : "Au repos"
    : Math.abs(roll) > 12
      ? "Tête inclinée sur le côté"
      : pitch > 20
        ? "Tête penchée vers le bas"
        : pitch < -20
          ? "Tête relevée"
          : forward > 40
            ? "Tête avancée"
            : Math.abs(lateral) > 12
              ? "Nuque décalée"
              : Math.abs(torsoRoll) > 9
                ? "Buste penché sur le côté"
                : (measuredLean ?? 0) > 12
                  ? "Buste penché en avant"
                  : assessment.regions?.shoulders === "bad"
                    ? "Épaules à rééquilibrer"
                    : "Alignement visible";
  return {
    pitch,
    forward,
    roll,
    lateral,
    yaw,
    torsoRoll,
    torsoLean,
    shoulders,
    ...regionStates,
    bend,
    tracked,
    caption,
    ...mascotLimbs(assessment, active),
  };
}
