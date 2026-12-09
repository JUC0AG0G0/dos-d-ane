# Liaison Pi ↔ serveur : le contrat

Ce que le Raspberry Pi et le serveur doivent respecter pour se parler. **Pourquoi** ces choix (WebSocket ouverte par le Pi, POST pour ce qui est stocké, rien d'identifiant ne sort du Pi) : [audit §7.2](Audit_technique_final_Fil_Rouge_Master_UHA_4_0_v3.md#72-ce-qui-sort-du-pi--messages-et-transport). Ici, seulement le **comment** ; ce qui est fait et ce qui reste : [plan-liaison.md](plan-liaison.md). Version expliquée simplement : [liaison-expliquee.md](liaison-expliquee.md).

Légende : ✅ en place · 🔜 prévu (étape de la branche `feat/envoi-serveur`).

## 1. Qui passe par où

| Quoi | Sens | Transport | Stocké ? |
|---|---|---|---|
| Commandes `session:start` / `session:stop` ✅ | serveur → Pi | WebSocket | non |
| État en direct `state` ✅ | Pi → serveur | WebSocket | non : dernier état gardé en mémoire |
| État en direct, alertes, statut de la session ✅ | serveur → app, site | SSE `GET …/live` (§5) | non : relayés, rien de plus n'est stocké |
| `heartbeat` 🔜 | Pi → serveur | WebSocket | non |
| Événements (alertes), résumés ✅ | Pi → serveur | HTTPS POST (§4) | oui |
| Étape d'un enregistrement `recording:step`, fin `recording:end` ✅ | Pi → serveur → app | WebSocket puis SSE (§9) | non : dernière étape gardée en mémoire |
| Points du corps d'un enregistrement (serveur et Pi ✅) | Pi → serveur | HTTPS POST (§9) | oui, 6 mois |

**Ne sort jamais du Pi** : image, pixels, vidéo, nom ou email de la personne. Les **points du corps (keypoints)** non plus, **sauf en session d'enregistrement**, avec l'accord du volontaire (§9).

## 2. Connexion WebSocket ✅

C'est **le Pi** qui ouvre la connexion, et il la rouvre si elle tombe.

| | |
|---|---|
| Adresse | `ws://<serveur>:3000/api/devices/ws` en dev ; `wss://<domaine>/api/devices/ws` en prod (chiffré) |
| Authentification | header `Authorization: Bearer <accessToken>` |
| Jeton | `accessToken` de `POST /api/auth/device-login` (clé d'appareil, ci-dessous) |
| Taille max d'un message | 16 Ko (au-delà, le serveur coupe la connexion) |
| Ping du serveur | toutes les 30 s (ping WebSocket, le Pi répond tout seul) ; sans réponse au ping précédent, le serveur coupe la connexion : un Pi débranché passe hors ligne en 30 à 60 s (`online` dans `GET /api/devices`) |

Le jeton passe **toujours dans le header, jamais dans l'URL** (`?token=…`) : les URL sont écrites dans les journaux (nginx, proxys).

Le serveur vérifie le jeton **à l'ouverture**, puis envoie `ready`. **Le Pi attend `ready` avant d'envoyer quoi que ce soit** : avant, ses messages seraient refusés (`Connexion requise`).

### Clé d'appareil ✅

Le Pi n'a **aucun mot de passe** : il a un `deviceId` et une **clé** (`dk_` + 256 bits aléatoires), qu'il échange contre un JWT.

| Route | Qui | Rôle |
|---|---|---|
| `POST /api/devices` | l'utilisateur connecté | « ajouter un Raspberry Pi » : crée l'appareil **avec la capture activée** (il n'a pas d'écran pour l'activer lui-même), renvoie `deviceId` et `key` **une seule fois** |
| `POST /api/devices/:id/key` | le propriétaire | nouvelle clé (perdue, ou Pi existant) ; l'ancienne ne marche plus |
| `DELETE /api/devices/:id/key` | le propriétaire | révoque la clé (Pi perdu, volé, donné) |
| `POST /api/auth/device-login` | public | `{ deviceId, key }` → même réponse qu'un login (`accessToken`) |

- Le serveur ne garde que l'**empreinte SHA-256** de la clé (`devices.keyHash`), comparée en temps constant. Clé fausse ou appareil inconnu : même réponse, `401 Appareil ou clé invalide`.
- Le JWT obtenu expire comme un autre (60 min sans requête) : sur `401` ou `4401`, le Pi refait `device-login` tout seul, sans intervention.
- **Droits limités** : la session ouverte par `device-login` est une **session d'appareil** (`authSessions.kind = device`). Elle n'a accès qu'à ce dont le Pi a besoin — la WebSocket, `POST …/events`, `POST …/summaries` (routes marquées `@DeviceAllowed()`) ; partout ailleurs (compte, sessions, appareils, administration, lecture des résultats) : `403 Réservé aux comptes, pas aux appareils`. Une clé volée ne donne donc pas accès au compte.
- **Révoquer ou remplacer la clé ferme les sessions du Pi et coupe sa WebSocket tout de suite** (`4401 Clé révoquée`) ; son nouveau login est refusé, il s'arrête avec un message qui dit quoi faire.

**Pourquoi la clé contre un JWT**, et pas la clé dans chaque requête (`Authorization: Device <clé>`, prévu au départ) : les deux suppriment le mot de passe et l'expiration gênante et permettent de révoquer un Pi, mais tout le serveur (guard, révocation, routes qui retrouvent l'appareil par la session) repose sur le JWT et sa session de connexion. Échanger la clé contre un JWT ne change que le login ; la clé circule rarement (un login de temps en temps) et le JWT qui circule est de courte durée et révocable. C'est le schéma classique « secret de longue durée → jeton de courte durée » (client credentials d'OAuth).

### Appairage par code ✅

Pour que le Pi obtienne sa clé **sans SSH ni mot de passe** : l'utilisateur tape dans le site le code imprimé sur l'étiquette du Pi. Pourquoi une étiquette et ce qui a été écarté : [plan-liaison.md](plan-liaison.md), « Appairage par code ».

Deux secrets, créés une fois par `outils/preparer.py` et gardés dans `edge/.env` (`600`) :

| | Format | Connu de | Sert à |
|---|---|---|---|
| **code d'étiquette** `DOSDANE_CODE` | 9 caractères de l'alphabet Crockford base32 (chiffres et lettres sans I, L, O, U : pas de confusion 1/I/L, 0/O), affiché `K7F-29Q-M4T` ; saisie insensible à la casse, tirets et espaces ignorés ; ~45 bits | le Pi, et quiconque voit l'étiquette | dire au serveur « ce Pi est à moi » |
| **secret de relève** `DOSDANE_SECRET_APPAIRAGE` | `ps_` + 256 bits aléatoires, jamais affiché | le Pi seul | récupérer la clé une fois le code validé |

Le serveur ne garde que leurs **empreintes SHA-256** (table `devicePairings` : empreinte du code, empreinte du secret, dernière demande du Pi, appareil créé). La clé n'est créée qu'au moment où le Pi la relève : elle n'est jamais gardée en clair, même un instant en base.

| Route | Qui | Corps | Réponses |
|---|---|---|---|
| `POST /api/devices/pairing/poll` | **le Pi sans clé** (public), toutes les 5 s | `{ code, secret }` | `200 { "status": "waiting" }` : pas encore validé (la 1ʳᵉ demande crée l'attente et lie ce secret au code) ; `200 { "status": "paired", "deviceId", "key" }` : validé, **une seule fois**, l'attente est ensuite supprimée ; `400` : code ou secret mal formé ; `409` : ce code est lié à un autre secret ; `429` : trop de demandes |
| `POST /api/devices/pairing/claim` | **l'utilisateur connecté** (pas un Pi : `403`) | `{ code, name }` (`name` facultatif, « Raspberry Pi » par défaut) | `201 { id, name, type, model }` : l'appareil, créé dans son compte (Raspberry Pi, capture activée, sans clé jusqu'à ce que le Pi la relève), ou **repris** si ce code a déjà été ajouté à ce compte (même `id`, nom gardé) ; `400 Code invalide : 9 caractères` (le format n'est pas un secret) ; `404 Code inconnu, déjà utilisé ou Raspberry Pi éteint` (même réponse dans tous ces cas : ne dit pas si un code existe) ; `429` : trop d'essais ratés |

- **Un Pi = un appareil par compte** : l'appareil garde l'empreinte de son code (`devices.pairingCodeHash`). Le même code tapé de nouveau dans le même compte (Pi révoqué puis ajouté de nouveau) reprend cet appareil : même `deviceId`, même nom (renommer : `PATCH /devices/:id`), même historique de sessions. Si sa clé était encore valide (Pi qui l'a perdue), elle est révoquée d'abord, comme par `DELETE /devices/:id/key`. Dans un autre compte, le même code crée un autre appareil : l'historique du premier compte reste chez lui. Les appareils ajoutés avant le 22/10/2026, ou par `POST /devices`, n'ont pas d'empreinte : leur prochain ajout par code crée encore un appareil, puis c'est toujours le même.
- **Le Pi doit être allumé** : un code n'est accepté que si le Pi l'a envoyé il y a moins de 2 min. Une attente sans nouvelle du Pi depuis 10 min est supprimée ; une attente validée mais pas encore relevée est gardée (le Pi la relèvera en revenant).
- **Limites d'essais** (`@nestjs/throttler`, compteurs en mémoire : une seule instance, remis à zéro au redémarrage) : `claim` 5 essais par 15 min et par compte, 20 par 15 min et par adresse IP (plusieurs comptes d'une même adresse) ; `poll` 60 demandes par minute et par adresse IP (un Pi en fait 12 ; plusieurs Pi d'un même réseau partagent une adresse). Au-delà : `429 Trop d’essais : réessayez dans quelques minutes`. L'adresse IP est la vraie, transmise par les deux nginx (`X-Forwarded-For`, `trust proxy`).
- **Ce que permet de voler l'étiquette** : au pire, ajouter le Pi à un autre compte avant son propriétaire (qui le voit : « déjà utilisé »), jamais récupérer la clé (il faut le secret de relève). Le premier secret envoyé pour un code est gardé : si quelqu'un a envoyé le code avant le vrai Pi, celui-ci reçoit `409` et l'écrit dans son journal → préparer le Pi de nouveau (nouveau code).
- **Côté Pi** (`poc.py --service`) : sans `DOSDANE_CLE` mais avec un code, il attend (journal : `en attente d'appairage, code K7F-29Q-M4T`) ; à `200`, il écrit `DOSDANE_APPAREIL` et `DOSDANE_CLE` dans `edge/.env` et se connecte normalement ; clé révoquée (`4401 Clé révoquée`, ou login refusé) → il efface sa clé et repasse en attente avec le même code. Réseau coupé : nouvel essai avec attente croissante, comme la liaison.
- `outils/appairer.py` (email et mot de passe) reste pour le dev.

### Codes de fermeture

| Code | Raison envoyée | Cause | Ce que fait le Pi |
|---|---|---|---|
| `4401` | Connexion requise | jeton absent, invalide, expiré ou session révoquée | refaire un login, puis se reconnecter |
| `4403` | Réservé aux Raspberry Pi | la session a été ouverte depuis un autre type d'appareil | ne pas réessayer : erreur de configuration |
| `4409` | Remplacée par une autre connexion | le même appareil (même `deviceId`) s'est connecté ailleurs | réessayer plus tard ; si ça se répète, deux Pi utilisent le même `DOSDANE_APPAREIL` |
| `1011` | Erreur du serveur | base injoignable… | réessayer plus tard (attente croissante) |
| autre (`1006`…) | — | réseau coupé, serveur redémarré | réessayer plus tard (attente croissante) |

Attente croissante ✅ : 1 s, doublée à chaque échec jusqu'à 60 s (± 20 % pour que plusieurs Pi ne reviennent pas tous ensemble), remise à 1 s après une connexion réussie. Clé refusée (fausse, révoquée ou remplacée) ou `4403` : le Pi s'arrête et dit pourquoi, réessayer ne servirait à rien. Pendant une coupure, l'état en direct est perdu (le suivant le remplace) ; l'analyse, elle, continue.

## 3. Format des messages WebSocket

Toujours du JSON : `{ "event": "<nom>", "data": <contenu> }`. Un message qui n'est pas du JSON valide, ou dont l'`event` est inconnu, est ignoré.

Erreur renvoyée par le serveur : `{ "event": "exception", "data": { "status": "error", "message": "…" } }`.

| `event` | Sens | `data` | État |
|---|---|---|---|
| `ready` | serveur → Pi | `{ "deviceId": "<uuid>", "sessionId": "<uuid>" \| null, "kind": "normal" \| "recording" \| null }` | ✅ connexion acceptée ; toujours le premier message ; `kind` : type de la session (§9) |
| `ping` → `pong` | Pi → serveur → Pi | n'importe quoi, renvoyé tel quel | ✅ test de la liaison |
| `session:start` | serveur → Pi | `{ "sessionId": "<uuid>", "kind": "normal" \| "recording" }` (seuils plus tard) | ✅ ; `kind` : §9 |
| `session:stop` | serveur → Pi | `{ "sessionId": "<uuid>" }` | ✅ |
| `state` | Pi → serveur | voir ci-dessous | ✅ |
| `heartbeat` | Pi → serveur | température, version, état de la caméra | 🔜 |
| `recording:step`, `recording:end` | Pi → serveur | étape en cours, fin du programme (seulement en enregistrement : §9) | serveur et Pi ✅ |

### Sessions : la base fait foi

`sessionId` de `ready` = la session d'analyse **en cours** (lancée, ni en pause ni terminée) à laquelle l'appareil participe (`null` sinon). Le Pi s'y aligne à chaque connexion : un Pi éteint ou déconnecté pendant un start ou un stop se remet à jour tout seul, sans file d'attente côté serveur. Ensuite, le serveur envoie :

| Action (REST, app ou site) | Message aux Pi de la session |
|---|---|
| `POST /analysis-sessions/:id/start` | `session:start` |
| `POST /analysis-sessions/:id/stop` | `session:stop` |
| `POST /analysis-sessions/:id/pause` | `session:stop` : le Pi termine son analyse et **éteint la webcam** |
| `POST /analysis-sessions/:id/resume` | `session:start` : le Pi relance une analyse (nouveaux ids, nouveaux CSV) |
| `POST /analysis-sessions/:id/devices` sur une session en cours | `session:start` au Pi ajouté |
| `DELETE /analysis-sessions/:id/devices/:deviceId` sur une session en cours | `session:stop` au Pi retiré |
| `DELETE /analysis-sessions/:id` sur une session en cours | `session:stop` |

Le Pi compare toujours avec ce qu'il fait déjà (`commande()` dans `posture/serveur.py`) : un message répété ne change rien, un `session:stop` d'une autre session est ignoré. **Une coupure de la liaison n'arrête pas la session** : le Pi continue d'analyser, et `ready` lui dit à la reconnexion si elle a été arrêtée entre-temps.

### `state` : l'état en direct

Envoyé à chaque image analysée (toutes les 2 à 30 s selon la cadence), seulement pendant une session. **Jamais stocké** : le serveur garde le dernier état de chaque session en mémoire, l'oublie à la pause et au `stop`, et le relaie à l'app et au site (§5).

```json
{ "event": "state", "data": { "sessionId": "<uuid>", "at": "2026-10-19T09:24:30Z", "color": "red",
  "posture": "TRUNK_FORWARD", "headAngle": 63.0, "trunkAngle": 28.0, "score": 17 } }
```

| Champ | Valeurs |
|---|---|
| `sessionId` | la session en cours de cet appareil (sinon refusé : `Session pas en cours pour cet appareil`) |
| `at` | heure de l'image sur le Pi, ISO 8601 en UTC (horloge du Pi synchronisée par NTP ; le serveur note aussi sa propre heure de réception) |
| `color` | couleur de l'alerte en cours : `green`, `orange` (en doute), `red` (alerte) ; `ignored` (image mal vue), `absent` (personne) |
| `posture` | posture de l'image : `GOOD`, `FORWARD_HEAD` (tête en avant ou baissée, regroupées), `TRUNK_FORWARD`, `TRUNK_BACKWARD` ; `null` si l'image n'est pas jugée |
| `headAngle`, `trunkAngle` | degrés, à 0,1 près ; `null` si l'image n'est pas jugée (sens des angles : [algo-posture.md](algo-posture.md)) |
| `score` | % du temps en bonne posture sur la période de résumé en cours (0–100), `null` tant que rien n'est suivi |

Validé côté serveur (`LiveStateDto`) : un champ manquant, une valeur inconnue ou **un champ en plus** (points du corps…) font refuser le message (`{"event":"exception","data":{"message":"Message invalide","details":[…]}}`), sans rien journaliser côté serveur. Plus d'un état par 0,5 s et par appareil : les suivants sont ignorés.

## 4. Événements et résumés (HTTPS POST) ✅

Ce qui est **stocké** passe par le REST classique (Swagger : `analysis-sessions`), avec le même jeton que la WebSocket : `Authorization: Bearer <accessToken>`. Tables : `postureEvents`, `postureSummaries` ([`databaseSchema.dbml`](../../databaseSchema.dbml)).

| Route | Corps | Rôle |
|---|---|---|
| `POST /api/analysis-sessions/:id/events` | `clientId`, `type`, `phase` (`start` ou `end`), `startedAt`, `endedAt` (pour `end`), `headAngleAvg`, `trunkAngleAvg`, `causes` | `start` crée l'alerte, `end` la complète |
| `POST /api/analysis-sessions/:id/summaries` | `clientId`, `periodStart`, `periodEnd`, `score`, `secondsGreen`, `secondsOrange`, `secondsRed`, `secondsIgnored`, `secondsAbsent` | résumé d'une période (5 min) |
| `GET /api/analysis-sessions/:id/events` et `/summaries` | — | lecture (app, site), dans l'ordre |

```json
{ "clientId": "evt_20261019112342_0001", "type": "TRUNK_FORWARD", "phase": "end", "startedAt": "2026-10-19T09:24:28Z",
  "endedAt": "2026-10-19T09:27:40Z", "headAngleAvg": 61.5, "trunkAngleAvg": 24.2,
  "causes": { "TRUNK_FORWARD": 83, "NECK_FLEXION": 17 } }
```

- **Une alerte = une ligne**, avec le **même `clientId` au début et à la fin**. `type` : `FORWARD_HEAD` (tête en avant ou baissée), `TRUNK_FORWARD`, `TRUNK_BACKWARD`, `IMMOBILE` (assis trop longtemps, sans angles). `causes` : part de chaque cause en % (`FORWARD_HEAD`, `NECK_FLEXION`, `TRUNK_FORWARD`, `TRUNK_BACKWARD`). Une fin dont le début s'est perdu crée l'alerte. `endedAt` reste `null` si le Pi s'arrête avant la fin. `endedAt` est l'heure du redressement, donc ~40 s avant l'envoi de la fin ([algo-posture.md](algo-posture.md) §5, « Et le temps »).
- **Idempotent** : `clientId` est unique par appareil et par session. Le même message renvoyé (après une coupure, une réponse perdue) répond 201 avec la ligne déjà enregistrée, sans doublon. Le Pi peut donc renvoyer tant qu'il n'a pas eu de réponse 2xx. Le Pi le forme ainsi : `evt_<début de l'analyse, AAAAMMJJHHMMSS>_0001` (`res_…` pour les résumés) ; l'heure de début évite qu'une analyse relancée pendant la même session (service redémarré) réutilise `evt_…_0001`, qui serait pris pour un renvoi et ignoré.
- **Accepté aussi sur une session terminée**, si l'appareil y a participé : un Pi coupé du réseau au moment du `stop` envoie ses derniers résultats après coup.
- **Côté Pi** (`Envoi` dans `posture/serveur.py`, utilisé par `poc.py --service`) : les messages partent dans l'ordre, dans un thread à part (l'analyse n'attend jamais) ; un échec est renvoyé (attente 1 s → 60 s), un `401` refait le login (jeton partagé avec la WebSocket : un 2ᵉ login révoquerait le 1ᵉʳ), un refus `4xx` est écrit dans le journal sans être renvoyé. À l'arrêt, il réessaie encore 15 s au plus. **File sur disque** (SQLite, `~/.local/state/dos-dane/envoi.sqlite`, dossier réservé à l'utilisateur) : chaque message est écrit avant d'être envoyé et n'est effacé qu'après un 2xx ; ce qui reste à l'arrêt (serveur injoignable, Pi éteint) part au démarrage suivant, en premier. Les refus `4xx` sont rangés dans la table `rejetes` du même fichier, avec le code et la raison (`sqlite3 ~/.local/state/dos-dane/envoi.sqlite "SELECT * FROM rejetes"`). Messages et refus de plus de **7 jours** sont purgés (au démarrage puis toutes les heures, écrit dans le journal), comme le prévoit l'audit §12. Les CSV de `resultats/` gardent tout, en français.
- Réponses : `201` enregistré (ou déjà reçu) ; `400` corps invalide, champ en plus, dates incohérentes (ne pas renvoyer) ; `401` jeton (refaire un login) ; `404` session inconnue ; `409` session pas encore lancée ou appareil absent de la session (ne pas renvoyer) ; `5xx` ou réseau : renvoyer plus tard.

## 5. Flux en direct pour l'app et le site (SSE) ✅

Pour suivre une session pendant qu'elle tourne (couleur, posture, angles, alertes), l'app et le site écoutent un flux **Server-Sent Events** : une réponse HTTP qui ne se termine pas, où le serveur écrit chaque nouveau message dès qu'il arrive. Ils n'envoient rien par là : démarrer, mettre en pause, arrêter restent les routes REST habituelles.

| | |
|---|---|
| Adresse | `GET /api/analysis-sessions/:id/live` |
| Qui | le propriétaire de la session (une autre : `404` ; jeton d'un Pi : `403` ; sans jeton : `401`) |
| Authentification | header `Authorization: Bearer <accessToken>`, comme les autres routes, **jamais dans l'URL** |
| Réponse | `text/event-stream`, avec `X-Accel-Buffering: no` (nginx transmet chaque message sans attendre) |

⚠️ **`EventSource` (l'objet SSE intégré au navigateur) ne sait pas envoyer d'en-tête `Authorization`** : il prendrait un `401`. Lire le flux avec `fetch` (corps lu au fil de l'eau). Exemples complets, sans librairie :
  - site : `events()` dans [`client/src/services/http.ts`](../../client/src/services/http.ts) (découpage des messages) et [`useLiveSession.ts`](../../client/src/features/sessions/hooks/useLiveSession.ts) (reconnexion, fin de session) ;
  - app Expo : le `fetch` de React Native ne lit pas une réponse au fil de l'eau, celui d'Expo (`expo/fetch`) oui : `events()` dans [`mobile/src/services/http.ts`](../../mobile/src/services/http.ts), découpage dans [`sse.ts`](../../mobile/src/services/sse.ts), reconnexion et relecture des alertes dans [`useDirect.ts`](../../mobile/src/features/sessions/hooks/useDirect.ts).

Chaque message a un nom (`event:`) et un contenu JSON (`data:`) :

```text
event: status
data: {"status":"running"}

event: state
data: {"sessionId":"…","deviceId":"…","at":"2026-10-20T08:27:54+00:00","receivedAt":"2026-10-20T08:27:54.385Z",
       "color":"orange","posture":"FORWARD_HEAD","headAngle":49,"trunkAngle":-8,"score":80}

event: alert
data: {"id":"…","clientId":"evt_…_0001","deviceId":"…","type":"FORWARD_HEAD","startedAt":"2026-10-20T08:27:56.000Z",
       "endedAt":null,"durationSeconds":null,"headAngleAvg":null,"trunkAngleAvg":null,"causes":null}
```

| `event` | Quand | `data` |
|---|---|---|
| `status` | **à l'ouverture**, puis à chaque lancement, pause, reprise, arrêt, suppression | `{ "status": "setup" \| "running" \| "paused" \| "ended" \| "deleted" }` |
| `state` | à l'ouverture (dernier état connu, s'il y en a un), puis à chaque `state` du Pi (§3) | les champs de `state`, plus `deviceId` et `receivedAt` (heure de réception par le serveur : à préférer à `at` pour juger la fraîcheur) |
| `alert` | début ou fin d'une alerte du Pi (§4), **une seule fois** même si le Pi la renvoie | l'alerte comme `GET …/events` : `endedAt: null` = elle commence, rempli = elle est finie (avec `durationSeconds`) |
| `step` | enregistrement seulement (§9) : à l'ouverture (étape en cours, s'il y en a une), puis à chaque `recording:step` du Pi | les champs de `recording:step`, plus `deviceId` |
| `ping` | toutes les 30 s | vide : garde la connexion ouverte (nginx coupe une réponse muette au bout de 60 s) ; à ignorer |

- **Fin du flux** : après `status` `ended` ou `deleted`, le serveur ferme la connexion. Sur une session déjà terminée, il envoie `status: ended` et ferme tout de suite.
- **Pause** : le dernier état est oublié (le Pi a éteint sa webcam) ; les `state` reprennent après `status: running`.
- **Coupure** (réseau du téléphone, serveur redémarré) : le flux se ferme sans `status` final. Rouvrir la connexion (attente croissante, comme le Pi) : la réouverture redonne le statut et le dernier état. Les alertes passées pendant la coupure ne sont pas rejouées : les relire avec `GET …/events`.
- Rien de ce flux n'est stocké en plus : les états ne sont jamais écrits en base, les alertes y sont déjà (§4).

## 6. Limites connues

- **Jeton vérifié à l'ouverture de la WebSocket** : une révocation de la clé coupe le Pi tout de suite. Sa session de connexion n'expire pas tant que la WebSocket répond au ping (chaque `pong` la prolonge) ; le site ne propose pas de la fermer (sur la ligne d'un Pi : « Révoquer la clé »), et « Déconnecter les autres appareils » ne la touche pas. Fermée par l'API (`DELETE /auth/sessions/:id`), elle laisse la WebSocket ouverte jusqu'à la prochaine reconnexion. **Même chose pour le flux SSE** (§5) : une déconnexion du compte ne ferme pas un flux déjà ouvert (il ne montre que la session de son propriétaire, et se ferme à la fin de la session).
- **Aucune limite de tentatives** sur les routes de login (mot de passe comme clé). Sans conséquence pour la clé (256 bits), à ajouter pour le mot de passe (tout le projet).
- **Une seule instance du serveur** : la liste des Pi connectés (`DeviceConnections`), le dernier état et les flux en direct (`LiveStates`) sont gardés en mémoire. Avec plusieurs instances, il faudrait les partager (Redis…).
- **Seuils** : `session:start` ne les envoie pas encore (pas stockés côté serveur) ; le Pi garde ses seuils fixes (`SEUILS`).
- **Prod** : la WebSocket traverse deux nginx, qui doivent tous deux relayer `Upgrade` et `Connection` : `client/nginx.conf` (bloc `/api/devices/ws`) et Nginx Proxy Manager sur le VPS (« Websockets Support », [deployReadME.md](../../deployReadME.md) §5). Le flux `/live` (§5) a aussi son bloc dans `client/nginx.conf` : ce nginx consomme le `X-Accel-Buffering: no` du serveur et doit le renvoyer, sinon Nginx Proxy Manager garde les messages en tampon (paquets d'une vingtaine de messages toutes les ~40 s).

## 7. Côté Pi : configuration

Variables d'environnement, dans `edge/.env` (ignoré par Git ; modèle commenté : [`edge/.env.example`](../.env.example)) :

| Variable | Exemple |
|---|---|
| `DOSDANE_SERVEUR` | `http://localhost:3000` en dev, `https://…` en prod (WebSocket en `ws://` ou `wss://` d'après lui) |
| `DOSDANE_CODE`, `DOSDANE_SECRET_APPAIRAGE` | code de l'étiquette et secret de relève, écrits par `outils/preparer.py` (appairage par code, §2) |
| `DOSDANE_APPAREIL`, `DOSDANE_CLE` | `deviceId` et `key` : écrits par le Pi lui-même quand un compte valide son code (ou par `outils/appairer.py`, ou à la main en dev) ; vides, le Pi attend d'être appairé ; la clé n'est jamais affichée par le Pi |

**En vrai : préparer le Pi** (une fois, par l'équipe, sur le Pi) — code et secret écrits dans `edge/.env` (`600`, copie de l'ancien dans `.env.avant-preparation`), étiquette affichée ; une clé déjà présente n'est retirée qu'après confirmation. Ensuite, l'utilisateur tape le code dans le site (Paramètres › Appareils connectés › Ajouter un Raspberry Pi) et le service (C1) reçoit sa clé tout seul :

```bash
cd edge && source .venv/bin/activate
python -m outils.preparer --serveur https://<domaine>     # relancé : garde le même code (--nouveau-code sinon)
sudo systemctl restart dos-dane                           # journal : « en attente d'appairage : code … »
```

**En dev : appairer avec un compte** — le Pi s'ajoute lui-même au compte et écrit `DOSDANE_APPAREIL` et `DOSDANE_CLE` ; le mot de passe est tapé sans écho, sert à un seul login fermé aussitôt, et n'est jamais enregistré :

```bash
python -m outils.appairer --serveur http://<PC>:3000 --nom "Pi du bureau"
```

Sinon, à la main : `POST /api/devices` (depuis un PC), puis recopier `deviceId` et `key` dans `edge/.env` :

```bash
cd edge
cp .env.example .env && chmod 600 .env    # puis le remplir
set -a; source .env; set +a               # charge les variables dans le terminal
python -m outils.connexion                # login, connexion, ping
python -m outils.connexion --rester       # garde la liaison, la rouvre si elle tombe (Ctrl+C)
python poc.py --service                   # la vraie session, lancée et arrêtée par le serveur
```

`poc.py --service` n'ouvre la webcam que pendant une session : sur `session:start`, une analyse commence (fichiers de `resultats/` au nom de la session du serveur) ; sur `session:stop`, elle se termine comme un Ctrl+C (alertes fermées, dernier résumé, bilan) et le Pi attend la suivante. Ctrl+C ou SIGTERM (systemd) arrêtent le service proprement.

## 8. Tester à la main

```bash
# refusé (4401)
npx wscat -c ws://localhost:3000/api/devices/ws
# accepté avec le jeton d'un Pi (Swagger : POST /api/devices, puis POST /api/auth/device-login)
npx wscat -c ws://localhost:3000/api/devices/ws -H "Authorization: Bearer <accessToken>"
< {"event":"ready","data":{"deviceId":"…","sessionId":null}}
> {"event":"ping","data":"bonjour"}
< {"event":"pong","data":"bonjour"}

# flux en direct d'une session (jeton d'un compte : POST /api/auth/login) ; -N : afficher sans attendre
curl -N -H "Authorization: Bearer <accessToken>" http://localhost:3000/api/analysis-sessions/<id>/live
```

## 9. Session d'enregistrement ✅

Session à part, pour récolter des données étiquetées (pourquoi et déroulé : [plan-enregistrement.md](plan-enregistrement.md)). Le Pi déroule le programme d'`enregistrer.py` sans fenêtre et envoie les points de chaque image avec la consigne en cours ; l'app n'affiche que la consigne. **Pas d'analyse de posture** : ni `state`, ni alertes, ni résumés.

### Démarrer

`POST /api/analysis-sessions` avec :

```json
{ "deviceIds": ["<uuid du Pi>"], "kind": "recording", "recordingConsent": true }
```

- `kind` : `normal` (par défaut) ou `recording`.
- `400` sans `recordingConsent: true`, ou si `deviceIds` n'est pas **un seul** Raspberry Pi du compte.
- Le serveur note l'heure de l'accord et donne au compte un **pseudonyme** (`P05`, `P06`…) à son premier enregistrement ; il est recopié sur la session, pour rester si le compte est supprimé.
- Puis `POST …/:id/start`, comme une session normale.
- `409` sur `pause` et sur l'ajout d'un appareil (`POST …/:id/devices`) : un enregistrement dure 5 min, d'un seul tenant. `stop` reste possible (la personne abandonne) : ce qui est déjà reçu est gardé.

### Ce que reçoit le Pi

`session:start` et `ready` portent en plus le type :

```json
{ "event": "session:start", "data": { "sessionId": "<uuid>", "kind": "recording" } }
```

- `session:start` d'un enregistrement : le Pi lance le programme depuis le début.
- `ready` avec un enregistrement que le Pi ne déroule pas (il a redémarré pendant l'enregistrement) : il ne le reprend pas (les étapes seraient faussées), il envoie `recording:end` et la personne recommence.
- `ready` avec l'enregistrement qu'il déroule déjà (simple reconnexion) : il continue.

### Les points (HTTPS POST)

`POST /api/analysis-sessions/:id/captures`, par la file d'envoi (§4), une capture par image (3 par seconde) :

```json
{ "clientId": "cap_20261209143000_0001", "capturedAt": "2026-12-09T13:30:12.345Z",
  "imageWidth": 640, "imageHeight": 480, "label": "TRANSITION", "side": "left",
  "step": { "index": 3, "label": "FORWARD_HEAD" },
  "keypoints": [ { "bodyPart": "nose", "x": 412, "y": 133, "confidence": 0.81 }, … ] }
```

| Champ | Valeurs |
|---|---|
| `clientId` | `cap_<début du programme, AAAAMMJJHHMMSS>_0001`, comme `evt_…` (§4) |
| `label` | étiquette de l'image : `CALIBRATION`, `GOOD`, `FORWARD_HEAD`, `TRUNK_FORWARD`, `TRUNK_BACKWARD`, `NECK_FLEXION`, ou `TRANSITION` (5 premières secondes d'une étape) |
| `side` | côté vu : `left`, `right`, `null` si douteux |
| `step` | étape du programme : `index` à partir de 1, `label` sa consigne (jamais `TRANSITION`) ; le serveur crée l'étape à sa première capture |
| `keypoints` | les 17 points **bruts** de MoveNet (pixels arrondis, confiance réelle), même peu sûrs : les angles sont recalculés à l'entraînement |

- **Un Pi qui envoie des points dans une session normale reçoit `403`** : la règle « pas de points hors enregistrement » est vérifiée des deux côtés.
- **Idempotent**, comme §4 : même `clientId` → `201` avec la capture déjà enregistrée.
- **Accepté aussi après la fin de l'enregistrement** : la file d'envoi peut avoir du retard sur le programme (coupure réseau).
- Les captures du téléphone ne changent pas (sans `clientId`, `label`, `side`, `step`).

### Étape en cours (WebSocket puis SSE)

À chaque nouvelle étape, le Pi envoie :

```json
{ "event": "recording:step", "data": { "sessionId": "<uuid>", "index": 3, "total": 10,
  "label": "FORWARD_HEAD", "instruction": "Avancez la tête vers l'écran, sans bouger le dos",
  "endsAt": "2026-12-09T13:30:42Z", "next": "Revenez à votre posture normale et continuez à travailler" } }
```

`next` vaut `null` à la dernière étape. À la fin du programme : `{ "event": "recording:end", "data": { "sessionId": "<uuid>" } }` → le serveur arrête la session (`session:stop` au Pi, `status: ended` dans le flux).

Le serveur garde la dernière étape en mémoire (comme `state`) et la relaie dans le flux `/live` (§5) :

| `event` | Quand | `data` |
|---|---|---|
| `step` | à l'ouverture (étape en cours, s'il y en a une), puis à chaque `recording:step` | les champs de `recording:step`, plus `deviceId` |

L'app calcule le compte à rebours avec `endsAt`, et affiche `next` 5 s avant la fin (`ANNONCE` d'`enregistrer.py`). Un seul message par étape (une dizaine par enregistrement) : la limite d'un message par 0,5 s ne gêne pas.

### Vérification par l'admin, export, conservation

Pourquoi l'admin vérifie étape par étape : [plan-enregistrement.md](plan-enregistrement.md) §5. Routes réservées aux administrateurs (`403` sinon), code dans [`server/src/recordings/`](../../server/src/recordings/) :

| Route | Rôle |
|---|---|
| `GET /api/recordings` | enregistrements, le plus récent en premier : pseudonyme, images, étapes à vérifier / validées / retirées (calibration non comprise), date de suppression automatique (`expiresAt`) |
| `GET /api/recordings/:id` | détail et ses étapes (consigne, statut, nombre d'images) |
| `GET /api/recordings/:id/steps/:index/captures` | les 17 points de chaque image de l'étape, pour les squelettes et les courbes ; l'étape 1 (calibration) donne la bonne posture de la personne |
| `PATCH /api/recordings/:id/steps/:index` `{ "status": "validated" \| "removed" }` | valider, ou retirer : les points de l'étape sont **supprimés tout de suite** (définitif), seul le statut reste. `400` sur la calibration, `409` si l'enregistrement est en cours ou l'étape déjà retirée |
| `POST /api/recordings/:id/validate` | « tout valider » : les étapes encore à vérifier |
| `GET /api/recordings/export.csv` | une ligne par image des étapes validées, sans `TRANSITION` ni calibration : `personne` (pseudonyme), `session`, `etape`, `heure`, `etiquette`, `cote` (`gauche`, `droite`), puis `x0,y0,c0 … x16,y16,c16` (ordre de MoveNet, comme les CSV du terminal). Pas d'angles : on les recalcule avec [`posture/angles.py`](../posture/angles.py) |

**Suppression automatique** : au démarrage du serveur puis chaque jour, les enregistrements créés il y a plus de 6 mois sont supprimés avec leurs étapes et leurs points ; tous le 1er août 2027, fin annoncée par la politique de confidentialité ([`retention.ts`](../../server/src/recordings/retention.ts)).

**Côté site** : page Administration, Enregistrements ([`client/src/features/admin-recordings/`](../../client/src/features/admin-recordings/)). Pour chaque étape : trois squelettes (début, milieu, fin, hors transition) et les courbes de la tête, du tronc et du cou face à la médiane de la calibration (pointillés). Ces angles servent seulement à l'affichage : ils sont recalculés dans le site par [`angles.ts`](../../client/src/features/admin-recordings/angles.ts), copie de [`posture/angles.py`](../posture/angles.py) (mêmes seuils, même choix du côté). Si l'une des deux formules change, changer l'autre aussi.

Code : côté Pi [`edge/posture/serveur.py`](../posture/serveur.py) ; côté serveur, passerelle [`server/src/analysis/devices.gateway.ts`](../../server/src/analysis/devices.gateway.ts), Pi connectés [`device-connections.ts`](../../server/src/analysis/device-connections.ts), envoi des commandes et flux SSE dans [`analysis.service.ts`](../../server/src/analysis/analysis.service.ts) (`live()`), état en direct [`dto/device-messages.dto.ts`](../../server/src/analysis/dto/device-messages.dto.ts) et [`live-states.ts`](../../server/src/analysis/live-states.ts), alertes relayées dans [`posture-results.service.ts`](../../server/src/analysis/posture-results.service.ts), refus des messages non authentifiés dans [`server/src/auth/auth.guard.ts`](../../server/src/auth/auth.guard.ts).
