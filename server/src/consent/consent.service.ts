import { Injectable } from '@nestjs/common';
import type { AuthContext } from '../auth/auth.guard.js';
import { AuthService } from '../auth/auth.service.js';
import type { UserDto } from '../auth/dto/auth-responses.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CONSENT_VERSION } from './consent.js';

@Injectable()
export class ConsentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async accept(auth: AuthContext): Promise<UserDto> {
    await this.prisma.user.update({
      where: { id: auth.userId },
      data: { consentedAt: new Date(), consentVersion: CONSENT_VERSION },
    });
    return this.auth.me(auth);
  }
}
