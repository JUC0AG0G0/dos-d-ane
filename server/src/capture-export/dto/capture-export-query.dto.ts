import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsISO8601, IsOptional, IsUUID } from 'class-validator';
import { SessionKind } from '../../entities/index.js';

/** Filtres de l'export : tous facultatifs, cumulés. */
export class CaptureExportQueryDto {
  @ApiPropertyOptional({
    enum: SessionKind,
    enumName: 'SessionKind',
    description: 'Type de session : recording pour les seuls enregistrements',
  })
  @IsOptional()
  @IsEnum(SessionKind, { message: 'Type de session inconnu' })
  kind?: SessionKind;

  @ApiPropertyOptional({ format: 'uuid', description: 'Une seule session' })
  @IsOptional()
  @IsUUID('all', { message: 'Identifiant invalide' })
  sessionId?: string;

  @ApiPropertyOptional({
    example: '2026-12-01T00:00:00.000Z',
    description: 'Captures prises à partir de ce moment (inclus)',
  })
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Date invalide' })
  from?: string;

  @ApiPropertyOptional({
    example: '2026-12-31T00:00:00.000Z',
    description: 'Captures prises avant ce moment (exclu)',
  })
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Date invalide' })
  to?: string;
}
