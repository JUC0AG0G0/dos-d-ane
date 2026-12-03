import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Carte } from '@/components/elements';
import { couleurs, couleursNiveau, polices, rayons } from '@/styles/theme';

import { etatPi } from '../raspberry';
import type { Device } from '../types/sessions.types';

type Etat =
  { statut: 'chargement' } | { statut: 'ok'; donnees: Device[] } | { statut: 'erreur' };

/**
 * Appareil qui analysera la session : ce téléphone, ou un Raspberry Pi du
 * compte. `choix` = id du Pi, null pour ce téléphone.
 */
export function ChoixAppareil({
  pis,
  choix,
  surChoix,
}: {
  pis: Etat;
  choix: string | null;
  surChoix: (choix: string | null) => void;
}) {
  return (
    <Carte style={styles.carte}>
      <Text style={styles.titre}>Avec quel appareil ?</Text>
      <Ligne
        nom="Ce téléphone"
        detail="Sa caméra, posée de profil"
        coche={choix === null}
        onPress={() => surChoix(null)}
      />
      {pis.statut === 'chargement' ? (
        <Text style={styles.note}>Recherche de vos Raspberry Pi…</Text>
      ) : pis.statut === 'erreur' ? (
        <Text style={styles.note}>Impossible de charger vos Raspberry Pi.</Text>
      ) : pis.donnees.length === 0 ? (
        <Text style={styles.note}>
          Pour analyser avec un Raspberry Pi, ajoutez-le depuis le site (Paramètres › Appareils
          connectés).
        </Text>
      ) : (
        pis.donnees.map((pi) => {
          const etat = etatPi(pi);
          return (
            <Ligne
              key={pi.id}
              nom={pi.name}
              detail={etat.explication ?? 'Sa webcam, l’analyse reste sur le Raspberry Pi'}
              etat={etat.libelle}
              enLigne={etat.utilisable}
              coche={choix === pi.id}
              desactive={!etat.utilisable}
              onPress={() => surChoix(pi.id)}
            />
          );
        })
      )}
    </Carte>
  );
}

function Ligne({
  nom,
  detail,
  etat,
  enLigne = false,
  coche,
  desactive = false,
  onPress,
}: {
  nom: string;
  detail: string;
  etat?: string;
  enLigne?: boolean;
  coche: boolean;
  desactive?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.ligne, coche && styles.ligneCochee, desactive && styles.desactive]}
      onPress={onPress}
      disabled={desactive}
      accessibilityRole="radio"
      accessibilityState={{ checked: coche, disabled: desactive }}
    >
      <View style={[styles.rond, coche && styles.rondCoche]}>
        {coche ? <View style={styles.point} /> : null}
      </View>
      <View style={styles.textes}>
        <View style={styles.nomEtat}>
          <Text style={styles.nom}>{nom}</Text>
          {etat ? (
            <View style={styles.etat}>
              <View
                style={[
                  styles.pointEtat,
                  { backgroundColor: enLigne ? couleurs.pointDirect : couleursNiveau.gris },
                ]}
              />
              <Text style={styles.etatTexte}>{etat}</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.detail}>{detail}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  carte: { gap: 10 },
  titre: { fontFamily: polices.semiBold, fontSize: 16, color: couleurs.texte },
  note: { fontFamily: polices.regular, fontSize: 13, color: couleurs.texteSecondaire },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    borderRadius: rayons.icone,
    padding: 12,
  },
  ligneCochee: { borderColor: couleurs.vert, backgroundColor: couleurs.vertFondPastille },
  desactive: { opacity: 0.5 },
  rond: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: couleurs.ongletInactif,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rondCoche: { borderColor: couleurs.vert },
  point: { width: 10, height: 10, borderRadius: 5, backgroundColor: couleurs.vert },
  textes: { flex: 1, gap: 2 },
  nomEtat: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  nom: { fontFamily: polices.semiBold, fontSize: 14, color: couleurs.texte },
  etat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pointEtat: { width: 7, height: 7, borderRadius: 3.5 },
  etatTexte: { fontFamily: polices.medium, fontSize: 12, color: couleurs.texteSecondaire },
  detail: { fontFamily: polices.regular, fontSize: 12, color: couleurs.texteSecondaire },
});
