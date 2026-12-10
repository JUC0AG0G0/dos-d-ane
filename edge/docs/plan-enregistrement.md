# Session d'enregistrement et forêt aléatoire : le plan

> **Principe validé par l'équipe le 08/12/2026**, avec une conservation de 6 mois. Il revient sur la décision « les points du corps ne quittent plus le poste » ([audit](Audit_technique_final_Fil_Rouge_Master_UHA_4_0_v3.md) §12, mis à jour), mais **seulement** pour un type de session à part, avec des volontaires d'accord. Restent à décider : §8.

Enregistrer des postures étiquetées depuis l'app, les faire vérifier par l'admin, puis entraîner la forêt aléatoire sur ces données. Le classifieur lui-même (modèle, entrées, évaluation, branchement dans `poc.py`) : [algo-posture.md](algo-posture.md) §9. La liaison Pi ↔ serveur sur laquelle tout s'appuie : [plan-liaison.md](plan-liaison.md) et [liaison-serveur.md](liaison-serveur.md).

Légende : ✅ fait · 🔜 à faire.

## 1. Pourquoi

- Le sujet demande que l'admin puisse **annoter les données** et que le travail puisse **alimenter de futurs modèles d'IA** ([audit](Audit_technique_final_Fil_Rouge_Master_UHA_4_0_v3.md) §2 et §16).
- Les données étiquetées d'aujourd'hui sont trop maigres pour conclure ([algo-posture.md](algo-posture.md) §9.3) : 4 personnes, cou penché chez une seule, avachi léger confondu avec « calé au dossier », pas de tête en avant calée au dossier. Il en faut au moins 10.
- L'enregistrement actuel (`outils/enregistrer.py`) se lance en SSH, avec un opérateur qui lit les consignes à voix haute : impossible sans nous, impossible sur plusieurs postes.

## 2. Deux types de session

| | Session normale (aujourd'hui) | Session d'enregistrement |
|---|---|---|
| Qui | tout utilisateur | volontaire qui a **coché son accord** |
| But | détecter les mauvaises postures | constituer des données étiquetées |
| Ce qui part au serveur | état en direct, alertes, résumés ; **aucun point du corps** | **les 17 points + l'étiquette** de chaque image, et l'étape en cours ; **pas d'analyse de posture** (ni état en direct, ni alertes, ni résumés) |
| Ce que voit la personne | sa posture, ses alertes, son score | seulement la consigne et le compte à rebours |
| Identité dans les données | le compte | un **pseudonyme** (P05…), recopié sur la session : il reste si le compte est supprimé |
| Conservation | celle du compte | **6 mois**, puis suppression |

Les deux ne se mélangent jamais : une session normale n'envoie toujours aucun point, et le serveur le vérifie aussi (§4).

## 3. Déroulé d'une session d'enregistrement

1. Dans l'app, le volontaire choisit « Enregistrement », lit à quoi servent les données, coche son accord et appuie sur Démarrer.
2. Le serveur crée une session de type **enregistrement** et envoie `session:start` au Pi, comme pour une session normale.
3. Le Pi déroule le programme d'`enregistrer.py`, sans fenêtre : 2 min de travail normal (calibration), puis chaque posture 30 s dans un ordre tiré au hasard, avec 15 s de retour à la normale entre deux. Environ 5 min en tout, 3 images par seconde.
4. À chaque image, le Pi :
   - calcule les 17 points (l'image n'existe qu'en mémoire, comme toujours) ;
   - envoie les points avec l'**étiquette de l'étape en cours** (`FORWARD_HEAD`, `GOOD`…) en **HTTPS POST**, par la file d'envoi déjà faite (SQLite, renvoi après coupure, sans doublon).
5. À chaque nouvelle étape, le Pi envoie l'**étape** (consigne, heure de fin, consigne suivante) par la WebSocket ; le serveur la relaie dans le flux `/live`, et l'app l'affiche en grand avec le compte à rebours. Une dizaine de messages en tout.
6. À la fin du programme, le Pi l'annonce et le serveur arrête la session ; l'enregistrement apparaît côté admin, « à vérifier ».

**Pourquoi les points passent en POST et pas par la WebSocket** (décidé le 09/12/2026) : ce qui part par la WebSocket est perdu pendant une coupure, et le serveur y ignore plus d'un message par 0,5 s et par appareil (à 3 images par seconde, deux tiers des points seraient jetés). La file d'envoi garde chaque message sur le disque du Pi jusqu'à sa réception, même après un redémarrage. C'est la règle de l'[audit](Audit_technique_final_Fil_Rouge_Master_UHA_4_0_v3.md) §7.2 : WebSocket pour les commandes et le direct, POST pour ce qui est stocké.

Contrat exact (champs, codes de réponse, messages) : [liaison-serveur.md](liaison-serveur.md) §9.

**C'est le Pi qui mène le déroulé** : l'étiquette d'une image doit être la consigne affichée à ce moment-là, donc une seule horloge décide du changement d'étape. L'app ne fait qu'afficher ce que le Pi annonce. Comme dans `enregistrer.py`, l'étape suivante est annoncée 5 s avant, et les 5 premières secondes de chaque étape sont étiquetées `TRANSITION` (la personne bouge encore).

```text
App : « Démarrer un enregistrement » (accord coché)
  → serveur : session ENREGISTREMENT, pseudonyme → session:start (kind: recording)
  → Pi : déroulé d'enregistrer.py, sans fenêtre, sans analyse de posture
       ├─ chaque image : 17 points + étiquette → HTTPS POST (file d'envoi) → serveur
       ├─ chaque étape : recording:step → WebSocket → flux /live → app (consigne, compte à rebours)
       └─ fin : recording:end → le serveur arrête la session
  → site admin : vérifier chaque étape (valider / retirer)
  → export CSV des étapes validées → entraînement de la forêt
```

## 4. Stockage et vie privée

| Où | Quoi | Combien de temps |
|---|---|---|
| Pi | file d'envoi SQLite | jusqu'à la réception par le serveur, puis effacé |
| Serveur | tables `captures` et `keypoints` (déjà là), avec en plus l'étiquette, le côté vu et le statut de l'étape | 6 mois ; étape retirée : supprimée tout de suite |
| Nulle part | l'image | jamais |

- Une capture = une ligne `captures` (heure, étiquette, côté) + 17 lignes `keypoints` (partie du corps, x, y, confiance). Un enregistrement ≈ 950 captures.
- **Les angles ne sont pas stockés** : on les recalcule à l'entraînement avec le même code que le Pi (`posture/angles.py`). Une seule façon de les calculer, et un nouvel angle peut être essayé sur les anciennes données sans réenregistrer personne.
- Le Pi ne peut envoyer des points **que** dans une session d'enregistrement : ailleurs, le serveur répond `403`. La règle « aucun point en session normale » est ainsi vérifiée des deux côtés.
- L'export pour l'entraînement est pseudonymisé, téléchargé par l'admin seulement, jamais commité, supprimé après usage.
- **Suppression du compte** (RGPD, en place depuis le 09/12/2026) : les sessions sont gardées, détachées du compte et de ses appareils (`userId`, `deviceId` à `null`). Le pseudonyme est donc **recopié sur la session d'enregistrement** : sans lui, on ne saurait plus quelles données viennent de la même personne, ce que demande l'évaluation « une personne mise de côté » du classifieur. Les routes admin (R5) doivent accepter ces sessions détachées : `attached()` (`server/src/analysis/attached.ts`) lève une erreur dessus.
- **Durée** : 6 mois, mais jamais au-delà de la date limite de la politique de confidentialité (1er août 2027 aujourd'hui).
- **Accord** : en plus du consentement à la politique, obligatoire pour tous depuis le 09/12/2026. Il porte sur un usage précis (points du corps envoyés pour entraîner l'IA), donc il se coche à chaque enregistrement. La politique de confidentialité devra décrire l'enregistrement ; attention, changer `CONSENT_VERSION` (`server/src/consent/consent.ts`) redemande l'accord à tous et **bloque aussi leurs Pi** (`403 CONSENT_REQUIRED`, que le Pi ne gère pas encore).

## 5. Annotation : l'étiquette vient de la consigne, l'admin vérifie

L'étiquette de chaque image est **mise automatiquement** : c'est la consigne en cours. L'admin ne réannote pas les images une par une : il vérifie, **étape par étape**, que la consigne a été suivie.

Pourquoi pas une annotation à la main de chaque image, sur le squelette : des milliers d'images, au jugé ; et un squelette montre exactement ce que voit le modèle, donc l'annotateur referait les règles dans sa tête, et la forêt apprendrait ses règles au lieu de la réalité.

### Ce que voit l'admin

Pour chaque étape : quelques squelettes dessinés à partir des points (début, milieu, fin ; traits entre les points, sur fond blanc, **aucune image**), la courbe des angles tête et tronc sur l'étape, comparée à la bonne posture de la même personne, et la consigne attendue.

```text
P05 · « Tête en avant » (30 s, 90 images)

  début            milieu            fin               consigne suivie ?
    o                 o                 o              ✅ Valider
     \                 \                 \             ❌ Retirer
      |                 |                 |
     / \               / \               / \

  Tête   ▁▂▂▃▃▃▃▃▃▃▃▃▃▃  48° → 37°   (bonne posture de P05 : 58°)
  Tronc  ▃▃▃▃▃▃▃▃▃▃▃▃▃▃   3° →  4°
```

| Ce qu'il voit | Décision |
|---|---|
| la tête part devant l'épaule, la courbe de la tête descend | ✅ valider |
| squelette presque identique à la bonne posture, courbes plates | ❌ consigne pas suivie : retirer |
| squelette qui saute ou à moitié vide | ❌ mal vu : retirer |
| changement de posture au milieu de l'étape | ❌ retirer |

Un enregistrement compte 8 étapes à vérifier (la calibration ne sert jamais à entraîner), avec un bouton « tout valider » : environ une minute par personne. Le site signale les enregistrements en attente (« 4 enregistrements à vérifier »).

Limite : l'admin voit des points, pas la personne. Il attrape les grosses erreurs (consigne pas suivie, personne mal vue), pas les nuances : c'est pour ça qu'il valide ou retire une étape, sans jamais changer son étiquette.

### Statut d'une étape

| Statut | Sert à l'entraînement | Points |
|---|---|---|
| **À vérifier** (personne n'a regardé) | non | gardés ; supprimés automatiquement à la fin de la durée de conservation |
| **Validée** | **oui** | gardés jusqu'à la fin de la durée de conservation |
| **Retirée** | non | **supprimés tout de suite** ; seul le compte reste, pour le rapport (« 3 étapes retirées sur 42 ») |

Le volontaire n'attend pas l'admin : son enregistrement est fini dès qu'il appuie sur Terminer. Un oubli de l'admin ne casse rien, il donne seulement moins de données au prochain entraînement.

## 6. Entraîner la forêt

**Ce qui entre dans l'entraînement** : les étapes validées, moins les images `TRANSITION`, moins la `CALIBRATION`.

| Temps | Où | Données | Quand |
|---|---|---|---|
| 1 ✅ | **sur le Pi** | les CSV d'`enregistrer.py` déjà dans `edge/resultats/` (P01–P04) | fait le 08/12/2026 : 4 personnes ne suffisent pas, règles gardées ([entrainement-foret.md](entrainement-foret.md)) |
| 2 | **sur un PC** | l'export du site + les CSV du terminal, copiés du Pi par `scp` dans `edge/resultats/` (jamais commité) | une fois les sessions d'enregistrement en place (R6) |

- Le **même script** (`outils/classifieur.py`) lit les deux sources : l'export a les mêmes colonnes que les CSV du terminal.
- Les CSV du terminal n'ont pas de statut : l'opérateur a vu chaque volontaire faire les postures, on les compte comme vérifiés. Une étape connue comme ratée (P03, « tête en avant » calé au dossier) peut être écartée dans le script.
- Pourquoi un PC au temps 2 : l'export y arrive de toute façon, les graphiques du rapport s'y font mieux, et avec plusieurs Pi on entraîne une fois pour tous.
- Seul le modèle (`models/classifieur.joblib`, quelques Ko, jamais commité) va sur le Pi, qui ne fait que **prédire**.

## 7. Étapes

Temps 1 fait le 08/12/2026 : la forêt entraînée sur les 4 volontaires du terminal ne bat pas les règles ([entrainement-foret.md](entrainement-foret.md)). Plus d'enregistrement au terminal (décision du 08/12/2026) : les nouveaux volontaires passent par la session d'enregistrement ci-dessous, pour viser au moins 10 personnes, puis on réentraîne (R6).

| Étape | Où | Contenu | Fini quand |
|---|---|---|---|
| R0 ✅ | doc | ce plan validé par l'équipe (§8) ; contrat exact écrit le 09/12/2026 : [liaison-serveur.md](liaison-serveur.md) §9 | l'équipe est d'accord, contrat écrit |
| R1 ✅ | serveur | type de session (`kind`), accord et pseudonyme (recopié sur la session), étiquette, côté, étape et `clientId` sur `captures`, table des étapes avec leur statut ; points d'un Pi refusés (`403`) hors enregistrement, acceptés après la fin de l'enregistrement ; pause refusée | un Pi envoie des points dans un enregistrement, et se fait refuser dans une session normale |
| R2 ✅ | Pi | mode enregistrement dans `poc.py --service` : déroulé d'`enregistrer.py` sans fenêtre ni analyse de posture (programme sorti dans `posture/`), points envoyés par la file d'envoi ; testé le 09/12/2026 sur le vrai Pi et la prod : 9/9 étapes, 1 569 images reçues ([poc-raspberry.md](poc-raspberry.md) §7) ; reste à tester une coupure | un enregistrement lancé depuis le site arrive complet au serveur, même avec une coupure |
| R3 ✅ | Pi → app | `recording:step` et `recording:end` par la WebSocket ; le serveur relaie l'étape dans le flux `/live` (`step`) et arrête la session à la fin (fait le 09/12/2026, avec R1, R2 et R4) | la consigne change à la seconde près dans le flux |
| R4 ✅ | app | écran « Enregistrement », sur le site (Sessions → Enregistrement) et dans l'app mobile (Accueil → Enregistrement guidé) : à quoi servent les données, choix du Pi, accord, consigne en grand, compte à rebours, et une **mascotte d'exemple animée** qui montre la posture demandée (jamais les points de la personne). Testé le 09/12/2026 avec un faux Pi sur le serveur de dev ; reste un essai avec le vrai Pi en prod | un volontaire s'enregistre seul, sans opérateur ni SSH |
| R5 ✅ (09/12/2026) | serveur + site admin | liste des enregistrements (Administration, Enregistrements), squelettes début / milieu / fin et courbes tête, tronc, cou par étape face à la médiane de la calibration (angles recalculés dans le site avec une copie TypeScript de `posture/angles.py`, vérifiée identique sur 1000 images), valider / retirer, export CSV des étapes validées ; **suppression automatique** des enregistrements au bout de 6 mois (jamais après le 1er août 2027) ; **politique de confidentialité** complétée (enregistrement, pseudonyme, 6 mois, vérification par l'admin), sans changer `CONSENT_VERSION` tant que le Pi ne gère pas le `403` (§4) | un enregistrement est vérifié en une minute et exporté ; aucun enregistrement plus vieux que 6 mois |
| R6 🔜 | IA | forêt entraînée sur l'export + les CSV du terminal, comparée aux règles | résultats dans la fiche de [poc-raspberry.md](poc-raspberry.md) §7 et dans le rapport |

## 8. Décisions de l'équipe

- ✅ **Le principe** (08/12/2026) : des points du corps sur le serveur, mais seulement en session d'enregistrement, avec accord ; l'audit §12 est mis à jour.
- ✅ **La durée de conservation** (08/12/2026) : 6 mois, puis suppression.
- ✅ **Le pseudonyme** (08/12/2026) : créé par le serveur au premier enregistrement d'un compte, jamais tapé.
- ✅ **Le transport** (09/12/2026) : points en HTTPS POST par la file d'envoi, étape par la WebSocket puis le flux `/live` ; pas d'analyse de posture pendant un enregistrement (§3).
- ✅ **L'écran de l'app** (R4) : fait par Artem, comme le reste de la chaîne (serveur, Pi, site).
- 🔜 Au passage : les sessions du **téléphone** envoient déjà des points au serveur (captures) ; à mettre en cohérence avec l'audit en même temps.
