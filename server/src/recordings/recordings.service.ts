import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BodySide,
  RecordingLabel,
  SessionKind,
  StepStatus,
} from '../entities/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  RecordingDetailDto,
  RecordingSummaryDto,
  ReviewStepDto,
  StepCapturesDto,
} from './dto/recordings.dto.js';
import { expiresAt } from './retention.js';

/** Les 17 points dans l'ordre de MoveNet (celui de l'enum BodyPart). */
const BODY_PARTS = [
  'nose',
  'left_eye',
  'right_eye',
  'left_ear',
  'right_ear',
  'left_shoulder',
  'right_shoulder',
  'left_elbow',
  'right_elbow',
  'left_wrist',
  'right_wrist',
  'left_hip',
  'right_hip',
  'left_knee',
  'right_knee',
  'left_ankle',
  'right_ankle',
] as const;

/** Côté comme dans les CSV du terminal (edge/posture/mesures.py). */
const SIDES: Record<BodySide, string> = {
  [BodySide.left]: 'gauche',
  [BodySide.right]: 'droite',
};

const keypointSelect = {
  select: { bodyPart: true, x: true, y: true, confidence: true },
  orderBy: { bodyPart: 'asc' },
} as const;

const recordingSelect = {
  id: true,
  pseudonym: true,
  createdAt: true,
  startedAt: true,
  endedAt: true,
  steps: {
    select: {
      index: true,
      label: true,
      status: true,
      _count: { select: { captures: true } },
    },
    orderBy: { index: 'asc' },
  },
} as const;

type RecordingRow = {
  id: string;
  pseudonym: string | null;
  createdAt: Date;
  startedAt: Date | null;
  endedAt: Date | null;
  steps: {
    index: number;
    label: RecordingLabel;
    status: StepStatus;
    _count: { captures: number };
  }[];
};

/** La calibration sert de référence (bonne posture de la personne) : jamais vérifiée ni exportée. */
const reviewed = (step: { label: RecordingLabel }) =>
  step.label !== RecordingLabel.CALIBRATION;

function toDetail(row: RecordingRow): RecordingDetailDto {
  const steps = row.steps.map(({ _count, ...step }) => ({
    ...step,
    captureCount: _count.captures,
  }));
  const count = (status: StepStatus) =>
    steps.filter((s) => reviewed(s) && s.status === status).length;
  return {
    id: row.id,
    pseudonym: row.pseudonym,
    startedAt: row.startedAt!,
    endedAt: row.endedAt,
    expiresAt: expiresAt(row.createdAt),
    captureCount: steps.reduce((total, s) => total + s.captureCount, 0),
    stepCount: steps.length,
    toCheck: count(StepStatus.to_check),
    validated: count(StepStatus.validated),
    removed: count(StepStatus.removed),
    steps,
  };
}

const toSummary = (row: RecordingRow): RecordingSummaryDto => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { steps, ...summary } = toDetail(row);
  return summary;
};

/** Une cellule de CSV : entre guillemets si besoin. */
const cell = (value: string | number | null | undefined) => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * Vérification des enregistrements par l'admin (edge/docs/plan-enregistrement.md
 * §5) : valider ou retirer chaque étape, puis exporter les étapes validées
 * pour l'entraînement. Les sessions d'un compte supprimé restent (pseudonyme).
 */
@Injectable()
export class RecordingsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<RecordingSummaryDto[]> {
    const rows = await this.prisma.analysisSession.findMany({
      where: { kind: SessionKind.recording, startedAt: { not: null } },
      select: recordingSelect,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toSummary);
  }

  async get(id: string): Promise<RecordingDetailDto> {
    const row = await this.prisma.analysisSession.findFirst({
      where: { id, kind: SessionKind.recording, startedAt: { not: null } },
      select: recordingSelect,
    });
    if (!row) {
      throw new NotFoundException('Enregistrement introuvable');
    }
    return toDetail(row);
  }

  async stepCaptures(id: string, index: number): Promise<StepCapturesDto> {
    await this.get(id);
    const step = await this.prisma.recordingStep.findUnique({
      where: { analysisSessionId_index: { analysisSessionId: id, index } },
      select: {
        index: true,
        label: true,
        status: true,
        captures: {
          select: {
            capturedAt: true,
            label: true,
            side: true,
            imageWidth: true,
            imageHeight: true,
            keypoints: keypointSelect,
          },
          orderBy: { capturedAt: 'asc' },
        },
      },
    });
    if (!step) {
      throw new NotFoundException('Étape introuvable');
    }
    return {
      index: step.index,
      label: step.label,
      status: step.status,
      captureCount: step.captures.length,
      captures: step.captures.map((capture) => ({
        ...capture,
        // Toujours présente sur une capture d'enregistrement (contrainte en base).
        label: capture.label!,
      })),
    };
  }

  async review(
    id: string,
    index: number,
    { status }: ReviewStepDto,
  ): Promise<RecordingDetailDto> {
    await this.assertEnded(id);
    const step = await this.prisma.recordingStep.findUnique({
      where: { analysisSessionId_index: { analysisSessionId: id, index } },
      select: { id: true, label: true, status: true },
    });
    if (!step) {
      throw new NotFoundException('Étape introuvable');
    }
    if (!reviewed(step)) {
      throw new BadRequestException(
        'La calibration sert de référence : elle ne se valide ni ne se retire',
      );
    }
    if (step.status === StepStatus.removed) {
      throw new ConflictException(
        'Étape déjà retirée : ses points sont supprimés',
      );
    }
    if (status === StepStatus.removed) {
      await this.prisma.$transaction([
        this.prisma.capture.deleteMany({ where: { stepId: step.id } }),
        this.prisma.recordingStep.update({
          where: { id: step.id },
          data: { status },
        }),
      ]);
    } else {
      await this.prisma.recordingStep.update({
        where: { id: step.id },
        data: { status },
      });
    }
    return this.get(id);
  }

  /** « Tout valider » : les étapes encore à vérifier (calibration exceptée). */
  async validateAll(id: string): Promise<RecordingDetailDto> {
    await this.assertEnded(id);
    await this.prisma.recordingStep.updateMany({
      where: {
        analysisSessionId: id,
        status: StepStatus.to_check,
        label: { not: RecordingLabel.CALIBRATION },
      },
      data: { status: StepStatus.validated },
    });
    return this.get(id);
  }

  /**
   * Export pour l'entraînement : une ligne par image des étapes validées, sans
   * TRANSITION ni calibration. Colonnes reprises des CSV du terminal
   * (edge/posture/mesures.py) ; pas d'angles : on les recalcule avec le code
   * du Pi (edge/posture/angles.py), comme pour toute image.
   */
  async exportCsv(): Promise<string> {
    const steps = await this.prisma.recordingStep.findMany({
      where: {
        status: StepStatus.validated,
        label: { not: RecordingLabel.CALIBRATION },
        analysisSession: { kind: SessionKind.recording },
      },
      select: {
        index: true,
        analysisSession: { select: { id: true, pseudonym: true } },
        captures: {
          where: { label: { not: RecordingLabel.TRANSITION } },
          select: {
            capturedAt: true,
            label: true,
            side: true,
            keypoints: keypointSelect,
          },
          orderBy: { capturedAt: 'asc' },
        },
      },
      orderBy: [{ analysisSession: { createdAt: 'asc' } }, { index: 'asc' }],
    });
    const header = [
      'personne',
      'session',
      'etape',
      'heure',
      'etiquette',
      'cote',
      ...BODY_PARTS.flatMap((_, i) => [`x${i}`, `y${i}`, `c${i}`]),
    ];
    const lines = [header.join(',')];
    for (const step of steps) {
      for (const capture of step.captures) {
        const points = new Map(capture.keypoints.map((k) => [k.bodyPart, k]));
        lines.push(
          [
            step.analysisSession.pseudonym,
            step.analysisSession.id,
            step.index,
            capture.capturedAt.toISOString(),
            capture.label,
            capture.side ? SIDES[capture.side] : null,
            ...BODY_PARTS.flatMap((part) => {
              const point = points.get(part);
              return [point?.x, point?.y, point?.confidence];
            }),
          ]
            .map(cell)
            .join(','),
        );
      }
    }
    return `${lines.join('\n')}\n`;
  }

  /** Une étape ne se vérifie qu'une fois l'enregistrement terminé. */
  private async assertEnded(id: string) {
    const recording = await this.get(id);
    if (!recording.endedAt) {
      throw new ConflictException(
        'Enregistrement en cours : attendez sa fin pour le vérifier',
      );
    }
  }
}
