import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.guard.js';
import { CurrentAuth } from '../auth/decorators.js';
import { UserDto } from '../auth/dto/auth-responses.dto.js';
import { AllowWithoutConsent } from './consent.js';
import { ConsentService } from './consent.service.js';

@ApiTags('auth')
@ApiBearerAuth()
@Controller('auth')
export class ConsentController {
  constructor(private readonly consent: ConsentService) {}

  @AllowWithoutConsent()
  @Post('consent')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Accepte la version courante de la politique de confidentialité',
    description:
      'Sans elle, toute route répond 403 avec le code CONSENT_REQUIRED, sauf la déconnexion, /auth/me, l’export et la suppression du compte.',
  })
  @ApiOkResponse({ type: UserDto })
  @ApiUnauthorizedResponse({ description: 'Non connecté' })
  @ApiForbiddenResponse({
    description: 'Réservé aux comptes, pas aux appareils',
  })
  accept(@CurrentAuth() auth: AuthContext): Promise<UserDto> {
    return this.consent.accept(auth);
  }
}
