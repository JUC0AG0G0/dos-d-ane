import { useKeepAwake } from 'expo-keep-awake';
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

import {
  ANNONCE_S,
  chrono,
  LIBELLES_ETAPES,
  piEnregistrable,
  POSTURES_DEMANDEES,
  secondesRestantes,
} from '../enregistrement';
import { useDirect } from '../hooks/useDirect';
import { useEnregistrementPi } from '../hooks/useEnregistrementPi';
import { usePis } from '../hooks/usePis';
import { etatPi } from '../raspberry';
import type { LiveStep } from '../types/sessions.types';
import { MascotteConsigne } from './MascotteConsigne';

/** Ce que deviennent les données : le texte de l'accord (le même que sur le site). */
const USAGES = [
  'Le Raspberry Pi analyse l’image comme d’habitude : elle reste dans le Pi et n’est jamais enregistrée.',
  'À chaque image, la position de 17 points de votre corps (yeux, oreilles, épaules, hanches…) est envoyée au serveur, avec la consigne affichée à ce moment-là.',
  'Ces données servent seulement à entraîner et à vérifier l’IA qui reconnaît les postures. Un administrateur vérifie que chaque consigne a été suivie.',
  'Elles sont rangées sous un pseudonyme (P05, P06…), pas sous votre nom, et supprimées au bout de 6 mois.',
];

const DEROULE = [
  '2 minutes de travail normal, pour connaître votre posture habituelle',
  '4 postures de 30 secondes, dans un ordre tiré au hasard',
  '15 secondes de retour à la normale après chaque posture',
];

const images = (n: number) =>
  `${n.toLocaleString('fr-FR')} image${n > 1 ? 's' : ''} reçue${n > 1 ? 's' : ''}`;

/**
 * Session d'enregistrement : à quoi servent les données, choix du Pi et
 * accord, puis la consigne du Pi en grand avec la mascotte et le compte à
 * rebours, puis le nombre d'images reçues. `sessionId` : enregistrement déjà
 * lancé à rejoindre (depuis la liste, ou un Pi en cours d'enregistrement).
 */
export function EcranEnregistrement({ sessionId }: { sessionId?: string }) {
  const enr = useEnregistrementPi(sessionId);
  const session = enr.session;
  const enCours = session?.status === 'running';
  const direct = useDirect(session?.id ?? null, enCours, enr.recharger);

  const confirmerArret = () =>
    Alert.alert(
      'Arrêter l’enregistrement ?',
      'Il ne pourra pas reprendre : il faudra en recommencer un. Les images déjà reçues sont conservées.',
      [
        { text: 'Continuer', style: 'cancel' },
        {
          text: 'Arrêter',
          style: 'destructive',
          onPress: () => void enr.arreter(),
        },
      ],
    );
  const confirmerSuppression = () =>
    Alert.alert(
      'Supprimer l’enregistrement ?',
      'Les positions reçues seront supprimées du serveur et ne serviront pas à entraîner l’IA.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => void enr.supprimer().then((ok) => ok && router.back()),
        },
      ],
    );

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

      {enr.chargement ? (
        <ActivityIndicator color={couleurs.vert} style={styles.chargement} />
      ) : enr.erreur ? (
        <View style={styles.contenu}>
          <Carte style={styles.bloc}>
            <Text style={styles.titreCarte}>Impossible de charger l’enregistrement</Text>
            <Text style={styles.texte}>{enr.erreur}</Text>
          </Carte>
        </View>
      ) : !session ? (
        <Preparation occupe={enr.occupe} demarrer={enr.demarrer} />
      ) : session.status === 'ended' ? (
        <>
          <ScrollView contentContainerStyle={styles.contenu}>
            <Text style={styles.titre}>Enregistrement terminé</Text>
            <Carte style={styles.bloc}>
              <Text style={styles.titreCarte}>Merci !</Text>
              <Text style={styles.texte}>
                {session.captureCount > 0
                  ? `${images(session.captureCount)}. Un administrateur vérifiera que chaque consigne a été suivie avant de s’en servir pour entraîner l’IA.`
                  : 'Aucune image reçue.'}
              </Text>
            </Carte>
          </ScrollView>
          <View style={styles.boutons}>
            <Bouton
              texte="Supprimer"
              onPress={confirmerSuppression}
              desactive={enr.occupe}
              secondaire
            />
            <Bouton texte="Fermer" onPress={() => router.back()} />
          </View>
        </>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.contenu}>
            <Text style={styles.titre}>Enregistrement en cours</Text>
            {direct.etape ? (
              <CarteEtape etape={direct.etape} />
            ) : (
              <Carte style={styles.centre}>
                <ActivityIndicator color={couleurs.vert} />
                <Text style={styles.texte}>
                  Le Raspberry Pi allume sa caméra : la première consigne arrive.
                </Text>
              </Carte>
            )}
            {!direct.connecte && direct.etape ? (
              <Text style={styles.avertissement}>
                Connexion au serveur perdue : le Raspberry Pi continue, continuez à suivre la
                consigne.
              </Text>
            ) : null}
            <Text style={styles.texteSecondaire}>
              {images(session.captureCount)} par le serveur.
            </Text>
          </ScrollView>
          <View style={styles.boutons}>
            <Bouton texte="Arrêter" onPress={confirmerArret} desactive={enr.occupe} secondaire />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

/** Avant de démarrer : explication, postures demandées, choix du Pi, accord. */
function Preparation({
  occupe,
  demarrer,
}: {
  occupe: boolean;
  demarrer: (piId: string) => Promise<boolean>;
}) {
  const pis = usePis();
  const liste = pis.statut === 'ok' ? pis.donnees : [];
  const libres = liste.filter(piEnregistrable);
  const [choix, setChoix] = useState<string | null>(null);
  const [accord, setAccord] = useState(false);
  // Un seul Pi disponible : choisi d'office.
  const piId = libres.some((p) => p.id === choix)
    ? choix
    : libres.length === 1
      ? libres[0].id
      : null;

  return (
    <>
      <ScrollView contentContainerStyle={styles.contenu}>
        <Text style={styles.titre}>Enregistrement</Text>
        <Text style={styles.texteSecondaire}>
          Aidez-nous à améliorer la détection des postures : 5 minutes de postures guidées devant
          votre Raspberry Pi. Votre posture n’est pas analysée, suivez simplement les consignes.
        </Text>

        <Carte style={styles.bloc}>
          <Text style={styles.titreCarte}>À quoi servent les données</Text>
          {USAGES.map((texte) => (
            <Text key={texte} style={styles.texte}>
              • {texte}
            </Text>
          ))}
        </Carte>

        <Carte style={styles.bloc}>
          <Text style={styles.titreCarte}>Déroulé (5 minutes)</Text>
          {DEROULE.map((texte, i) => (
            <Text key={texte} style={styles.texte}>
              {i + 1}. {texte}
            </Text>
          ))}
          <Text style={styles.texteSecondaire}>
            Installez-vous de profil face au Raspberry Pi et gardez cet écran ouvert : il affiche
            chaque consigne.
          </Text>
          <View style={styles.grille}>
            {POSTURES_DEMANDEES.map((consigne) => (
              <View key={consigne} style={styles.case}>
                <MascotteConsigne consigne={consigne} demo />
                <Text style={styles.legende}>{LIBELLES_ETAPES[consigne]}</Text>
              </View>
            ))}
          </View>
        </Carte>

        <Carte style={styles.bloc}>
          <Text style={styles.titreCarte}>Raspberry Pi</Text>
          {pis.statut === 'chargement' ? (
            <ActivityIndicator color={couleurs.vert} />
          ) : liste.length === 0 ? (
            <Text style={styles.texte}>
              Aucun Raspberry Pi sur votre compte : ajoutez-en un sur le site, avec le code de son
              étiquette.
            </Text>
          ) : (
            liste.map((pi) => {
              const libre = piEnregistrable(pi);
              const actif = pi.id === piId;
              return (
                <Pressable
                  key={pi.id}
                  style={[styles.option, actif && styles.optionActive, !libre && styles.desactive]}
                  onPress={() => setChoix(pi.id)}
                  disabled={!libre}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: actif, disabled: !libre }}
                >
                  <Text style={styles.optionNom}>{pi.name}</Text>
                  <Text style={styles.texteSecondaire}>{etatPi(pi).libelle}</Text>
                </Pressable>
              );
            })
          )}
        </Carte>

        <Pressable
          style={styles.accord}
          onPress={() => setAccord((a) => !a)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: accord }}
        >
          <View style={[styles.caseACocher, accord && styles.caseCochee]}>
            {accord ? <Text style={styles.coche}>✓</Text> : null}
          </View>
          <Text style={[styles.texte, styles.accordTexte]}>
            J’accepte que la position des points de mon corps soit envoyée et conservée 6 mois sous
            pseudonyme, pour entraîner l’IA de Dos d’âne. Je peux arrêter à tout moment.
          </Text>
        </Pressable>
      </ScrollView>

      <View style={styles.boutons}>
        <Bouton
          texte="Démarrer l’enregistrement"
          onPress={() => piId && void demarrer(piId)}
          desactive={!accord || !piId || occupe}
        />
      </View>
    </>
  );
}

/** Consigne en grand, mascotte, compte à rebours, consigne suivante. */
function CarteEtape({ etape }: { etape: LiveStep }) {
  useKeepAwake();
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const reste = secondesRestantes(etape.endsAt, maintenant);
  const bientot = etape.next !== null && reste <= ANNONCE_S;

  return (
    <Carte style={styles.bloc}>
      <Text style={styles.texteSecondaire}>
        Étape {etape.index} sur {etape.total} · {LIBELLES_ETAPES[etape.label]}
      </Text>
      <View style={styles.barre}>
        <View
          style={[styles.barrePleine, { width: `${(100 * (etape.index - 1)) / etape.total}%` }]}
        />
      </View>
      <MascotteConsigne consigne={etape.label} />
      <Text style={styles.consigne}>{etape.instruction}</Text>
      <Text style={styles.chrono}>{chrono(reste)}</Text>
      <Text style={bientot ? styles.suivanteBientot : styles.texteSecondaire}>
        {etape.next ? `Ensuite : ${etape.next}` : 'Dernière étape'}
      </Text>
    </Carte>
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
  chargement: { marginTop: 40 },
  contenu: {
    paddingHorizontal: espaces.bordEcran,
    paddingBottom: 12,
    gap: espaces.entreCartes,
  },
  titre: { fontFamily: polices.bold, fontSize: 22, color: couleurs.texte },
  centre: { alignItems: 'center', gap: 10 },
  bloc: { gap: 10 },
  titreCarte: {
    fontFamily: polices.semiBold,
    fontSize: 16,
    color: couleurs.texte,
  },
  texte: { fontFamily: polices.regular, fontSize: 14, color: couleurs.texte },
  texteSecondaire: {
    fontFamily: polices.regular,
    fontSize: 13,
    color: couleurs.texteSecondaire,
  },
  avertissement: {
    fontFamily: polices.medium,
    fontSize: 13,
    color: couleursNiveau.rouge,
  },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  case: { flexBasis: '47%', flexGrow: 1, gap: 4 },
  legende: {
    fontFamily: polices.medium,
    fontSize: 12,
    color: couleurs.texte,
    textAlign: 'center',
  },
  option: {
    borderRadius: rayons.icone,
    borderWidth: 1,
    borderColor: couleurs.bordure,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  optionActive: {
    borderColor: couleurs.vert,
    backgroundColor: couleurs.vertFondPastille,
  },
  desactive: { opacity: 0.5 },
  optionNom: {
    fontFamily: polices.semiBold,
    fontSize: 14,
    color: couleurs.texte,
  },
  accord: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  accordTexte: { flex: 1 },
  caseACocher: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: couleurs.vert,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: couleurs.carte,
  },
  caseCochee: { backgroundColor: couleurs.vert },
  coche: {
    color: couleurs.blanc,
    fontFamily: polices.bold,
    fontSize: 15,
    lineHeight: 18,
  },
  barre: {
    height: 6,
    borderRadius: 3,
    backgroundColor: couleurs.vertFondIcone,
    overflow: 'hidden',
  },
  barrePleine: { height: '100%', backgroundColor: couleurs.vert },
  consigne: {
    fontFamily: polices.bold,
    fontSize: 24,
    color: couleurs.texte,
    textAlign: 'center',
  },
  chrono: {
    fontFamily: polices.bold,
    fontSize: 56,
    color: couleurs.vert,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  suivanteBientot: {
    fontFamily: polices.semiBold,
    fontSize: 16,
    color: couleurs.vertTexte,
    backgroundColor: couleurs.vertFondIcone,
    borderRadius: rayons.icone,
    padding: 12,
    textAlign: 'center',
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
  boutonTexte: {
    fontFamily: polices.semiBold,
    fontSize: 15,
    color: couleurs.blanc,
  },
  boutonTexteSecondaire: { color: couleurs.vertFonce },
});
