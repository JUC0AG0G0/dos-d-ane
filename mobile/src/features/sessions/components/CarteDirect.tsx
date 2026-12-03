import { StyleSheet, Text, View } from 'react-native';

import { Carte } from '@/components/elements';
import { couleurs, couleursNiveau, polices, rayons } from '@/styles/theme';

import { COULEURS, ilYA, POSTURES } from '../libelles';
import { niveauxMascotte } from '../raspberry';
import type { LiveState } from '../types/sessions.types';
import { Mascotte } from './Mascotte';

/** Au-delà, le Pi est sans doute coupé (il envoie un état toutes les 1 à 30 s). */
const SILENCE_MS = 2 * 60 * 1000;

const degres = (valeur: number | null) => (valeur === null ? '—' : `${Math.round(valeur)}°`);

/** Dernier état envoyé par le Raspberry Pi (flux /live). */
export function CarteDirect({
  etat,
  enPause,
  connecte,
  maintenant,
}: {
  etat: LiveState | null;
  enPause: boolean;
  connecte: boolean;
  maintenant: number;
}) {
  // Coupé du serveur, le téléphone ne reçoit plus rien : ce n'est pas la faute du Pi.
  const silencieux =
    connecte && !!etat && maintenant - Date.parse(etat.receivedAt) > SILENCE_MS;
  // Couleur inconnue (Pi plus récent que l'app) : affichée telle quelle, en gris.
  const couleur = etat
    ? (COULEURS[etat.color] ?? { libelle: etat.color, couleur: couleursNiveau.gris })
    : null;
  const mascotte = etat ? niveauxMascotte(etat) : null;

  return (
    <Carte style={styles.carte}>
      <View style={styles.entete}>
        <Text style={styles.titre}>En direct</Text>
        <Text style={styles.sousTitre}>
          {enPause
            ? 'En pause : la webcam du Raspberry Pi est éteinte'
            : connecte
              ? 'Mis à jour à chaque image analysée'
              : 'Connexion au serveur…'}
        </Text>
      </View>

      {etat && couleur ? (
        <>
          <View style={[styles.bandeau, { backgroundColor: couleur.couleur }]}>
            <Text style={styles.bandeauTitre}>{couleur.libelle}</Text>
            {etat.posture ? (
              <Text style={styles.bandeauTexte}>{POSTURES[etat.posture] ?? etat.posture}</Text>
            ) : null}
          </View>
          {mascotte ? <Mascotte {...mascotte} /> : null}
          <View style={styles.valeurs}>
            {/* Avec la mascotte, ses pastilles donnent déjà les angles. */}
            {mascotte ? null : (
              <>
                <Valeur libelle="Tête" valeur={degres(etat.headAngle)} />
                <Valeur libelle="Tronc" valeur={degres(etat.trunkAngle)} />
              </>
            )}
            <Valeur
              libelle="Score de la période"
              valeur={etat.score === null ? '—' : `${etat.score} %`}
            />
          </View>
          <Text style={[styles.note, silencieux && styles.alerte]}>
            Dernière image {ilYA(etat.receivedAt, maintenant)}
            {silencieux ? ' : le Raspberry Pi n’envoie plus rien. Est-il allumé ?' : ''}
          </Text>
        </>
      ) : (
        <Text style={styles.note}>
          {enPause
            ? 'L’analyse reprendra à la fin de la pause.'
            : 'En attente de la première image du Raspberry Pi…'}
        </Text>
      )}
    </Carte>
  );
}

function Valeur({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <View style={styles.valeur}>
      <Text style={styles.note}>{libelle}</Text>
      <Text style={styles.valeurTexte}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  carte: { gap: 12 },
  entete: { gap: 2 },
  titre: { fontFamily: polices.semiBold, fontSize: 16, color: couleurs.texte },
  sousTitre: { fontFamily: polices.regular, fontSize: 12, color: couleurs.texteSecondaire },
  bandeau: { borderRadius: rayons.icone, padding: 14, gap: 2 },
  bandeauTitre: { fontFamily: polices.bold, fontSize: 18, color: couleurs.blanc },
  bandeauTexte: { fontFamily: polices.medium, fontSize: 14, color: couleurs.blanc },
  valeurs: { flexDirection: 'row' },
  valeur: { flex: 1, gap: 2 },
  valeurTexte: {
    fontFamily: polices.semiBold,
    fontSize: 20,
    color: couleurs.texte,
    fontVariant: ['tabular-nums'],
  },
  note: { fontFamily: polices.regular, fontSize: 12, color: couleurs.texteSecondaire },
  alerte: { color: couleursNiveau.rouge },
});
