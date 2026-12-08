import { Body, Controller, Delete, HttpCode, HttpStatus } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.guard.js';
import { CurrentAuth } from '../auth/decorators.js';
import { AllowWithoutConsent } from '../consent/consent.js';
import { AccountDeletionService } from './account-deletion.service.js';
import { DeleteAccountDto } from './dto/delete-account.dto.js';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users/me')
export class AccountDeletionController {
  constructor(private readonly deletion: AccountDeletionService) {}

  @AllowWithoutConsent()
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Supprime son compte',
    description:
      'Supprime le compte, ses appareils et ses connexions. Les données de posture sont gardées de façon anonyme (détachées du compte) pour améliorer les modèles.',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: 'Mot de passe manquant' })
  @ApiUnauthorizedResponse({ description: 'Non connecté' })
  @ApiForbiddenResponse({ description: 'Mot de passe incorrect' })
  @ApiConflictResponse({ description: 'Dernier administrateur' })
  async delete(
    @CurrentAuth() auth: AuthContext,
    @Body() dto: DeleteAccountDto,
  ): Promise<void> {
    await this.deletion.delete(auth, dto.password);
  }
}
