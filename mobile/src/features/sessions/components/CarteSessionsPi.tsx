import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Carte } from '@/components/elements';
import { IconeChevron } from '@/components/icones';
import { useChargement } from '@/hooks/useChargement';
import { couleurs, polices } from '@/styles/theme';

import { dureeLisible } from '../bilan';
import { heure, jour } from '../libelles';
import { sessionsService } from '../services/sessions.service';
import type { SessionSummary } from '../types/sessions.types';

const AFFICHEES = 10;

/** Dernières sessions terminées analysées par un Raspberry Pi. */
const chargerSessionsPi = () =>
  sessionsService
    .ended(50)
    .then((sessions) =>
      sessions.filter((s) => s.devices.some((d) => d.type === 'raspberry')).slice(0, AFFICHEES),
    );

/**
 * Sessions sur un Raspberry Pi, gardées par le serveur (l'historique de cet
 * écran ne contient que les sessions faites avec ce téléphone). Rien n'est
 * affiché pour un compte sans session sur un Pi.
 */
export function CarteSessionsPi() {
  const [etat] = useChargement(chargerSessionsPi);
  if (etat.statut === 'chargement' || (etat.statut === 'ok' && etat.donnees.length === 0)) {
    return null;
  }

  return (
    <Carte style={styles.carte}>
      <Text style={styles.titre}>Sessions sur un Raspberry Pi</Text>
      {etat.statut === 'erreur' ? (
        <Text style={styles.note}>Impossible de charger les sessions : {etat.message}</Text>
      ) : (
        etat.donnees.map((session) => <Ligne key={session.id} session={session} />)
      )}
    </Carte>
  );
}

function Ligne({ session }: { session: SessionSummary }) {
  const pi = session.devices.find((d) => d.type === 'raspberry');
  const debut = session.startedAt ?? session.endedAt;
  const ouvrir = () =>
    pi &&
    router.push({
      pathname: '/session-pi',
      params: { piId: pi.id, nom: pi.name, sessionId: session.id },
    });

  return (
    <Pressable
      style={({ pressed }) => [styles.ligne, pressed && styles.appuye]}
      onPress={ouvrir}
      accessibilityRole="button"
    >
      <View style={styles.textes}>
        <Text style={styles.date}>{debut ? `${jour(debut)} · ${heure(debut)}` : 'Session'}</Text>
        <Text style={styles.note}>
          {dureeLisible(session.durationSeconds ?? 0)}
          {pi ? ` · ${pi.name}` : ''}
        </Text>
      </View>
      <View style={styles.resultat}>
        <Text style={styles.score}>{session.score === null ? '—' : `${session.score} %`}</Text>
        <Text style={styles.note}>
          {session.alertCount} alerte{session.alertCount > 1 ? 's' : ''}
        </Text>
      </View>
      <IconeChevron couleur={couleurs.ongletInactif} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  carte: { gap: 4 },
  titre: { fontFamily: polices.semiBold, fontSize: 16, color: couleurs.texte, marginBottom: 4 },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: couleurs.bordure,
  },
  appuye: { opacity: 0.6 },
  textes: { flex: 1, gap: 2 },
  date: { fontFamily: polices.medium, fontSize: 14, color: couleurs.texte },
  note: { fontFamily: polices.regular, fontSize: 12, color: couleurs.texteSecondaire },
  resultat: { alignItems: 'flex-end', gap: 2 },
  score: {
    fontFamily: polices.semiBold,
    fontSize: 16,
    color: couleurs.texte,
    fontVariant: ['tabular-nums'],
  },
});
