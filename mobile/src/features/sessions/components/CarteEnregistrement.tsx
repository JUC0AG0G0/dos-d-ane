import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Carte } from '@/components/elements';
import { IconeChevron } from '@/components/icones';
import { couleurs, polices } from '@/styles/theme';

import { usePis } from '../hooks/usePis';

/** Invitation à un enregistrement guidé : seulement si le compte a un Raspberry Pi. */
export function CarteEnregistrement() {
  const pis = usePis();
  if (pis.statut !== 'ok' || pis.donnees.length === 0) return null;
  return (
    <Pressable
      onPress={() => router.push('/enregistrement')}
      style={({ pressed }) => pressed && styles.appuye}
      accessibilityRole="button"
    >
      <Carte style={styles.carte}>
        <View style={styles.texte}>
          <Text style={styles.titre}>Enregistrement guidé</Text>
          <Text style={styles.petit}>
            5 minutes de postures guidées devant votre Raspberry Pi, pour améliorer la détection.
          </Text>
        </View>
        <IconeChevron couleur={couleurs.ongletInactif} />
      </Carte>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  carte: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  texte: { flex: 1, gap: 4 },
  titre: { fontFamily: polices.semiBold, fontSize: 15, color: couleurs.texte },
  petit: {
    fontFamily: polices.regular,
    fontSize: 13,
    color: couleurs.texteSecondaire,
  },
  appuye: { opacity: 0.85 },
});
