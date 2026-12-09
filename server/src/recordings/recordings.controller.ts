import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { Roles } from '../auth/decorators.js';
import { Role } from '../entities/index.js';
import {
  RecordingDetailDto,
  RecordingSummaryDto,
  ReviewStepDto,
  StepCapturesDto,
} from './dto/recordings.dto.js';
import { RecordingsService } from './recordings.service.js';

/**
 * Vérification des sessions d'enregistrement par l'admin
 * (edge/docs/plan-enregistrement.md §5, contrat : edge/docs/liaison-serveur.md §9).
 */
@ApiTags('recordings')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Non connecté' })
@ApiForbiddenResponse({ description: 'Réservé aux administrateurs' })
@Roles(Role.admin)
@Controller('recordings')
export class RecordingsController {
  constructor(private readonly recordings: RecordingsService) {}

  @Get()
  @ApiOperation({
    summary: 'Liste les enregistrements, le plus récent en premier',
    description:
      'Avec le nombre d’étapes à vérifier, validées et retirées (calibration non comprise), et la date de suppression automatique.',
  })
  @ApiOkResponse({ type: [RecordingSummaryDto] })
  list(): Promise<RecordingSummaryDto[]> {
    return this.recordings.list();
  }

  // Avant :id, sinon « export.csv » serait pris pour un identifiant.
  @Get('export.csv')
  @ApiOperation({
    summary: 'Exporte les étapes validées (CSV) pour l’entraînement',
    description:
      'Une ligne par image, sans TRANSITION ni calibration : personne (pseudonyme), session, etape, heure, etiquette, cote, puis x, y, c des 17 points (x0 … c16, ordre de MoveNet). Pas d’angles : ils se recalculent avec le code du Pi.',
  })
  @ApiProduces('text/csv')
  @ApiOkResponse({ description: 'dos-d-ane-enregistrements-AAAA-MM-JJ.csv' })
  exportCsv(@Res({ passthrough: true }) response: Response): Promise<string> {
    const day = new Date().toISOString().slice(0, 10);
    response.attachment(`dos-d-ane-enregistrements-${day}.csv`);
    return this.recordings.exportCsv();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Détail d’un enregistrement et de ses étapes' })
  @ApiOkResponse({ type: RecordingDetailDto })
  @ApiNotFoundResponse({ description: 'Enregistrement introuvable' })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<RecordingDetailDto> {
    return this.recordings.get(id);
  }

  @Get(':id/steps/:index/captures')
  @ApiOperation({
    summary: 'Points de chaque image d’une étape',
    description:
      'Pour dessiner les squelettes et les courbes d’angles ; l’étape 1 (calibration) donne la bonne posture de la personne.',
  })
  @ApiOkResponse({ type: StepCapturesDto })
  @ApiNotFoundResponse({ description: 'Enregistrement ou étape introuvable' })
  stepCaptures(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('index', ParseIntPipe) index: number,
  ): Promise<StepCapturesDto> {
    return this.recordings.stepCaptures(id, index);
  }

  @Patch(':id/steps/:index')
  @ApiOperation({
    summary: 'Valide ou retire une étape',
    description:
      'Retirée, l’étape perd ses points tout de suite (définitif) ; seul son statut reste, pour le rapport.',
  })
  @ApiOkResponse({ type: RecordingDetailDto })
  @ApiBadRequestResponse({ description: 'Décision inconnue, ou calibration' })
  @ApiNotFoundResponse({ description: 'Enregistrement ou étape introuvable' })
  @ApiConflictResponse({
    description: 'Enregistrement en cours, ou étape déjà retirée',
  })
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('index', ParseIntPipe) index: number,
    @Body() dto: ReviewStepDto,
  ): Promise<RecordingDetailDto> {
    return this.recordings.review(id, index, dto);
  }

  @Post(':id/validate')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Valide toutes les étapes encore à vérifier',
    description: 'Calibration exceptée ; les étapes retirées le restent.',
  })
  @ApiOkResponse({ type: RecordingDetailDto })
  @ApiNotFoundResponse({ description: 'Enregistrement introuvable' })
  @ApiConflictResponse({ description: 'Enregistrement en cours' })
  validateAll(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RecordingDetailDto> {
    return this.recordings.validateAll(id);
  }
}
