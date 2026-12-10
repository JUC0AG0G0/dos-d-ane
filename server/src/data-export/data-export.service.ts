import { Injectable } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';

const byDate = { createdAt: 'asc' } as const;

/**
 * Toutes les données du compte (droit d'accès et portabilité, art. 15 et 20
 * RGPD), sans les empreintes de mot de passe, de clé ni de code d'appairage.
 */
@Injectable()
export class DataExportService {
  constructor(private readonly prisma: PrismaService) {}

  async export(auth: AuthContext) {
    const userId = auth.userId;
    const [account, devices, authSessions, analysisSessions] =
      await Promise.all([
        this.prisma.user.findUniqueOrThrow({
          where: { id: userId },
          select: {
            id: true,
            email: true,
            displayName: true,
            role: true,
            consentedAt: true,
            consentVersion: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        this.prisma.device.findMany({
          where: { userId },
          select: {
            id: true,
            name: true,
            type: true,
            model: true,
            captureEligible: true,
            keyCreatedAt: true,
            createdAt: true,
            updatedAt: true,
          },
          orderBy: byDate,
        }),
        this.prisma.authSession.findMany({
          where: { userId },
          select: {
            id: true,
            deviceId: true,
            kind: true,
            ipAddress: true,
            userAgent: true,
            createdAt: true,
            lastUsedAt: true,
            expiresAt: true,
            revokedAt: true,
          },
          orderBy: byDate,
        }),
        this.prisma.analysisSession.findMany({
          where: { userId },
          select: {
            id: true,
            createdAt: true,
            startedAt: true,
            endedAt: true,
            pauses: {
              select: { startedAt: true, endedAt: true },
              orderBy: { startedAt: 'asc' },
            },
            deviceSessions: {
              select: {
                id: true,
                deviceId: true,
                startedAt: true,
                endedAt: true,
                captures: {
                  select: {
                    id: true,
                    capturedAt: true,
                    imageWidth: true,
                    imageHeight: true,
                    model: true,
                    processing: true,
                    keypoints: {
                      select: {
                        bodyPart: true,
                        x: true,
                        y: true,
                        confidence: true,
                      },
                      orderBy: { bodyPart: 'asc' },
                    },
                  },
                  orderBy: { capturedAt: 'asc' },
                },
                postureEvents: {
                  select: {
                    id: true,
                    type: true,
                    startedAt: true,
                    endedAt: true,
                    headAngleAvg: true,
                    trunkAngleAvg: true,
                    causes: true,
                  },
                  orderBy: { startedAt: 'asc' },
                },
                postureSummaries: {
                  select: {
                    id: true,
                    periodStart: true,
                    periodEnd: true,
                    score: true,
                    secondsGreen: true,
                    secondsOrange: true,
                    secondsRed: true,
                    secondsIgnored: true,
                    secondsAbsent: true,
                  },
                  orderBy: { periodStart: 'asc' },
                },
              },
              orderBy: { startedAt: 'asc' },
            },
          },
          orderBy: byDate,
        }),
      ]);
    const { consentedAt, consentVersion, ...user } = account;
    return {
      exportedAt: new Date(),
      account: user,
      consent: { consentedAt, consentVersion },
      devices,
      authSessions,
      analysisSessions,
    };
  }
}
