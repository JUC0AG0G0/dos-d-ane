import { Injectable } from '@nestjs/common';
import {
  CAPTURE_FORMAT_VERSION,
  COORDINATE_SPACE,
  KEYPOINT_SCHEMA,
} from '../analysis/capture-provenance.js';
import { StepStatus } from '../entities/index.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CaptureExportQueryDto } from './dto/capture-export-query.dto.js';

/** Captures lues par lot : l'export ne charge jamais tout en mémoire. */
const BATCH_SIZE = 500;

const exportSelect = {
  id: true,
  capturedAt: true,
  createdAt: true,
  imageWidth: true,
  imageHeight: true,
  formatVersion: true,
  model: true,
  processing: true,
  label: true,
  side: true,
  step: { select: { index: true, label: true, status: true } },
  deviceSession: {
    select: {
      id: true,
      deviceType: true,
      analysisSession: { select: { id: true, kind: true, pseudonym: true } },
    },
  },
  keypoints: {
    select: { bodyPart: true, x: true, y: true, confidence: true },
    orderBy: { bodyPart: 'asc' },
  },
} as const satisfies Prisma.CaptureSelect;

type ExportRow = Prisma.CaptureGetPayload<{ select: typeof exportSelect }>;

const round4 = (value: number) => Math.round(value * 10_000) / 10_000;

/**
 * Une capture dans le format commun v1 (server/docs/etude-harmonisation-donnees.md
 * §4) : enveloppe du flux (appareil, modèle, traitement, jeu de points, repère),
 * temps de la prise (horloge de l'appareil) et de la réception, points en
 * pixels et rapportés à la taille de l'image (xn, yn entre 0 et 1).
 * Ni compte, ni appareil, ni e-mail : la personne n'apparaît que par le
 * pseudonyme d'un enregistrement.
 */
export const toExportLine = (row: ExportRow) => {
  const { deviceSession: ds } = row;
  return {
    formatVersion: row.formatVersion,
    captureId: row.id,
    session: {
      id: ds.analysisSession.id,
      kind: ds.analysisSession.kind,
      pseudonym: ds.analysisSession.pseudonym,
    },
    stream: {
      id: ds.id,
      deviceType: ds.deviceType,
      modality: 'pose2d',
      model: row.model,
      processing: row.processing,
      keypointSchema: KEYPOINT_SCHEMA,
      coordinateSpace: COORDINATE_SPACE,
    },
    capturedAt: row.capturedAt.toISOString(),
    receivedAt: row.createdAt.toISOString(),
    image: { width: row.imageWidth, height: row.imageHeight },
    label: row.label,
    side: row.side,
    step: row.step,
    keypoints: row.keypoints.map((k) => ({
      bodyPart: k.bodyPart,
      x: k.x,
      y: k.y,
      xn: round4(k.x / row.imageWidth),
      yn: round4(k.y / row.imageHeight),
      confidence: k.confidence,
    })),
  };
};

export type CaptureExportLine = ReturnType<typeof toExportLine>;

@Injectable()
export class CaptureExportService {
  constructor(private readonly prisma: PrismaService) {}

  /** Une ligne JSON par capture (NDJSON), de la plus ancienne à la plus récente. */
  async *lines(query: CaptureExportQueryDto): AsyncGenerator<string> {
    const where: Prisma.CaptureWhereInput = {
      formatVersion: { lte: CAPTURE_FORMAT_VERSION },
      capturedAt: {
        ...(query.from && { gte: new Date(query.from) }),
        ...(query.to && { lt: new Date(query.to) }),
      },
      deviceSession: {
        analysisSession: {
          ...(query.kind && { kind: query.kind }),
          ...(query.sessionId && { id: query.sessionId }),
        },
      },
      // Étape retirée par l'admin : ses captures sont déjà supprimées, ce
      // filtre couvre seulement l'instant entre les deux.
      OR: [{ stepId: null }, { step: { status: { not: StepStatus.removed } } }],
    };
    let cursor: string | undefined;
    for (;;) {
      const rows = await this.prisma.capture.findMany({
        where,
        select: exportSelect,
        // uuidv7 : l'ordre des id suit celui de la réception.
        orderBy: { id: 'asc' },
        take: BATCH_SIZE,
        ...(cursor && { skip: 1, cursor: { id: cursor } }),
      });
      for (const row of rows) {
        yield `${JSON.stringify(toExportLine(row))}\n`;
      }
      if (rows.length < BATCH_SIZE) {
        return;
      }
      cursor = rows[rows.length - 1].id;
    }
  }
}
