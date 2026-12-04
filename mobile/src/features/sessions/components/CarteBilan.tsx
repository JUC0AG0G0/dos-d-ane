import { StyleSheet, Text, View } from 'react-native';

import { Carte } from '@/components/elements';
import { formaterHeure } from '@/utils/duree';
import { couleurs, couleursNiveau, polices, rayons } from '@/styles/theme';

import { dureeLisible, totauxPosture } from '../bilan';
import { COULEURS } from '../libelles';
import type { LiveColor, PostureSummary } from '../types/sessions.types';

/** Ordre de la barre et de la légende ; « absent » plus clair que « mal vue ». */
const ETATS: { couleur: LiveColor; teinte: string }[] = [
  { couleur: 'green', teinte: couleursNiveau.vert },
  { couleur: 'orange', teinte: couleursNiveau.orange },
  { couleur: 'red', teinte: couleursNiveau.rouge },
  { couleur: 'ignored', teinte: couleursNiveau.gris },
  { couleur: 'absent', teinte: couleurs.bordure },
];

/**
 * Bilan des résumés du Raspberry Pi (un toutes les 5 min) : score de la
 * session et répartition du temps entre les états.
 */
export function CarteBilan({
  resumes,
  erreur,
  enCours,
}: {
  resumes: PostureSummary[] | null;
  erreur: boolean;
  /** Session pas finie : bilan depuis le début, qui avance par paliers. */
  enCours: boolean;
}) {
  const totaux = resumes?.length ? totauxPosture(resumes) : null;
  const dernier = resumes?.at(-1);
  const part = (secondes: number) => (totaux ? (100 * secondes) / totaux.total : 0);

  return (
    <Carte style={styles.carte}>
      <View style={styles.entete}>
        <Text style={styles.titre}>Bilan</Text>
        <Text style={styles.note}>
          {enCours
            ? dernier
              ? `Depuis le début, jusqu’à ${formaterHeure(Date.parse(dernier.periodEnd))} · un bilan toutes les 5 min`
              : 'Depuis le début de la session'
            : 'Sur toute la session'}
        </Text>
      </View>

      {erreur && !resumes ? (
        <Text style={styles.note}>Impossible de charger le bilan.</Text>
      ) : !resumes ? (
        <Text style={styles.note}>Chargement…</Text>
      ) : !totaux || totaux.total === 0 ? (
        <Text style={styles.note}>
          {enCours
            ? 'Premier bilan dans quelques minutes : le Raspberry Pi en envoie un toutes les 5 minutes.'
            : 'Aucun bilan reçu du Raspberry Pi.'}
        </Text>
      ) : (
        <>
          <View>
            <Text style={styles.score}>{totaux.score === null ? '—' : `${totaux.score} %`}</Text>
            <Text style={styles.note}>
              {totaux.score === null
                ? 'Pas assez d’images bien vues pour un score'
                : 'du temps en bonne posture'}
            </Text>
          </View>
          <View style={styles.barre} accessibilityLabel="Répartition du temps entre les états">
            {ETATS.map(({ couleur, teinte }) => (
              <View
                key={couleur}
                style={{ backgroundColor: teinte, width: `${part(totaux.secondes[couleur])}%` }}
              />
            ))}
          </View>
          {ETATS.filter(({ couleur }) => totaux.secondes[couleur] > 0).map(
            ({ couleur, teinte }) => (
              <View key={couleur} style={styles.legende}>
                <View style={[styles.pastille, { backgroundColor: teinte }]} />
                <Text style={styles.libelle}>{COULEURS[couleur].libelle}</Text>
                <Text style={styles.valeur}>
                  {Math.round(part(totaux.secondes[couleur]))} % ·{' '}
                  {dureeLisible(totaux.secondes[couleur])}
                </Text>
              </View>
            ),
          )}
        </>
      )}
    </Carte>
  );
}

const styles = StyleSheet.create({
  carte: { gap: 12 },
  entete: { gap: 2 },
  titre: { fontFamily: polices.semiBold, fontSize: 16, color: couleurs.texte },
  note: { fontFamily: polices.regular, fontSize: 12, color: couleurs.texteSecondaire },
  score: {
    fontFamily: polices.bold,
    fontSize: 32,
    color: couleurs.texte,
    fontVariant: ['tabular-nums'],
  },
  barre: {
    flexDirection: 'row',
    height: 12,
    borderRadius: rayons.pastille,
    overflow: 'hidden',
    backgroundColor: couleurs.fond,
  },
  legende: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pastille: { width: 10, height: 10, borderRadius: 5 },
  libelle: { flex: 1, fontFamily: polices.regular, fontSize: 13, color: couleurs.texte },
  valeur: {
    fontFamily: polices.regular,
    fontSize: 13,
    color: couleurs.texteSecondaire,
    fontVariant: ['tabular-nums'],
  },
});
