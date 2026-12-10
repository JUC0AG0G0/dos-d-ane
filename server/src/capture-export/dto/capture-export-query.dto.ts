import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { DeviceType, SessionKind } from '../../entities/index.js';

const DEVICE_TYPES = Object.values(DeviceType);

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

  @ApiPropertyOptional({
    enum: DEVICE_TYPES,
    description: 'Type d’appareil qui a pris la capture',
  })
  @IsOptional()
  @IsIn(DEVICE_TYPES, { message: 'Type d’appareil inconnu' })
  deviceType?: string;
}

/** Liste de la page admin : mêmes filtres, de la plus récente à la plus ancienne. */
export class CaptureListQueryDto extends CaptureExportQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'nextCursor de la page précédente',
  })
  @IsOptional()
  @IsUUID('all', { message: 'Curseur invalide' })
  cursor?: string;

  // Paramètre en texte (ValidationPipe sans transform) : converti par le service.
  @ApiPropertyOptional({ example: 50, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Limite invalide' })
  @Min(1, { message: 'Limite invalide' })
  @Max(100, { message: 'Limite invalide' })
  limit?: string;
}

export class CaptureListPageDto {
  @ApiProperty({
    type: 'array',
    items: { type: 'object' },
    description:
      'Captures au format commun (mêmes champs qu’une ligne de l’export), de la plus récente à la plus ancienne',
  })
  items: object[];

  @ApiProperty({
    type: String,
    nullable: true,
    format: 'uuid',
    description: 'À passer en cursor pour la page suivante ; null à la fin',
  })
  nextCursor: string | null;

  @ApiProperty({
    example: 1234,
    description: 'Nombre de captures avec ces filtres',
  })
  total: number;
}
