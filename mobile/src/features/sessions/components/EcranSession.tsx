import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AvertissementSante, Carte } from '@/components/elements';
import { Ecran, EnTete } from '@/components/layouts/Ecran';
import { couleurs, polices } from '@/styles/theme';

import { usePis } from '../hooks/usePis';
import { etatPi } from '../raspberry';
import { CarteDemarrer } from './CarteDemarrer';
import { ChoixAppareil } from './ChoixAppareil';

const CONSEILS_TELEPHONE = [
  'Posez le téléphone de côté, à hauteur d’épaule, à 1 ou 2 m.',
  'Oreille, épaule et hanche doivent être visibles à l’écran.',
  'Évitez le contre-jour : la lumière doit venir de face ou du côté.',
];

const CONSEILS_PI = [
  'La webcam vous voit de côté, à 1 ou 1,5 m, un peu plus haut que le bureau.',
  'Oreille, épaule et hanche doivent rester dans le champ.',
  'Évitez le contre-jour : la lumière doit venir de face ou du côté.',
];

export function EcranSession() {
  const pis = usePis();
  const [choix, setChoix] = useState<string | null>(null);
  // Un Pi choisi qui se coupe entre-temps n'est plus proposé : retour au téléphone.
  const pi =
    pis.statut === 'ok'
      ? (pis.donnees.find((p) => p.id === choix && etatPi(p).utilisable) ?? null)
      : null;

  return (
    <Ecran>
      <EnTete
        titre="Session"
        sousTitre="Analyse de votre posture, par ce téléphone ou un Raspberry Pi"
      />
      <ChoixAppareil pis={pis} choix={pi?.id ?? null} surChoix={setChoix} />
      <CarteDemarrer pi={pi} />

      <Carte style={styles.placement}>
        <Text style={styles.titreCarte}>
          {pi ? 'Bien placer la webcam' : 'Bien placer le téléphone'}
        </Text>
        {(pi ? CONSEILS_PI : CONSEILS_TELEPHONE).map((conseil) => (
          <View key={conseil} style={styles.ligne}>
            <View style={styles.puce} />
            <Text style={styles.conseil}>{conseil}</Text>
          </View>
        ))}
        <Text style={styles.vieprivee}>
          {pi
            ? 'Aucune image ne quitte le Raspberry Pi : seuls vos angles, vos alertes et votre score sont envoyés au serveur.'
            : 'Aucune image n’est enregistrée ni envoyée : seuls vos angles moyens et le temps passé en bonne posture sont gardés, sur ce téléphone.'}
        </Text>
      </Carte>

      <AvertissementSante />
    </Ecran>
  );
}

const styles = StyleSheet.create({
  placement: { gap: 10 },
  titreCarte: { fontFamily: polices.semiBold, fontSize: 16, color: couleurs.texte },
  ligne: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  puce: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: couleurs.vert, marginTop: 6 },
  conseil: { flex: 1, fontFamily: polices.regular, fontSize: 14, color: couleurs.texte },
  vieprivee: { fontFamily: polices.regular, fontSize: 12, color: couleurs.texteSecondaire },
});
