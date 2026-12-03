/*
 * Modèles d'IA proposés pour l'analyse, choisis dans l'app avant la session.
 * La page (pose.ts) reçoit le choix dans son adresse (`pose.html?modele=thunder`).
 * Quel que soit le modèle, seuls l'oreille, l'épaule et la hanche du côté filmé
 * servent : angles, seuils et bilan ne changent pas, on compare les modèles seuls.
 * Aucun import : ce fichier est compilé dans la page et testé sans compilation.
 */

export const MODELES = {
  lightning: { nom: 'MoveNet Lightning', detail: 'Rapide' },
  thunder: { nom: 'MoveNet Thunder', detail: 'Plus précis, plus lent' },
} as const;

export type Modele = keyof typeof MODELES;

export const MODELE_PAR_DEFAUT: Modele = 'lightning';

/** Modèle désigné par un texte (adresse de la page, choix enregistré) ; celui par défaut s'il est inconnu. */
export function lireModele(texte: string | null | undefined): Modele {
  return texte && Object.prototype.hasOwnProperty.call(MODELES, texte)
    ? (texte as Modele)
    : MODELE_PAR_DEFAUT;
}
