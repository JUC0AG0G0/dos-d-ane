/**
 * Durée de conservation d'un enregistrement (edge/docs/plan-enregistrement.md
 * §4) : 6 mois, jamais après la fin du projet annoncée par la politique de
 * confidentialité (client/src/features/legal/components/PrivacyPolicy.tsx).
 */
export const RETENTION_MONTHS = 6;
export const RETENTION_LIMIT = new Date('2027-08-01T00:00:00Z');

const monthsLater = (date: Date, months: number) => {
  const later = new Date(date);
  later.setUTCMonth(later.getUTCMonth() + months);
  return later;
};

/** Date de suppression automatique d'un enregistrement créé à createdAt. */
export function expiresAt(createdAt: Date): Date {
  const end = monthsLater(createdAt, RETENTION_MONTHS);
  return end < RETENTION_LIMIT ? end : RETENTION_LIMIT;
}

/**
 * Enregistrements à supprimer à l'instant now : créés avant cette date ;
 * null une fois la date limite passée (tous).
 */
export function expiredBefore(now: Date): Date | null {
  return now >= RETENTION_LIMIT ? null : monthsLater(now, -RETENTION_MONTHS);
}
