import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconeScan } from '@/components/icones';
import { MODELES, type Modele } from '@/features/analysis';
import { couleurs, polices, rayons } from '@/styles/theme';

import { useModeleChoisi } from '../hooks/useModeleChoisi';

export function CarteDemarrer() {
  const [modele, choisir] = useModeleChoisi();

  return (
    <View style={styles.carte}>
      <Text style={styles.titre}>Démarrer une session</Text>
      <Text style={styles.texte}>
        Posez votre téléphone de profil, puis lancez l’analyse de votre posture.
      </Text>

      <View style={styles.choix}>
        <Text style={styles.libelleChoix}>Modèle d’IA</Text>
        <View style={styles.options}>
          {(Object.keys(MODELES) as Modele[]).map((cle) => {
            const actif = cle === modele;
            return (
              <Pressable
                key={cle}
                style={[styles.option, actif && styles.optionActive]}
                onPress={() => choisir(cle)}
                accessibilityRole="radio"
                accessibilityState={{ selected: actif }}
              >
                <Text style={[styles.optionNom, actif && styles.optionNomActif]}>
                  {MODELES[cle].nom}
                </Text>
                <Text style={[styles.optionDetail, actif && styles.optionDetailActif]}>
                  {MODELES[cle].detail}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Pressable
        style={({ pressed }) => [styles.bouton, pressed && styles.appuye]}
        onPress={() => router.push({ pathname: '/session-en-cours', params: { modele } })}
      >
        <IconeScan couleur={couleurs.vertFonce} />
        <Text style={styles.boutonTexte}>Démarrer</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  carte: {
    backgroundColor: couleurs.vert,
    borderRadius: rayons.carteMiseEnAvant,
    padding: 22,
    gap: 14,
  },
  titre: { fontFamily: polices.bold, fontSize: 20, color: couleurs.blanc },
  texte: { fontFamily: polices.regular, fontSize: 13, color: couleurs.vertSurVert },
  choix: { gap: 8 },
  libelleChoix: { fontFamily: polices.medium, fontSize: 12, color: couleurs.vertSurVert },
  options: { flexDirection: 'row', gap: 8 },
  option: {
    flex: 1,
    borderRadius: rayons.icone,
    borderWidth: 1,
    borderColor: couleurs.vertBordureBouton,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 2,
  },
  optionActive: { backgroundColor: couleurs.blanc, borderColor: couleurs.blanc },
  optionNom: { fontFamily: polices.semiBold, fontSize: 13, color: couleurs.blanc },
  optionNomActif: { color: couleurs.vertFonce },
  optionDetail: { fontFamily: polices.regular, fontSize: 11, color: couleurs.vertSurVert },
  optionDetailActif: { color: couleurs.texteSecondaire },
  bouton: {
    height: 50,
    borderRadius: rayons.bouton,
    backgroundColor: couleurs.blanc,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  boutonTexte: { fontFamily: polices.semiBold, fontSize: 15, color: couleurs.vertFonce },
  appuye: { opacity: 0.85 },
});
