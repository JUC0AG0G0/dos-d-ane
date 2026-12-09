import {
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { RecordingLabel } from '../../entities/index.js';

/** Consignes possibles d'une étape : toutes les étiquettes sauf TRANSITION. */
const STEP_LABELS = Object.values(RecordingLabel).filter(
  (label) => label !== RecordingLabel.TRANSITION,
);

/** Posture vue sur l'image (vue de profil, audit §8) ; null si l'image n'est pas jugée. */
export const LIVE_POSTURES = [
  'GOOD',
  'FORWARD_HEAD',
  'TRUNK_FORWARD',
  'TRUNK_BACKWARD',
] as const;
export type LivePosture = (typeof LIVE_POSTURES)[number];

/** Couleur de l'alerte en cours ; ignored : image mal vue ; absent : personne devant la caméra. */
export const LIVE_COLORS = [
  'green',
  'orange',
  'red',
  'ignored',
  'absent',
] as const;
export type LiveColor = (typeof LIVE_COLORS)[number];

/**
 * État en direct envoyé par le Pi à chaque image (message `state`, contrat
 * edge/docs/liaison-serveur.md §3). Relayé, jamais stocké. Deux angles
 * seulement : un champ en plus (points du corps…) fait refuser le message.
 */
export class LiveStateDto {
  @IsUUID('all', { message: 'sessionId invalide' })
  sessionId: string;

  /** Heure de l'image sur le Pi (ISO 8601). */
  @IsISO8601({ strict: true }, { message: 'at doit être une date ISO 8601' })
  at: string;

  @IsIn(LIVE_COLORS, { message: 'color inconnue' })
  color: LiveColor;

  @ValidateIf((_, value) => value !== null)
  @IsIn(LIVE_POSTURES, { message: 'posture inconnue' })
  posture: LivePosture | null;

  /** Angle de la tête en degrés (≈ 90 = droite), null si l'image n'est pas jugée. */
  @ValidateIf((_, value) => value !== null)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  headAngle: number | null;

  /** Angle du tronc en degrés (0 = droit, > 0 penché en avant), null si l'image n'est pas jugée. */
  @ValidateIf((_, value) => value !== null)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  trunkAngle: number | null;

  /** Score de la période en cours (% du temps en bonne posture), null tant que rien n'est suivi. */
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(100)
  score: number | null;
}

/**
 * Étape en cours d'un enregistrement (message `recording:step`, contrat
 * edge/docs/liaison-serveur.md §9), envoyée par le Pi à chaque nouvelle étape.
 * Relayée à l'app (flux /live, event step), jamais stockée.
 */
export class RecordingStepMessageDto {
  @IsUUID('all', { message: 'sessionId invalide' })
  sessionId: string;

  /** Numéro de l'étape, à partir de 1. */
  @IsInt()
  @Min(1)
  @Max(100)
  index: number;

  /** Nombre d'étapes du programme. */
  @IsInt()
  @Min(1)
  @Max(100)
  total: number;

  @IsIn(STEP_LABELS, { message: 'label inconnu' })
  label: RecordingLabel;

  /** Consigne affichée en grand dans l'app. */
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  instruction: string;

  /** Fin de l'étape (ISO 8601) : l'app en déduit le compte à rebours. */
  @IsISO8601(
    { strict: true },
    { message: 'endsAt doit être une date ISO 8601' },
  )
  endsAt: string;

  /** Consigne suivante, annoncée 5 s avant la fin ; null à la dernière étape. */
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  next: string | null;
}

/** Fin du programme d'enregistrement (message `recording:end`) : le serveur arrête la session. */
export class RecordingEndMessageDto {
  @IsUUID('all', { message: 'sessionId invalide' })
  sessionId: string;
}
