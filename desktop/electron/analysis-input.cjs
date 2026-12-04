// Contrôle des messages reçus de l'interface avant de les envoyer au serveur.
// Le serveur refuse tout champ inconnu (400) : on ne garde que les champs
// attendus par ses DTO (server/src/analysis/dto/*.ts).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLIENT_ID = /^[A-Za-z0-9_-]{1,64}$/;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const EVENT_TYPES = ["FORWARD_HEAD", "TRUNK_FORWARD", "TRUNK_BACKWARD", "IMMOBILE"];
const EVENT_CAUSES = ["FORWARD_HEAD", "NECK_FLEXION", "TRUNK_FORWARD", "TRUNK_BACKWARD"];
const BODY_PARTS = [
  "nose", "left_eye", "right_eye", "left_ear", "right_ear",
  "left_shoulder", "right_shoulder", "left_elbow", "right_elbow",
  "left_wrist", "right_wrist", "left_hip", "right_hip",
  "left_knee", "right_knee", "left_ankle", "right_ankle",
];

const isObject = (value) =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isId = (value) => typeof value === "string" && UUID.test(value);
const isDate = (value) =>
  typeof value === "string" && ISO.test(value) && !Number.isNaN(Date.parse(value));
const count = (value) =>
  Number.isFinite(value) && value >= 0 ? Math.round(value) : null;

function angle(value) {
  if (!Number.isFinite(value)) return null;
  return Math.round(Math.max(-180, Math.min(180, value)) * 10) / 10;
}

function cleanEvent(body) {
  if (!isObject(body) || !CLIENT_ID.test(body.clientId ?? "")) return null;
  if (!EVENT_TYPES.includes(body.type)) return null;
  if (body.phase !== "start" && body.phase !== "end") return null;
  if (!isDate(body.startedAt)) return null;
  if (body.phase === "end" && !isDate(body.endedAt)) return null;
  const event = {
    clientId: body.clientId,
    type: body.type,
    phase: body.phase,
    startedAt: body.startedAt,
    headAngleAvg: angle(body.headAngleAvg),
    trunkAngleAvg: angle(body.trunkAngleAvg),
    causes: null,
  };
  if (body.phase === "end") event.endedAt = body.endedAt;
  if (isObject(body.causes)) {
    const causes = Object.fromEntries(
      Object.entries(body.causes)
        .filter(([cause, part]) => EVENT_CAUSES.includes(cause) && Number.isFinite(part))
        .map(([cause, part]) => [cause, Math.round(Math.max(0, Math.min(100, part)))]),
    );
    if (Object.keys(causes).length) event.causes = causes;
  }
  return event;
}

function cleanSummary(body) {
  if (!isObject(body) || !CLIENT_ID.test(body.clientId ?? "")) return null;
  if (!isDate(body.periodStart) || !isDate(body.periodEnd)) return null;
  const seconds = {
    secondsGreen: count(body.secondsGreen),
    secondsOrange: count(body.secondsOrange),
    secondsRed: count(body.secondsRed),
    secondsIgnored: count(body.secondsIgnored),
    secondsAbsent: count(body.secondsAbsent),
  };
  if (Object.values(seconds).some((value) => value === null)) return null;
  const score =
    body.score === null || body.score === undefined
      ? null
      : Number.isFinite(body.score)
        ? Math.round(Math.max(0, Math.min(100, body.score)))
        : undefined;
  if (score === undefined) return null;
  return {
    clientId: body.clientId,
    periodStart: body.periodStart,
    periodEnd: body.periodEnd,
    score,
    ...seconds,
  };
}

function cleanCapture(body) {
  if (!isObject(body) || !isDate(body.capturedAt)) return null;
  const width = Math.round(body.imageWidth);
  const height = Math.round(body.imageHeight);
  if (!(width >= 1 && width <= 20000 && height >= 1 && height <= 20000)) return null;
  if (!Array.isArray(body.keypoints)) return null;
  const seen = new Set();
  const keypoints = [];
  for (const point of body.keypoints.slice(0, BODY_PARTS.length)) {
    if (!isObject(point) || !BODY_PARTS.includes(point.bodyPart)) continue;
    if (seen.has(point.bodyPart)) continue;
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    seen.add(point.bodyPart);
    keypoints.push({
      bodyPart: point.bodyPart,
      x: Math.max(0, Math.min(width, Math.round(point.x))),
      y: Math.max(0, Math.min(height, Math.round(point.y))),
      ...(Number.isFinite(point.confidence) && {
        confidence: Math.max(0, Math.min(1, point.confidence)),
      }),
    });
  }
  if (!keypoints.length) return null;
  return { capturedAt: body.capturedAt, imageWidth: width, imageHeight: height, keypoints };
}

module.exports = { isId, cleanEvent, cleanSummary, cleanCapture, BODY_PARTS };
