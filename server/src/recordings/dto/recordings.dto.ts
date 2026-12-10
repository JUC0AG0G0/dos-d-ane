import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { KeypointDto } from '../../analysis/dto/analysis-responses.dto.js';
import { BodySide, RecordingLabel, StepStatus } from '../../entities/index.js';

/** Décision de l'admin sur une étape : retirée, elle perd ses points tout de suite. */
const REVIEW_STATUSES = [StepStatus.validated, StepStatus.removed] as const;

export class ReviewStepDto {
  @ApiProperty({
    enum: REVIEW_STATUSES,
    enumName: 'StepReview',
    description:
      'validated : consigne suivie, sert à l’entraînement ; removed : points supprimés tout de suite (définitif)',
  })
  @IsIn(REVIEW_STATUSES, { message: 'Décision inconnue' })
  status: (typeof REVIEW_STATUSES)[number];
}

export class RecordingSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'P05',
    description: 'Pseudonyme du volontaire, recopié sur la session',
  })
  pseudonym: string | null;

  @ApiProperty()
  startedAt: Date;

  @ApiProperty({ type: Date, nullable: true, description: 'null : en cours' })
  endedAt: Date | null;

  @ApiProperty({
    description:
      'Suppression automatique : 6 mois après la création, au plus tard le 1er août 2027',
  })
  expiresAt: Date;

  @ApiProperty({
    example: 950,
    description: 'Images reçues (étapes retirées non comprises)',
  })
  captureCount: number;

  @ApiProperty({ example: 9 })
  stepCount: number;

  @ApiProperty({
    example: 8,
    description: 'Étapes à vérifier (la calibration ne se vérifie pas)',
  })
  toCheck: number;

  @ApiProperty({ example: 0 })
  validated: number;

  @ApiProperty({ example: 0 })
  removed: number;
}

export class RecordingStepDto {
  @ApiProperty({ example: 3, description: 'À partir de 1' })
  index: number;

  @ApiProperty({ enum: RecordingLabel, enumName: 'RecordingLabel' })
  label: RecordingLabel;

  @ApiProperty({ enum: StepStatus, enumName: 'StepStatus' })
  status: StepStatus;

  @ApiProperty({ example: 90 })
  captureCount: number;
}

export class RecordingDetailDto extends RecordingSummaryDto {
  @ApiProperty({ type: [RecordingStepDto] })
  steps: RecordingStepDto[];
}

export class StepCaptureDto {
  @ApiProperty()
  capturedAt: Date;

  @ApiProperty({
    enum: RecordingLabel,
    enumName: 'RecordingLabel',
    description: 'TRANSITION les 5 premières secondes de l’étape',
  })
  label: RecordingLabel;

  @ApiProperty({ enum: BodySide, enumName: 'BodySide', nullable: true })
  side: BodySide | null;

  @ApiProperty({ example: 640 })
  imageWidth: number;

  @ApiProperty({ example: 480 })
  imageHeight: number;

  @ApiProperty({
    type: [KeypointDto],
    description: 'Les 17 points bruts du Pi',
  })
  keypoints: KeypointDto[];
}

export class StepCapturesDto extends RecordingStepDto {
  @ApiProperty({ type: [StepCaptureDto], description: 'Dans l’ordre' })
  captures: StepCaptureDto[];
}
