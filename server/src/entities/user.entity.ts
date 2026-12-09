import type { User as UserRow } from '../generated/prisma/client.js';
import type { Role } from './role.js';
import { TimestampedEntity } from './base/base.entity.js';

export class User extends TimestampedEntity implements UserRow {
  email: string;
  displayName: string;
  passwordHash: string;
  role: Role;
  consentedAt: Date | null;
  consentVersion: string | null;
  /** Donné au premier enregistrement (P05…). */
  pseudonym: string | null;
}
