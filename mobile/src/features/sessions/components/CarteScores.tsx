import { StyleSheet, Text, View } from 'react-native';

import { Carte } from '@/components/elements';
import { formaterHeure } from '@/utils/duree';
import { couleurs, polices } from '@/styles/theme';

import type { PostureSummary } from '../types/sessions.types';

/** Score de chaque période de 5 min : la posture se dégrade-t-elle au fil de la session ? */
export function CarteScores({ resumes }: { resumes: PostureSummary[] }) {
  const premier = resumes[0];
  const dernier = resumes.at(-1);
  return (
    <Carte style={styles.carte}>
      <Text style={styles.titre}>Score toutes les 5 minutes</Text>
      <View style={styles.barres} accessibilityLabel="Score par période de 5 minutes">
        {resumes.map((r) => (
          <View key={r.id} style={styles.colonne}>
            {r.score === null ? (
              <View style={[styles.barre, styles.sansScore]} />
            ) : (
              <View style={[styles.barre, { height: `${Math.max(r.score, 2)}%` }]} />
            )}
          </View>
        ))}
      </View>
      {premier && dernier ? (
        <View style={styles.heures}>
          <Text style={styles.note}>{formaterHeure(Date.parse(premier.periodStart))}</Text>
          <Text style={styles.note}>{formaterHeure(Date.parse(dernier.periodEnd))}</Text>
        </View>
      ) : null}
      <Text style={styles.note}>Barre grise : pas de score (image mal vue ou absent).</Text>
    </Carte>
  );
}

const styles = StyleSheet.create({
  carte: { gap: 8 },
  titre: { fontFamily: polices.semiBold, fontSize: 16, color: couleurs.texte },
  barres: { flexDirection: 'row', alignItems: 'flex-end', height: 110, gap: 4 },
  colonne: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  barre: { backgroundColor: couleurs.vert, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  sansScore: { height: 4, backgroundColor: couleurs.bordure },
  heures: { flexDirection: 'row', justifyContent: 'space-between' },
  note: { fontFamily: polices.regular, fontSize: 11, color: couleurs.texteSecondaire },
});
