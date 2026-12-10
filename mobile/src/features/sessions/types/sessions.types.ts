/**
 * Corps et réponses de l'API des sessions d'analyse, alignés sur les DTO de
 * server/src/analysis et server/src/devices. Les réponses sont réduites aux
 * champs que l'app utilise.
 */

/** setup : en préparation ; running : en cours ; paused : en pause ; ended : terminée. */
export type AnalysisSessionStatus = 'setup' | 'running' | 'paused' | 'ended';

export interface SessionDevice {
  id: string;
  name: string;
  /** raspberry, mobile, web, desktop. */
  type: string;
  /** Alertes de posture (Raspberry Pi). */
  alertCount: number;
  /** Retrait de la session (ou fin de la session) ; null si actif. */
  leftAt: string | null;
}

export interface SessionPause {
  startedAt: string;
  endedAt: string | null;
}

/** normal : analyse de posture ; recording : session d'enregistrement (consignes, pas d'analyse). */
export type SessionKind = 'normal' | 'recording';

/** Détail d'une session (GET /analysis-sessions/:id et réponses des commandes). */
export interface AnalysisSession {
  id: string;
  status: AnalysisSessionStatus;
  kind: SessionKind;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  /** Durée active (pauses non comprises), null en préparation. */
  durationSeconds: number | null;
  pausedSeconds: number;
  pausedSince: string | null;
  captureCount: number;
  /** Alertes de posture des Raspberry Pi. */
  alertCount: number;
  /** % du temps suivi en bonne posture (résumés des Pi) ; null sans résumé. */
  score: number | null;
  devices: SessionDevice[];
  pauses: SessionPause[];
}

/** Session dans une liste (GET /analysis-sessions). */
export interface SessionSummary {
  id: string;
  status: AnalysisSessionStatus;
  kind: SessionKind;
  captureCount: number;
  startedAt: string | null;
  endedAt: string | null;
  /** Durée active (pauses non comprises), null en préparation. */
  durationSeconds: number | null;
  alertCount: number;
  /** % du temps suivi en bonne posture (résumés des Pi) ; null sans résumé. */
  score: number | null;
  devices: { id: string; name: string; type: string }[];
}

/** Clé d'un Raspberry Pi ; null pour un autre appareil. */
export type KeyStatus = 'active' | 'pending' | 'revoked' | null;

/** Appareil du compte (GET /devices), ce téléphone compris (`current`). */
export interface Device {
  id: string;
  name: string;
  /** raspberry, mobile, web, desktop. */
  type: string;
  model: string | null;
  captureEligible: boolean;
  /** Ce téléphone. */
  current: boolean;
  /** Session lancée (en cours ou en pause) où il capture. */
  openSessionId: string | null;
  keyStatus: KeyStatus;
  /** Raspberry Pi connecté au serveur ; null pour un autre appareil. */
  online: boolean | null;
}

// --- Captures (sessions avec la caméra du téléphone) -------------------------

export interface CaptureSummary {
  id: string;
  deviceId: string;
  capturedAt: string;
  keypointCount: number;
}

export interface CapturePage {
  items: CaptureSummary[];
  nextCursor: string | null;
}

export interface Keypoint {
  bodyPart: string;
  x: number;
  y: number;
  confidence: number | null;
}

export interface Capture {
  id: string;
  capturedAt: string;
  imageWidth: number;
  imageHeight: number;
  keypoints: Keypoint[];
}

export interface KeypointInput {
  bodyPart: string;
  x: number;
  y: number;
  confidence?: number;
}

export interface CaptureInput {
  capturedAt: string;
  imageWidth: number;
  imageHeight: number;
  /** Modèle de pose qui a donné les points. */
  model?: 'movenet-lightning' | 'movenet-thunder';
  keypoints: KeypointInput[];
}

// --- En direct (flux /live, envoyé par un Raspberry Pi) ----------------------

/** Couleur de l'image : orange = en doute, red = alerte. */
export type LiveColor = 'green' | 'orange' | 'red' | 'ignored' | 'absent';

export type LivePosture = 'GOOD' | 'FORWARD_HEAD' | 'TRUNK_FORWARD' | 'TRUNK_BACKWARD';

/** Dernier état d'un Pi : jamais stocké par le serveur, seulement relayé. */
export interface LiveState {
  sessionId: string;
  deviceId: string;
  /** Heure de l'image sur le Pi. */
  at: string;
  /** Heure de réception par le serveur : à préférer à at pour la fraîcheur. */
  receivedAt: string;
  color: LiveColor;
  /** null si l'image n'est pas jugée (mal vue, personne absente). */
  posture: LivePosture | null;
  headAngle: number | null;
  trunkAngle: number | null;
  /** % du temps en bonne posture sur la période en cours. */
  score: number | null;
}

/** Statut annoncé par le flux : deleted si la session a été supprimée. */
export type LiveStatus = AnalysisSessionStatus | 'deleted';

export type PostureEventType = 'FORWARD_HEAD' | 'TRUNK_FORWARD' | 'TRUNK_BACKWARD' | 'IMMOBILE';

/** Alerte de posture d'un Pi ; endedAt null tant qu'elle dure. */
export interface PostureEvent {
  id: string;
  clientId: string;
  deviceId: string;
  type: PostureEventType;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number | null;
  headAngleAvg: number | null;
  trunkAngleAvg: number | null;
  /** Part de chaque cause en %. */
  causes: Record<string, number> | null;
}

/** Résumé d'une période (5 min) envoyé par un Pi. */
export interface PostureSummary {
  id: string;
  clientId: string;
  deviceId: string;
  periodStart: string;
  periodEnd: string;
  /** % du temps suivi (vert, orange, rouge) en bonne posture ; null si rien n'a été suivi. */
  score: number | null;
  secondsGreen: number;
  secondsOrange: number;
  secondsRed: number;
  /** Image mal vue : pas comptée dans le score. */
  secondsIgnored: number;
  /** Personne absente : pas comptée dans le score. */
  secondsAbsent: number;
}

// --- Session d'enregistrement (edge/docs/liaison-serveur.md §9) ---------------

/** Consigne d'une étape d'enregistrement. */
export type RecordingLabel =
  | 'CALIBRATION'
  | 'GOOD'
  | 'FORWARD_HEAD'
  | 'TRUNK_FORWARD'
  | 'TRUNK_BACKWARD'
  | 'NECK_FLEXION';

/** Étape en cours d'un enregistrement, annoncée par le Pi (flux /live, event step). */
export interface LiveStep {
  sessionId: string;
  deviceId: string;
  /** À partir de 1. */
  index: number;
  total: number;
  label: RecordingLabel;
  instruction: string;
  /** Fin de l'étape (horloge du Pi). */
  endsAt: string;
  /** Consigne de l'étape suivante ; null à la dernière. */
  next: string | null;
}
