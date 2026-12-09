import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Carte } from '@/components/elements';
import { IconeFlecheGauche } from '@/components/icones';
import { couleurs, couleursNiveau, espaces, polices, rayons } from '@/styles/theme';
import { formaterDuree } from '@/utils/duree';

import { fusionnerAlertes } from '../bilan';
import { useBilan } from '../hooks/useBilan';
import { useDirect } from '../hooks/useDirect';
import { useSessionPi } from '../hooks/useSessionPi';
import { dureeActive } from '../raspberry';
import type { AnalysisSessionStatus } from '../types/sessions.types';
import { CarteAlertes } from './CarteAlertes';
import { CarteBilan } from './CarteBilan';
import { CarteDirect } from './CarteDirect';
import { CarteScores } from './CarteScores';

const STATUTS: Record<AnalysisSessionStatus, { libelle: string; texte: string }> = {
  setup: { libelle: 'En préparation', texte: 'La session n’est pas encore lancée.' },
  running: {
    libelle: 'En cours',
    texte:
      'Le Raspberry Pi analyse votre posture. Vous pouvez quitter cet écran : la session continue.',
  },
  paused: { libelle: 'En pause', texte: 'La webcam du Raspberry Pi est éteinte.' },
  ended: { libelle: 'Terminée', texte: 'La webcam du Raspberry Pi est éteinte.' },
};

/**
 * Session analysée par un Raspberry Pi : le téléphone la lance, la met en
 * pause et l'arrête ; aucune image ne passe par lui.
 */
export function EcranSessionPi({
  piId,
  nom,
  sessionId,
}: {
  piId: string;
  nom: string;
  sessionId?: string;
}) {
  const { etat, occupe, recharger, pause, reprendre, terminer } = useSessionPi(piId, sessionId);
  const session = etat.statut === 'ok' ? etat.session : null;
  const enCours = session?.status === 'running';
  const enPause = session?.status === 'paused';
  // Le flux annonce pause, reprise et fin (aussi depuis le site) : on relit la session.
  const direct = useDirect(session?.id ?? null, enCours || enPause, recharger);
  const bilan = useBilan(session);
  // Après l'arrêt, le direct est fermé : les fins d'alertes arrivent par le bilan.
  const alertes = fusionnerAlertes(bilan.alertes, direct.alertes);
  const lancee = !!session && session.status !== 'setup';
  // Pi rejoint en plein enregistrement (Démarrer → Rejoindre) : pas d'analyse à montrer.
  const enregistrement = session?.kind === 'recording' ? session.id : null;
  useEffect(() => {
    if (enregistrement)
      router.replace({ pathname: '/enregistrement', params: { sessionId: enregistrement } });
  }, [enregistrement]);

  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    if (!enCours) return;
    const id = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(id);
  }, [enCours]);

  const confirmerFin = () =>
    Alert.alert('Terminer la session ?', `Le Raspberry Pi arrête d’analyser.`, [
      { text: 'Continuer', style: 'cancel' },
      { text: 'Terminer', style: 'destructive', onPress: () => void terminer() },
    ]);

  return (
    <SafeAreaView style={styles.ecran} edges={['top', 'bottom']}>
      <View style={styles.barreHaut}>
        <Pressable
          style={styles.boutonRond}
          onPress={() => router.back()}
          accessibilityLabel="Retour"
          hitSlop={8}
        >
          <IconeFlecheGauche couleur={couleurs.texte} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.contenu}>
        <Text style={styles.titre}>{nom}</Text>

        {etat.statut === 'lancement' ? (
          <Carte style={styles.centre}>
            <ActivityIndicator color={couleurs.vert} />
            <Text style={styles.texte}>
              {sessionId ? 'Chargement de la session…' : `Lancement sur « ${nom} »…`}
            </Text>
          </Carte>
        ) : etat.statut === 'erreur' ? (
          <Carte style={styles.bloc}>
            <Text style={styles.titreCarte}>Impossible de lancer la session</Text>
            <Text style={styles.texte}>{etat.message}</Text>
          </Carte>
        ) : (
          session && (
            <Carte style={styles.bloc}>
              <View style={styles.statut}>
                <View
                  style={[
                    styles.point,
                    { backgroundColor: enCours ? couleurs.pointDirect : couleursNiveau.gris },
                  ]}
                />
                <Text style={styles.statutTexte}>{STATUTS[session.status].libelle}</Text>
              </View>
              <Text style={styles.chrono}>{formaterDuree(dureeActive(session, maintenant))}</Text>
              <Text style={styles.texteSecondaire}>{STATUTS[session.status].texte}</Text>
            </Carte>
          )
        )}

        {enCours || enPause ? (
          <CarteDirect
            etat={direct.etat}
            enPause={enPause}
            connecte={direct.connecte}
            maintenant={maintenant}
          />
        ) : null}
        {lancee ? (
          <CarteBilan
            resumes={bilan.resumes}
            erreur={bilan.erreur}
            enCours={session?.status !== 'ended'}
          />
        ) : null}
        {lancee && bilan.resumes?.length ? <CarteScores resumes={bilan.resumes} /> : null}
        {lancee ? <CarteAlertes alertes={alertes} /> : null}
      </ScrollView>

      <View style={styles.boutons}>
        {session?.status === 'running' ? (
          <>
            <Bouton texte="Pause" onPress={pause} desactive={occupe} secondaire />
            <Bouton texte="Terminer" onPress={confirmerFin} desactive={occupe} />
          </>
        ) : session?.status === 'paused' ? (
          <>
            <Bouton texte="Terminer" onPress={confirmerFin} desactive={occupe} secondaire />
            <Bouton texte="Reprendre" onPress={reprendre} desactive={occupe} />
          </>
        ) : etat.statut !== 'lancement' ? (
          <Bouton texte="Fermer" onPress={() => router.back()} />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

function Bouton({
  texte,
  onPress,
  desactive = false,
  secondaire = false,
}: {
  texte: string;
  onPress: () => void;
  desactive?: boolean;
  secondaire?: boolean;
}) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.bouton,
        secondaire && styles.boutonSecondaire,
        (pressed || desactive) && styles.appuye,
      ]}
      onPress={onPress}
      disabled={desactive}
    >
      <Text style={[styles.boutonTexte, secondaire && styles.boutonTexteSecondaire]}>{texte}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ecran: { flex: 1, backgroundColor: couleurs.fond },
  barreHaut: { paddingHorizontal: espaces.bordEcran, paddingVertical: 8 },
  boutonRond: {
    width: 40,
    height: 40,
    borderRadius: rayons.pastille,
    backgroundColor: couleurs.carte,
    borderColor: couleurs.bordure,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contenu: {
    paddingHorizontal: espaces.bordEcran,
    paddingBottom: 12,
    gap: espaces.entreCartes,
  },
  titre: { fontFamily: polices.bold, fontSize: 22, color: couleurs.texte },
  centre: { alignItems: 'center', gap: 10 },
  bloc: { gap: 8 },
  titreCarte: { fontFamily: polices.semiBold, fontSize: 16, color: couleurs.texte },
  texte: { fontFamily: polices.regular, fontSize: 14, color: couleurs.texte },
  texteSecondaire: { fontFamily: polices.regular, fontSize: 13, color: couleurs.texteSecondaire },
  statut: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  point: { width: 8, height: 8, borderRadius: 4 },
  statutTexte: { fontFamily: polices.semiBold, fontSize: 13, color: couleurs.texteSecondaire },
  chrono: {
    fontFamily: polices.bold,
    fontSize: 40,
    color: couleurs.texte,
    fontVariant: ['tabular-nums'],
  },
  boutons: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: espaces.bordEcran,
    paddingBottom: 12,
  },
  bouton: {
    flex: 1,
    height: 50,
    borderRadius: rayons.bouton,
    backgroundColor: couleurs.vert,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boutonSecondaire: {
    backgroundColor: couleurs.carte,
    borderColor: couleurs.vertBordureBouton,
    borderWidth: 1,
  },
  appuye: { opacity: 0.6 },
  boutonTexte: { fontFamily: polices.semiBold, fontSize: 15, color: couleurs.blanc },
  boutonTexteSecondaire: { color: couleurs.vertFonce },
});
