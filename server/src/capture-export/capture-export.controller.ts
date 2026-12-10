import { Readable } from 'node:stream';
import { Controller, Get, Query, StreamableFile } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../auth/decorators.js';
import { Role } from '../entities/index.js';
import { CaptureExportService } from './capture-export.service.js';
import {
  CaptureExportQueryDto,
  CaptureListPageDto,
  CaptureListQueryDto,
} from './dto/capture-export-query.dto.js';

@ApiTags('admin · captures')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Non connecté' })
@ApiForbiddenResponse({ description: 'Réservé aux administrateurs' })
@Roles(Role.admin)
@Controller('admin/captures')
export class CaptureExportController {
  constructor(private readonly captureExport: CaptureExportService) {}

  @Get()
  @ApiOperation({
    summary: 'Liste les captures dans le format commun, sans identité',
    description:
      'Administration › Captures : toutes les captures, de la plus récente à la plus ancienne, par pages. Mêmes champs que l’export : ni compte ni appareil, seulement le pseudonyme des enregistrements.',
  })
  @ApiOkResponse({ type: CaptureListPageDto })
  @ApiBadRequestResponse({ description: 'Filtre invalide' })
  list(@Query() query: CaptureListQueryDto): Promise<CaptureListPageDto> {
    return this.captureExport.page(query);
  }

  @Get('export')
  @ApiOperation({
    summary: 'Exporte les captures dans le format commun (NDJSON)',
    description:
      'Une ligne JSON par capture, toutes sources confondues : provenance (appareil, modèle, points bruts ou lissés, jeu de points coco17), heures de prise et de réception, points en pixels et rapportés à l’image. Sans compte ni appareil : seulement le pseudonyme des enregistrements. Pour croiser les données et relancer des algorithmes de posture (server/docs/etude-harmonisation-donnees.md).',
  })
  @ApiProduces('application/x-ndjson')
  @ApiOkResponse({ description: 'dos-d-ane-captures-AAAA-MM-JJ.ndjson' })
  @ApiBadRequestResponse({ description: 'Filtre invalide' })
  export(@Query() query: CaptureExportQueryDto): StreamableFile {
    const day = new Date().toISOString().slice(0, 10);
    return new StreamableFile(Readable.from(this.captureExport.lines(query)), {
      type: 'application/x-ndjson; charset=utf-8',
      disposition: `attachment; filename="dos-d-ane-captures-${day}.ndjson"`,
    });
  }
}
