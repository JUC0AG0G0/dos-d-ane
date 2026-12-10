import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  BodyPart,
  BodySide,
  RecordingLabel,
  SessionKind,
} from '../../entities/index.js';
import { PHONE_MODELS, type PhoneModel } from '../capture-provenance.js';
import { AnalysisSessionStatus } from './analysis-responses.dto.js';

/** Filtre de la liste : un état, ou open (en préparation, en cours ou en pause). */
export const SESSION_STATUS_FILTERS = [
  ...Object.values(AnalysisSessionStatus),
  'open',
] as const;
export type SessionStatusFilter = (typeof SESSION_STATUS_FILTERS)[number];

// Les paramètres de requête arrivent en texte (ValidationPipe sans transform) :
// @Type sert à la validation, le contrôleur convertit ensuite avec Number().

export class ListSessionsQueryDto {
  @ApiPropertyOptional({ enum: SESSION_STATUS_FILTERS })
  @IsOptional()
  @IsIn(SESSION_STATUS_FILTERS, { message: 'Statut inconnu' })
  status?: SessionStatusFilter;

  @ApiPropertyOptional({ example: 3, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Limite invalide' })
  @Min(1, { message: 'Limite invalide' })
  @Max(100, { message: 'Limite invalide' })
  limit?: string;
}

export class CapturePageQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'nextCursor de la page précédente',
  })
  @IsOptional()
  @IsUUID('all', { message: 'Curseur invalide' })
  cursor?: string;

  @ApiPropertyOptional({ example: 50, minimum: 1, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Limite invalide' })
  @Min(1, { message: 'Limite invalide' })
  @Max(200, { message: 'Limite invalide' })
  limit?: string;
}

export class TimelineQueryDto {
  @ApiPropertyOptional({ example: 10, minimum: 1, maximum: 1440 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Taille de tranche invalide' })
  @Min(1, { message: 'Taille de tranche invalide' })
  @Max(1440, { message: 'Taille de tranche invalide' })
  bucketMinutes?: string;
}

export class StartAnalysisSessionDto {
  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description:
      'Appareils qui participent à la session. Par défaut : l’appareil qui fait la requête s’il peut capturer, aucun sinon.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique({ message: 'Appareil en double' })
  @IsUUID('all', { each: true, message: 'Identifiant invalide' })
  deviceIds?: string[];

  @ApiPropertyOptional({
    enum: SessionKind,
    enumName: 'SessionKind',
    default: SessionKind.normal,
    description:
      'recording : session d’enregistrement (edge/docs/liaison-serveur.md §9), avec un seul Raspberry Pi dans deviceIds et recordingConsent à true.',
  })
  @IsOptional()
  @IsEnum(SessionKind, { message: 'Type de session inconnu' })
  kind?: SessionKind;

  @ApiPropertyOptional({
    description:
      'Accord du volontaire, coché dans l’app : obligatoire pour un enregistrement.',
  })
  @IsOptional()
  @IsBoolean({ message: 'Accord invalide' })
  recordingConsent?: boolean;
}

export class AddSessionDeviceDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('all', { message: 'Identifiant invalide' })
  deviceId: string;
}

export class KeypointInputDto {
  @ApiProperty({ enum: BodyPart, enumName: 'BodyPart' })
  @IsEnum(BodyPart, { message: 'Articulation inconnue' })
  bodyPart: BodyPart;

  @ApiProperty({
    example: 320,
    minimum: 0,
    description: 'Pixels depuis la gauche',
  })
  @IsInt()
  @Min(0)
  x: number;

  @ApiProperty({
    example: 140,
    minimum: 0,
    description: 'Pixels depuis le haut',
  })
  @IsInt()
  @Min(0)
  y: number;

  @ApiPropertyOptional({ example: 0.87, minimum: 0, maximum: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(1)
  confidence?: number;
}

/** Consignes possibles d'une étape : toutes les étiquettes sauf TRANSITION. */
const STEP_LABELS = Object.values(RecordingLabel).filter(
  (label) => label !== RecordingLabel.TRANSITION,
);

/** Id donné par le Pi : cap_<début du programme>_0001 (lettres, chiffres, _ et -). */
const CLIENT_ID = /^[A-Za-z0-9_-]{1,64}$/;

export class RecordingStepInputDto {
  @ApiProperty({ example: 3, minimum: 1, description: 'À partir de 1' })
  @IsInt({ message: 'Numéro d’étape invalide' })
  @Min(1, { message: 'Numéro d’étape invalide' })
  @Max(100, { message: 'Numéro d’étape invalide' })
  index: number;

  @ApiProperty({
    enum: STEP_LABELS,
    enumName: 'RecordingStepLabel',
    description: 'Consigne de l’étape (jamais TRANSITION)',
  })
  @IsIn(STEP_LABELS, { message: 'Consigne d’étape inconnue' })
  label: RecordingLabel;
}

export class CreateCaptureDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Appareil qui a pris l’image. Par défaut : celui qui fait la requête.',
  })
  @IsOptional()
  @IsUUID('all', { message: 'Identifiant invalide' })
  deviceId?: string;

  @ApiPropertyOptional({
    example: '2026-10-13T14:05:12.345Z',
    description:
      'Moment de la prise de vue. Par défaut : réception par le serveur.',
  })
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Date invalide' })
  capturedAt?: string;

  @ApiProperty({ example: 640, minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(20000)
  imageWidth: number;

  @ApiProperty({ example: 480, minimum: 1 })
  @IsInt()
  @Min(1)
  @Max(20000)
  imageHeight: number;

  @ApiProperty({
    type: [KeypointInputDto],
    description:
      'Points détectés, 17 au plus (format COCO), chaque articulation au plus une fois. Les articulations non détectées sont simplement absentes.',
  })
  @IsArray()
  @ArrayMaxSize(17)
  @ArrayUnique((k: KeypointInputDto) => k?.bodyPart, {
    message: 'Articulation en double',
  })
  @ValidateNested({ each: true })
  @Type(() => KeypointInputDto)
  keypoints: KeypointInputDto[];

  @ApiPropertyOptional({
    enum: PHONE_MODELS,
    description:
      'Téléphone : modèle de pose qui a donné les points. Le serveur le note pour pouvoir croiser et réanalyser les captures ; celui du Pi est connu.',
  })
  @IsOptional()
  @IsIn(PHONE_MODELS, { message: 'Modèle inconnu' })
  model?: PhoneModel;

  // Session d'enregistrement seulement (edge/docs/liaison-serveur.md §9) :
  // obligatoires pour un Raspberry Pi, refusés pour les autres appareils.

  @ApiPropertyOptional({
    example: 'cap_20261209143000_0001',
    description:
      'Enregistrement : id donné par le Pi. Une capture renvoyée ne crée pas de doublon.',
  })
  @IsOptional()
  @Matches(CLIENT_ID, { message: 'clientId invalide' })
  clientId?: string;

  @ApiPropertyOptional({
    enum: RecordingLabel,
    enumName: 'RecordingLabel',
    description:
      'Enregistrement : étiquette de l’image (consigne en cours, TRANSITION pendant les 5 premières secondes d’une étape)',
  })
  @IsOptional()
  @IsEnum(RecordingLabel, { message: 'Étiquette inconnue' })
  label?: RecordingLabel;

  @ApiPropertyOptional({
    enum: BodySide,
    enumName: 'BodySide',
    nullable: true,
    description: 'Enregistrement : côté vu par la caméra, null si douteux',
  })
  @IsOptional()
  @IsEnum(BodySide, { message: 'Côté inconnu' })
  side?: BodySide | null;

  @ApiPropertyOptional({
    type: RecordingStepInputDto,
    description: 'Enregistrement : étape du programme',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => RecordingStepInputDto)
  step?: RecordingStepInputDto;
}
