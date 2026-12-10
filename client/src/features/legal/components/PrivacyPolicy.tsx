import { Link } from 'react-router-dom';
import { LegalDocument, LegalSection } from './LegalDocument';

export function PrivacyPolicy() {
  return (
    <LegalDocument
      title="Politique de confidentialité"
      intro="Quelles données Dos d'âne traite, pourquoi, combien de temps, et comment exercer vos droits, conformément au Règlement général sur la protection des données (RGPD) et à la loi Informatique et Libertés."
    >
      <LegalSection title="Responsable du traitement">
        <ul>
          <li>Responsable : uha40</li>
          <li>Délégué à la protection des données (DPO) : uha40@uha.fr</li>
          <li>Contact pour vos données : uha40@uha.fr</li>
        </ul>
      </LegalSection>

      <LegalSection title="Données collectées">
        <p>Dos d'âne ne collecte que ce dont il a besoin pour fonctionner :</p>
        <ul>
          <li>
            <strong>Compte</strong> : adresse email, nom affiché, mot de passe
            (jamais stocké en clair, seulement une empreinte calculée avec
            scrypt), rôle, dates de création et de modification, date et version
            de la politique de confidentialité que vous avez acceptée.
          </li>
          <li>
            <strong>Appareils et connexions</strong> : nom et type de
            l'appareil, navigateur et système (lus dans le User-Agent), adresse
            IP, dates de connexion, de dernière activité, d'expiration et de
            déconnexion.
          </li>
          <li>
            <strong>Posture</strong> : pour chaque capture, la date de la prise
            et celle de la réception, la taille de l'image et la position de
            points du corps (au plus 17 : tête, épaules, coudes, poignets,
            hanches, genoux, chevilles…). Le téléphone envoie l'oreille,
            l'épaule et la hanche du côté filmé, toutes les 30 secondes au plus.
            Chaque capture garde aussi sa provenance : le modèle d'analyse qui a
            placé les points (par exemple MoveNet Thunder) et s'ils ont été
            lissés ou non.{' '}
            <strong>
              L'image elle-même n'est jamais enregistrée ni transmise à un tiers
            </strong>
            .
          </li>
          <li>
            <strong>Alertes et résumés du Raspberry Pi</strong> : calculés sur
            le Pi, qui n'envoie ni image ni point du corps en dehors des séances
            d'enregistrement. Pour chaque alerte, son type (tête en avant, tronc
            penché en avant ou en arrière, assis trop longtemps), ses heures de
            début et de fin, les angles moyens de la tête et du tronc et la part
            de chaque cause ; toutes les 5 minutes, un résumé : score de posture
            et temps passé en bonne, moyenne ou mauvaise posture, image ignorée
            ou personne absente.
          </li>
          <li>
            <strong>Séance d'enregistrement</strong> (facultative, si vous
            acceptez d'y participer) : le Raspberry Pi vous demande de prendre
            une suite de postures (bonne posture, tête en avant, buste penché…)
            et envoie, pour chaque image, la position des 17 points du corps,
            l'heure, la consigne affichée à ce moment et le côté vu par la
            caméra. Le serveur y ajoute un pseudonyme (par exemple P05) et la
            date de votre accord.{' '}
            <strong>Aucune image ne quitte le Raspberry Pi.</strong>
          </li>
        </ul>
        <p>
          Les points du corps, les alertes et les résumés peuvent révéler des
          informations sur votre santé (troubles de la posture, gêne physique).
          Ils sont donc traités comme des données de santé au sens de l'article
          9 du RGPD.
        </p>
      </LegalSection>

      <LegalSection title="Finalités et bases légales">
        <ul>
          <li>
            Créer et gérer votre compte, vous connecter : exécution des{' '}
            <Link to="/legal/terms">conditions d'utilisation</Link> (art. 6.1.b
            du RGPD).
          </li>
          <li>
            Sécuriser les connexions (adresse IP, User-Agent, historique des
            sessions) et vous permettre de déconnecter un appareil : intérêt
            légitime à protéger votre compte (art. 6.1.f).
          </li>
          <li>
            Analyser votre posture et vous proposer des conseils et des
            exercices : votre consentement explicite (art. 6.1.a et 9.2.a).
          </li>
          <li>
            Gérer les comptes (attribuer ou retirer le rôle d'administrateur) :
            intérêt légitime à administrer le service (art. 6.1.f).
          </li>
          <li>
            Repérer les problèmes de posture les plus fréquents et entraîner les
            modèles d'analyse pour améliorer les exercices : statistiques
            agrégées et données pseudonymisées, sans nom, email ni identifiant
            de compte. Votre consentement explicite (art. 6.1.a et 9.2.a).
          </li>
          <li>
            Croiser les données des différents capteurs (caméra du Raspberry Pi,
            téléphone, autres capteurs ajoutés plus tard) et relancer d'autres
            algorithmes de détection de posture sur les points déjà enregistrés,
            pour comparer les modèles et améliorer l'analyse : vos données
            pseudonymisées, sur le serveur du projet, avec votre consentement
            explicite (art. 6.1.a et 9.2.a). Ces nouveaux calculs ne servent
            qu'à la recherche du projet : ils ne vous concernent pas
            personnellement et ne changent pas les conseils déjà affichés.
          </li>
          <li>
            Entraîner l'IA de Dos d'âne à reconnaître les postures à partir des
            séances d'enregistrement : votre consentement explicite, donné avant
            chaque séance en cochant la case d'accord (art. 6.1.a et 9.2.a).
            Sans cet accord, la séance ne démarre pas ; le refuser ne change
            rien à l'utilisation normale de Dos d'âne. Vous pouvez arrêter une
            séance à tout moment.
          </li>
        </ul>
        <p>
          <strong>
            Le consentement est obligatoire pour utiliser Dos d'âne
          </strong>{' '}
          : l'application n'a pas d'autre usage que l'analyse de votre posture.
          Il est demandé à l'inscription et enregistré avec sa date et la
          version de cette politique. Si la politique change de façon
          importante, une nouvelle version vous est présentée à la connexion :
          tant que vous ne l'avez pas acceptée, vous pouvez seulement vous
          déconnecter, exporter vos données ou supprimer votre compte. Vous
          retirez votre consentement en supprimant votre compte.
        </p>
        <p>
          Les conseils sont générés automatiquement à partir de vos points du
          corps. Ils n'ont aucun effet juridique et ne vous engagent à rien.
        </p>
      </LegalSection>

      <LegalSection title="Destinataires">
        <p>
          Vos données ne sont ni vendues, ni louées, ni utilisées à des fins
          publicitaires. Seuls les membres de l'équipe projet chargés de
          l'administration y ont accès, dans la limite de leurs missions. Les
          données restent hébergées en France et ne sont pas transférées hors de
          l'Union européenne.
        </p>
        <p>
          Pour gérer les comptes, les administrateurs voient la liste des
          utilisateurs : nom affiché, rôle, date d'inscription et adresse email
          masquée (par exemple j***@exemple.fr). Ils ne peuvent afficher
          l'adresse complète que compte par compte. Pour la posture, ils voient
          des statistiques agrégées et peuvent exporter les captures (points du
          corps, dates, provenance) pour les croiser et les réanalyser : cet
          export ne contient ni nom, ni email, ni identifiant de compte ou
          d'appareil, seulement le pseudonyme des séances d'enregistrement.
        </p>
        <p>
          Les séances d'enregistrement sont vérifiées une à une par un
          administrateur, qui voit le pseudonyme, la date, le squelette dessiné
          à partir des points et les angles de la tête, du tronc et du cou, mais
          ni votre nom, ni votre email, ni aucune image. Il valide chaque étape
          où la consigne a été suivie et retire les autres, dont les points sont
          alors supprimés. Seules les étapes validées servent à l'entraînement.
        </p>
      </LegalSection>

      <LegalSection title="Durées de conservation">
        <ul>
          <li>
            Compte : jusqu'à sa suppression, au plus tard le 1er aout 2027 sans
            connexion, et au plus tard à la fin du projet (le 1er aout 2027).
          </li>
          <li>
            Historique des connexions (adresse IP, User-Agent) : sera conservé
            jusqu'au 1er aout 2027
          </li>
          <li>
            Données de posture (sessions, pauses, captures, alertes et résumés)
            : conservées tant que le compte existe, au plus tard le 1er aout
            2027. Vous pouvez supprimer une session et ses données à tout moment
            depuis sa page.
          </li>
          <li>
            Séances d'enregistrement : 6 mois après la séance, au plus tard le
            1er aout 2027, puis supprimées automatiquement avec tous leurs
            points. Vous pouvez en supprimer une plus tôt depuis sa page, dans
            Sessions.
          </li>
        </ul>
        <p>
          Supprimer votre compte supprime votre email, votre nom affiché, votre
          mot de passe, vos appareils et l'historique de vos connexions. Vos
          données de posture sont conservées détachées de votre compte et de vos
          appareils (seul le type d'appareil est gardé, par exemple « Raspberry
          Pi »), pour entraîner et améliorer les modèles, au plus tard jusqu'au
          1er aout 2027. Elles ne contiennent plus rien qui vous nomme, mais
          sont pseudonymisées et non anonymes : des points du corps peuvent
          rester propres à une personne. Pour qu'elles soient supprimées elles
          aussi, supprimez vos sessions avant votre compte. Les séances
          d'enregistrement restent sous leur pseudonyme jusqu'à leur suppression
          automatique, 6 mois après la séance.
        </p>
      </LegalSection>

      <LegalSection title="Stockage dans votre navigateur">
        <p>
          Dos d'âne n'utilise pas de cookie. Il garde dans le stockage local de
          votre navigateur (localStorage) votre jeton de session, votre nom
          affiché et votre email, ainsi que l'identifiant de l'appareil pour le
          reconnaître à la connexion suivante. Ces éléments sont strictement
          nécessaires au service et ne demandent donc pas de consentement
          (article 82 de la loi Informatique et Libertés). Ils sont effacés à la
          déconnexion, sauf l'identifiant de l'appareil.
        </p>
      </LegalSection>

      <LegalSection title="Sécurité">
        <ul>
          <li>
            Le traitement des images se fait au plus près de l'appareil ; seuls
            les points du corps sont envoyés au serveur.
          </li>
          <li>Les mots de passe sont stockés sous forme d'empreinte.</li>
          <li>
            Chaque connexion est une session révocable, qui expire après une
            période d'inactivité.
          </li>
          <li>L'accès aux données d'origine est limité aux administrateurs.</li>
          <li>
            Les adresses email sont masquées dans l'administration ; leur
            affichage complet se fait compte par compte.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Vos droits">
        <p>
          Vous avez le droit d'accéder à vos données, de les rectifier, de les
          effacer, d'en limiter le traitement, de vous y opposer, de les
          récupérer dans un format lisible (portabilité), de retirer votre
          consentement à tout moment et de définir des directives sur leur sort
          après votre décès.
        </p>
        <p>
          Dans l'application, vous pouvez voir et déconnecter vos appareils
          (Paramètres, Appareils connectés), et dans Paramètres, Compte,
          télécharger toutes vos données dans un fichier JSON (accès et
          portabilité) ou supprimer votre compte. Pour toute autre demande,
          écrivez à uha40@uha.fr . Nous répondons dans un délai d'un mois.
        </p>
        <p>
          Si vous estimez que vos droits ne sont pas respectés, vous pouvez
          adresser une réclamation à la{' '}
          <a
            href="https://www.cnil.fr/fr/plaintes"
            target="_blank"
            rel="noreferrer"
          >
            CNIL
          </a>{' '}
          (3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07).
        </p>
      </LegalSection>

      <LegalSection title="Modifications">
        <p>
          Cette politique peut évoluer avec le projet, par exemple à l'ajout
          d'un nouveau capteur. La date de mise à jour figure en haut de la
          page. En cas de changement important, vous en serez informé dans
          l'application.
        </p>
      </LegalSection>
    </LegalDocument>
  );
}
