import { Controller, Get, Res } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthContext } from '../auth/auth.guard.js';
import { CurrentAuth } from '../auth/decorators.js';
import { AllowWithoutConsent } from '../consent/consent.js';
import { DataExportService } from './data-export.service.js';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users/me')
export class DataExportController {
  constructor(private readonly dataExport: DataExportService) {}

  @AllowWithoutConsent()
  @Get('export')
  @ApiOperation({
    summary: 'Exporte toutes ses données (JSON)',
    description:
      'Compte, consentement, appareils, connexions, sessions d’analyse avec pauses, participations, captures et points, alertes et résumés. Fichier en pièce jointe.',
  })
  @ApiOkResponse({ description: 'dos-d-ane-export-AAAA-MM-JJ.json' })
  @ApiUnauthorizedResponse({ description: 'Non connecté' })
  export(
    @CurrentAuth() auth: AuthContext,
    @Res({ passthrough: true }) response: Response,
  ) {
    const day = new Date().toISOString().slice(0, 10);
    response.attachment(`dos-d-ane-export-${day}.json`);
    return this.dataExport.export(auth);
  }
}
