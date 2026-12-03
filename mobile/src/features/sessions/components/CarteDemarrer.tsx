import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconeScan } from '@/components/icones';
import { MODELES, type Modele } from '@/features/analysis';
import { couleurs, polices, rayons } from '@/styles/theme';

import { useModeleChoisi } from '../hooks/useModeleChoisi';
import { usePis } from '../hooks/usePis';
import { etatPi } from '../raspberry';

/**
 * Démarrer une session : avec ce téléphone (et le modèle d'IA choisi), ou avec
 * un Raspberry Pi du compte. Le choix de l'appareil n'apparaît que si le compte
 * a un Pi ; une session déjà lancée sur un Pi se rejoint.
 */
export function CarteDemarrer() {
  const [modele, choisirModele] = useModeleChoisi();
  const pis = usePis();
  const liste = pis.statut === 'ok' ? pis.donnees : [];
  const [choix, setChoix] = useState<string | null>(null);
  // Un Pi choisi qui se coupe entre-temps n'est plus proposé : retour au téléphone.
  const pi = liste.find((p) => p.id === choix && etatPi(p).utilisable) ?? null;
  const enSession = pi?.openSessionId ?? null;

  const demarrer = () =>
    pi
      ? router.push({
          pathname: '/session-pi',
          params: { piId: pi.id, nom: pi.name, ...(enSession && { sessionId: enSession }) },
        })
      : router.push({ pathname: '/session-en-cours', params: { modele } });

  return (
    <View style={styles.carte}>
      <Text style={styles.titre}>{enSession ? 'Session en cours' : 'Démarrer une session'}</Text>
      <Text style={styles.texte}>
        {enSession
          ? `« ${pi?.name} » analyse déjà votre posture : rejoignez la session pour la suivre.`
          : pi
            ? `Installez-vous de profil devant la webcam de « ${pi.name} », puis lancez l’analyse. Aucune image ne quitte le Raspberry Pi.`
            : 'Posez votre téléphone de profil, puis lancez l’analyse de votre posture.'}
      </Text>

      {liste.length > 0 ? (
        <View style={styles.choix}>
          <Text style={styles.libelleChoix}>Appareil</Text>
          <View style={styles.options}>
            <Option
              nom="Ce téléphone"
              detail="Sa caméra"
              actif={pi === null}
              onPress={() => setChoix(null)}
            />
            {liste.map((p) => {
              const etat = etatPi(p);
              return (
                <Option
                  key={p.id}
                  nom={p.name}
                  detail={etat.libelle}
                  actif={pi?.id === p.id}
                  desactive={!etat.utilisable}
                  onPress={() => setChoix(p.id)}
                />
              );
            })}
          </View>
        </View>
      ) : null}

      {pi ? null : (
        <View style={styles.choix}>
          <Text style={styles.libelleChoix}>Modèle d’IA</Text>
          <View style={styles.options}>
            {(Object.keys(MODELES) as Modele[]).map((cle) => (
              <Option
                key={cle}
                nom={MODELES[cle].nom}
                detail={MODELES[cle].detail}
                actif={cle === modele}
                onPress={() => choisirModele(cle)}
              />
            ))}
          </View>
        </View>
      )}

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

function Option({
  nom,
  detail,
  actif,
  desactive = false,
  onPress,
}: {
  nom: string;
  detail: string;
  actif: boolean;
  desactive?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.option, actif && styles.optionActive, desactive && styles.desactive]}
      onPress={onPress}
      disabled={desactive}
      accessibilityRole="radio"
      accessibilityState={{ selected: actif, disabled: desactive }}
    >
      <Text style={[styles.optionNom, actif && styles.optionNomActif]} numberOfLines={1}>
        {nom}
      </Text>
      <Text style={[styles.optionDetail, actif && styles.optionDetailActif]}>{detail}</Text>
    </Pressable>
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
  // Plusieurs Raspberry Pi : les options passent à la ligne.
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    flexGrow: 1,
    flexBasis: '40%',
    borderRadius: rayons.icone,
    borderWidth: 1,
    borderColor: couleurs.vertBordureBouton,
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 2,
  },
  optionActive: { backgroundColor: couleurs.blanc, borderColor: couleurs.blanc },
  desactive: { opacity: 0.5 },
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
