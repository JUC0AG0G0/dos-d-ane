import { StyleSheet, Text, View } from 'react-native';

import { Carte } from '@/components/elements';
import { formaterHeure } from '@/utils/duree';
import { couleurs, couleursNiveau, polices, rayons } from '@/styles/theme';

import { ALERTES, dureeAlerte } from '../libelles';
import type { PostureEvent } from '../types/sessions.types';

/** Alertes du Raspberry Pi pendant la session, la plus récente en premier. */
export function CarteAlertes({ alertes }: { alertes: PostureEvent[] }) {
  return (
    <Carte style={styles.carte}>
      <View style={styles.entete}>
        <Text style={styles.titre}>Alertes</Text>
        <Text style={styles.sousTitre}>
          {alertes.length
            ? `${alertes.length} alerte${alertes.length > 1 ? 's' : ''}`
            : 'Une alerte apparaît après 1 minute de mauvaise posture.'}
        </Text>
      </View>
      {alertes.length === 0 ? (
        <Text style={styles.note}>Aucune alerte pour l’instant.</Text>
      ) : (
        alertes.map((alerte) => (
          <View key={alerte.id} style={styles.ligne}>
            <View style={styles.textes}>
              <Text style={styles.nom}>{ALERTES[alerte.type] ?? alerte.type}</Text>
              <Text style={styles.note}>
                {formaterHeure(Date.parse(alerte.startedAt))}
                {alerte.endedAt ? ` → ${formaterHeure(Date.parse(alerte.endedAt))}` : ''}
              </Text>
            </View>
            {alerte.endedAt ? (
              <Text style={styles.duree}>{dureeAlerte(alerte.durationSeconds ?? 0)}</Text>
            ) : (
              <View style={styles.enCours}>
                <Text style={styles.enCoursTexte}>En cours</Text>
              </View>
            )}
          </View>
        ))
      )}
    </Carte>
  );
}

const styles = StyleSheet.create({
  carte: { gap: 12 },
  entete: { gap: 2 },
  titre: { fontFamily: polices.semiBold, fontSize: 16, color: couleurs.texte },
  sousTitre: { fontFamily: polices.regular, fontSize: 12, color: couleurs.texteSecondaire },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: couleurs.bordure,
    paddingTop: 10,
  },
  textes: { flex: 1, gap: 2 },
  nom: { fontFamily: polices.medium, fontSize: 14, color: couleurs.texte },
  note: { fontFamily: polices.regular, fontSize: 12, color: couleurs.texteSecondaire },
  duree: {
    fontFamily: polices.medium,
    fontSize: 13,
    color: couleurs.texteSecondaire,
    fontVariant: ['tabular-nums'],
  },
  enCours: {
    backgroundColor: couleursNiveau.rouge,
    borderRadius: rayons.pastille,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  enCoursTexte: { fontFamily: polices.semiBold, fontSize: 12, color: couleurs.blanc },
});
