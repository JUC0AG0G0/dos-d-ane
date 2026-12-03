import type { couleursNiveau } from '@/styles/theme';

import type { AnalysisSession, Device, LiveColor, LiveState } from './types/sessions.types';

type NiveauCouleur = keyof typeof couleursNiveau;

const NIVEAUX: Partial<Record<LiveColor, NiveauCouleur>> = {
  green: 'vert',
  orange: 'orange',
  red: 'rouge',
};

/**
 * Niveaux du cou et du tronc de la mascotte d'après l'état d'un Pi : la partie
 * en cause (posture annoncée par le Pi) prend la couleur de l'image, l'autre
 * reste verte. Ce sont les seuils du Pi, pas ceux du téléphone. null si l'image
 * n'est pas jugée (mal vue, personne absente) ou sans angles.
 */
export function niveauxMascotte(
  etat: LiveState,
): { cou: number; tronc: number; niveauCou: NiveauCouleur; niveauTronc: NiveauCouleur } | null {
  const niveau = NIVEAUX[etat.color];
  if (!niveau || etat.headAngle === null || etat.trunkAngle === null) return null;
  const troncEnCause = etat.posture === 'TRUNK_FORWARD' || etat.posture === 'TRUNK_BACKWARD';
  return {
    cou: etat.headAngle,
    tronc: etat.trunkAngle,
    niveauCou: etat.posture === 'FORWARD_HEAD' ? niveau : 'vert',
    niveauTronc: troncEnCause ? niveau : 'vert',
  };
}

export interface EtatPi {
  libelle: string;
  /** Ce qu'il faut savoir avant de le choisir ; null si rien. */
  explication: string | null;
  utilisable: boolean;
}

/**
 * Raspberry Pi proposés pour une session. Un Pi à la clé révoquée est caché :
 * il ne revient qu'avec le code de son étiquette, saisi sur le site.
 */
export function pisDuCompte(appareils: Device[]): Device[] {
  return appareils.filter((a) => a.type === 'raspberry' && a.keyStatus !== 'revoked');
}

/** Même règle que le site (client/src/utils/raspberry.ts) : le serveur refuse les autres. */
export function etatPi(pi: Device): EtatPi {
  if (pi.keyStatus === 'pending')
    return {
      libelle: 'En attente',
      explication: 'Il récupère sa clé dans quelques secondes.',
      utilisable: false,
    };
  // Avant « hors ligne » : une session lancée se rejoint même Pi coupé.
  if (pi.openSessionId)
    return {
      libelle: 'En session',
      explication: 'Une session est en cours : vous pouvez la rejoindre.',
      utilisable: true,
    };
  if (!pi.online)
    return {
      libelle: 'Hors ligne',
      explication: 'Pas connecté au serveur : éteint ou sans réseau.',
      utilisable: false,
    };
  return { libelle: 'En ligne', explication: null, utilisable: true };
}

/** Durée active en secondes (pauses non comprises), comme le serveur la calcule. */
export function dureeActive(session: AnalysisSession, maintenant: number): number {
  if (!session.startedAt) return 0;
  const fin = session.endedAt ? Date.parse(session.endedAt) : maintenant;
  const pauses = session.pauses.reduce(
    (total, p) =>
      total +
      Math.max(0, Math.min(p.endedAt ? Date.parse(p.endedAt) : fin, fin) - Date.parse(p.startedAt)),
    0,
  );
  return Math.max(0, Math.floor((fin - Date.parse(session.startedAt) - pauses) / 1000));
}
