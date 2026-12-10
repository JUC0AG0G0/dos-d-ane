import { SetMetadata } from '@nestjs/common';

/** Version de la politique à accepter ; la changer redemande le consentement à tous. */
export const CONSENT_VERSION = '2026-12-10';

export const CONSENT_REQUIRED_CODE = 'CONSENT_REQUIRED';

export const ALLOW_WITHOUT_CONSENT_KEY = 'allowWithoutConsent';

/**
 * Route accessible sans avoir accepté la version courante : de quoi se
 * déconnecter, accepter, exporter ses données ou supprimer son compte.
 */
export const AllowWithoutConsent = () =>
  SetMetadata(ALLOW_WITHOUT_CONSENT_KEY, true);

export const consentRequired = (user: {
  consentedAt: Date | null;
  consentVersion: string | null;
}) => !user.consentedAt || user.consentVersion !== CONSENT_VERSION;
