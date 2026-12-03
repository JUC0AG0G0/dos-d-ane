import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconeScan } from '@/components/icones';
import { couleurs, polices, rayons } from '@/styles/theme';

import type { Device } from '../types/sessions.types';

/** `pi` : le Raspberry Pi choisi ; sans lui, l'analyse se fait avec ce téléphone. */
export function CarteDemarrer({ pi = null }: { pi?: Device | null }) {
  const enSession = pi?.openSessionId ?? null;
  const demarrer = () =>
    pi
      ? router.push({
          pathname: '/session-pi',
          params: { piId: pi.id, nom: pi.name, ...(enSession && { sessionId: enSession }) },
        })
      : router.push('/session-en-cours');

  return (
    <View style={styles.carte}>
      <Text style={styles.titre}>
        {enSession ? 'Session en cours' : 'Démarrer une session'}
      </Text>
      <Text style={styles.texte}>
        {enSession
          ? `« ${pi?.name} » analyse déjà votre posture : rejoignez la session pour la suivre.`
          : pi
            ? `Installez-vous de profil devant la webcam de « ${pi.name} », puis lancez l’analyse.`
            : 'Posez votre téléphone de profil, puis lancez l’analyse de votre posture.'}
      </Text>
      <Pressable
        style={({ pressed }) => [styles.bouton, pressed && styles.appuye]}
        onPress={demarrer}
      >
        <IconeScan couleur={couleurs.vertFonce} />
        <Text style={styles.boutonTexte}>{enSession ? 'Rejoindre' : 'Démarrer'}</Text>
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
