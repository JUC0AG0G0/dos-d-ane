import { couleursNiveau } from '@/styles/theme';

import type { LiveColor, LivePosture, PostureEventType } from './types/sessions.types';

/** Mêmes libellés que le site (client/src/features/sessions/utils.ts). */
export const POSTURES: Record<LivePosture, string> = {
  GOOD: 'Bonne posture',
  FORWARD_HEAD: 'Tête en avant ou baissée',
  TRUNK_FORWARD: 'Dos penché en avant',
  TRUNK_BACKWARD: 'Allongé dans la chaise',
};

export const ALERTES: Record<PostureEventType, string> = {
  FORWARD_HEAD: 'Tête en avant ou baissée',
  TRUNK_FORWARD: 'Dos penché en avant',
  TRUNK_BACKWARD: 'Allongé dans la chaise',
  IMMOBILE: 'Assis trop longtemps',
};

/** État d'une image (ou d'une période) : en direct et dans les bilans. */
export const COULEURS: Record<LiveColor, { libelle: string; couleur: string }> = {
  green: { libelle: 'Tout va bien', couleur: couleursNiveau.vert },
  orange: { libelle: 'À surveiller', couleur: couleursNiveau.orange },
  red: { libelle: 'Alerte', couleur: couleursNiveau.rouge },
  ignored: { libelle: 'Image mal vue', couleur: couleursNiveau.gris },
  absent: { libelle: 'Personne absente', couleur: couleursNiveau.gris },
};

/** « il y a 12 s », « il y a 3 min ». */
export function ilYA(date: string, maintenant: number): string {
  const secondes = Math.max(0, Math.round((maintenant - Date.parse(date)) / 1000));
  if (secondes < 60) return `il y a ${secondes} s`;
  if (secondes < 3600) return `il y a ${Math.floor(secondes / 60)} min`;
  return `il y a ${Math.floor(secondes / 3600)} h`;
}

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

/** « mar. 3 déc. », à l'heure du téléphone. */
export function jour(date: string): string {
  const d = new Date(date);
  return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`;
}

/** « 14:05 », à l'heure du téléphone. */
export function heure(date: string): string {
  const d = new Date(date);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** « 45 s », « 4 min 10 s » : une alerte dure souvent moins d'une minute. */
export function dureeAlerte(secondes: number): string {
  if (secondes < 60) return `${secondes} s`;
  const reste = secondes % 60;
  return `${Math.floor(secondes / 60)} min${reste ? ` ${reste} s` : ''}`;
}
