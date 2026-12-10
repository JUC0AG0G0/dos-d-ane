# Étude : harmoniser les données de capture côté serveur

> Étude préalable (avant tout développement). Branche `feat/serveur-harmonisation-donnees`, rédigée le 10/12/2026.
> Objectif : stocker les captures de tous les capteurs (caméra du Pi, téléphone, puis IMU, TOF…) dans **un format commun**, pour pouvoir plus tard **croiser les données** et **relancer des algorithmes de détection de posture côté serveur** sur ce qui est stocké.

## 1. Ce qui existe aujourd'hui

| Source | Ce qui arrive au serveur | Modèle | Points | Coordonnées |
|---|---|---|---|---|
| Pi, session d'enregistrement (`liaison-serveur.md` §9) | `Capture` + 17 `Keypoint`, étiquette, côté, étape | MoveNet **Thunder** (non noté en base) | 17 COCO, **bruts** | pixels entiers, image 640×480 |
| Pi, session normale | aucun point (règle « pas de points hors enregistrement », audit §12) ; seulement `PostureEvent` et `PostureSummary` | MoveNet Thunder | — | — |
| Téléphone (`mobile/src/features/analysis/pose.ts`) | `Capture` + **3** `Keypoint` (oreille, épaule, hanche du côté filmé) | MoveNet **Lightning ou Thunder**, au choix dans l'app (non noté en base) | 3 COCO, **lissés** | pixels, repère de l'image analysée |
| IMU, TOF | rien (hors MVP, audit §11) | — | — | — |

Ce qui empêche aujourd'hui de croiser les données ou de les réanalyser :

1. **Provenance absente** : rien ne dit quel modèle (ni quelle version) a produit les points d'une capture. Lightning et Thunder n'ont pas la même précision (tête : 2,9° d'écart-type contre 4,9°, `algo-posture.md` T4) : mélanger les deux fausse toute comparaison.
2. **Traitement implicite** : les points du Pi sont bruts, ceux du téléphone lissés. Un algorithme relancé sur les deux ne voit pas les mêmes données.
3. **Schéma de points figé** : l'enum `BodyPart` = COCO 17. Un modèle à 33 points (BlazePose/MediaPipe) ou une pose 3D n'a pas de place.
4. **Une seule modalité** : `Capture`/`Keypoint` décrit une image. Un IMU (accélération, vitesse angulaire en flux continu) ou un TOF (profondeur) ne rentre pas dedans.
5. **Résultats sans version** : `PostureEvent` et `PostureSummary` n'ont pas d'`algoVersion` (prévu par l'audit §11, pas fait). Un résultat recalculé côté serveur ne pourrait pas être distingué de celui du Pi.

## 2. Ce que disent les standards existants

| Référence | Ce qu'on en retient |
|---|---|
| **COCO keypoints** (Lin et al., *Microsoft COCO: Common Objects in Context*, ECCV 2014) | Les 17 points nommés, déjà notre enum. Format de fait de MoveNet, YOLO-Pose, OpenPose : à garder comme **schéma canonique 2D**. |
| **BlazePose / MediaPipe Pose** (Bazarevsky et al., arXiv:2006.10204, CVPR Workshop 2020) | 33 points, **sur-ensemble de COCO** : un modèle MediaPipe ajouté plus tard se ramène à COCO 17 par une table de correspondance, sans perdre la compatibilité. |
| **SOSA/SSN** (Haller et al., *The Modular SSN Ontology*, Semantic Web 10(1), 2019 ; Janowicz et al., *SOSA*, J. Web Semantics 56, 2019 ; recommandation W3C/OGC) | Toute mesure = une **Observation** : *quel capteur* (`madeBySensor`), *quelle propriété* (`observedProperty`), *quel résultat* (`hasResult`), *quand le phénomène a eu lieu* (`phenomenonTime`) et *quand le résultat a été produit* (`resultTime`), *par quelle procédure* (`usedProcedure`). C'est exactement l'enveloppe commune qui nous manque. |
| **Motion-BIDS** (Jeung et al., *Scientific Data* 11:716, 2024, BIDS 1.9.0) | Standard pour les données de mouvement (IMU, motion capture, pose estimée) : **données en tableau** + **fichier de métadonnées à côté** (fréquence d'échantillonnage, **unités par canal**, système de coordonnées, matériel/logiciel, version). Montre qu'un même format accueille IMU et caméra. |
| **W3C PROV-O** (2013) | Traçabilité : une donnée dérivée (alerte, score) *est générée par* une activité (un passage d'algorithme, avec sa version et ses paramètres) *à partir de* données sources. Base d'une table « passage d'analyse ». |

Je n'ai pas trouvé de standard académique **dédié à la posture au bureau** ; la proposition ci-dessous combine SOSA (enveloppe), COCO (points 2D), Motion-BIDS (métadonnées et unités) et PROV (versions des résultats). À faire valider par l'équipe.

## 3. Options comparées

| Option | Principe | + | − | Coût | RGPD |
|---|---|---|---|---|---|
| **A. Statu quo + colonnes** | ajouter `model`, `processing` sur `Capture` | 1 migration, rien à changer côté clients sauf 2 champs | reste limité à la pose 2D ; IMU/TOF toujours impossibles | très faible | neutre |
| **B. Flux typé + charge utile par modalité** (recommandé) | nouvelle table `SensorStream` (un flux = un capteur dans une participation) qui porte modalité, producteur, schéma, unités, fréquence, version du format ; `Capture`/`Keypoint` restent pour la pose 2D ; une table générique pour les séries IMU/TOF plus tard | modèle SOSA/Motion-BIDS ; aucune donnée existante cassée ; plug and play ; les algos lisent une seule interface | 1 table de plus, petits changements dans le Pi et le téléphone | faible à moyen | permet de **ne stocker que ce qui est déclaré** par flux (minimisation contrôlée) |
| **C. Tout en JSONB** | une table `observations(payload jsonb)` | aucune migration pour un nouveau capteur | pas de contraintes, requêtes lentes et fragiles, validation à la main, croisement difficile | faible au début, élevé ensuite | risque de stocker « tout ce qui arrive », contraire à la minimisation |
| **D. Base séries temporelles** (TimescaleDB, InfluxDB) | stocker les flux continus à part | adapté aux IMU à 50–100 Hz | un service de plus à opérer, hors besoin du POC (3 à 5 images/s) | moyen | à évaluer |

**Recommandation : B.** Version retenue pour le POC (§5) : B simplifiée, sans table `SensorStream`. La provenance est mise sur chaque capture (colonnes sur `captures`), et l'enveloppe du flux n'existe que dans l'export. TimescaleDB est une extension PostgreSQL : on pourra y passer plus tard sans changer de base, si un IMU en flux continu arrive.

## 4. Format commun proposé (v1)

### 4.1 L'enveloppe, par flux (`SensorStream`)

Déclarée une fois au début de la participation (comme le `channels.tsv` de Motion-BIDS), pas répétée à chaque capture :

| Champ | Exemple | Rôle |
|---|---|---|
| `formatVersion` | `1` | version de ce format ; un algorithme refuse une version qu'il ne connaît pas |
| `modality` | `pose2d` \| `imu` \| `tof` | quel type de charge utile |
| `sensor` | `camera`, `phone_camera`, `imu_wrist`… | quel capteur (SOSA `Sensor`) ; le `Device` reste l'appareil |
| `producer` / `producerVersion` | `movenet-thunder` / `tfjs-4.x` ou `singlepose-thunder/4` | modèle qui a produit les données (SOSA `Procedure`) |
| `keypointSchema` | `coco17` | jeu de points (pose seulement) ; `blazepose33` ramené à `coco17` à l'arrivée |
| `processing` | `raw` \| `smoothed` | traitement fait avant l'envoi |
| `coordinateSpace` | `image_px_topleft` | repère et unité des coordonnées |
| `nominalRateHz` | `5` | cadence prévue (vérifiable avec les horodatages) |
| `units` | `{ "acc": "m/s2", "gyro": "rad/s" }` | unités SI par canal (IMU/TOF) |
| `params` | `{ "minScore": 0.2 }` | réglages utiles à la réanalyse |

### 4.2 Les données

- **Pose 2D** : on garde `Capture` (taille de l'image) + `Keypoint` (COCO 17, pixels, confiance). Une capture appartient à un flux (`streamId`). Coordonnées normalisées = `x / imageWidth`, calculées à la lecture, pas stockées en double.
- **IMU / TOF (plus tard)** : une table `SensorSample(streamId, capturedAt, values float[])`, l'ordre des valeurs décrit par le flux. Pas de colonne par capteur (erreur de la v2, audit §11).

### 4.3 Le temps

- `capturedAt` : heure de la prise, **horloge de l'appareil**, ISO 8601 UTC à la milliseconde (SOSA `phenomenonTime`). Le Pi est à l'heure NTP ; le téléphone aussi en général.
- `createdAt` (déjà là) : réception par le serveur (SOSA `resultTime`). L'écart entre les deux sert à repérer une horloge fausse avant de croiser deux appareils ; **pas de correction automatique** dans le POC.

### 4.4 Les résultats recalculés

Table `AnalysisRun` (PROV `Activity`) : `algorithm`, `algorithmVersion`, `params`, flux d'entrée, date. Les alertes et résumés recalculés pointent vers leur passage ; ceux du Pi reçoivent un `algoVersion` envoyé par le Pi. Ainsi « règles v3 du Pi » et « forêt v1 relancée sur le serveur » se comparent sur les mêmes captures (c'est la question du §9 d'`algo-posture.md`).

## 5. Ce qui est fait (version courte, décidée le 10/12)

Décision de Jules : **simple, sans modifier le Raspberry Pi**. On garde les tables actuelles et le serveur complète lui-même la provenance.

1. **Provenance sur chaque capture** (migration `capture_provenance`) : `formatVersion` (1), `model`, `processing` (`raw` / `smoothed`). Le serveur les remplit à la réception :
   - Pi (jeton d'appareil, enregistrement) : `movenet-thunder`, `raw` (modèle par défaut d'`edge/posture/movenet.py`, rien à envoyer de plus) ;
   - téléphone : `smoothed`, et le modèle s'il envoie le champ facultatif `model` (`movenet-lightning` ou `movenet-thunder`), sinon `null` ;
   - autre appareil : inconnu.
   Les captures déjà en base sont complétées par la migration avec les mêmes règles.
2. **Export dans le format commun** : `GET /api/admin/captures/export` (admin seulement), filtres `kind`, `sessionId`, `from`, `to`. Une ligne JSON par capture (NDJSON), lue par lots de 500 : enveloppe du flux (§4.1), heures de prise et de réception (§4.3), points en pixels et rapportés à l'image (`xn`, `yn`). Ni compte ni appareil : seulement le pseudonyme des enregistrements. C'est l'entrée du futur programme de croisement et des algos relancés côté serveur.

3. **Le téléphone annonce son modèle** (`model` : `movenet-lightning` ou `movenet-thunder`, choisi dans l'app), via `mobile/src/features/sessions/mesure.ts`.
4. **Politique de confidentialité mise à jour** (version `2026-12-10`, `CONSENT_VERSION` : l'accord est redemandé à la connexion) : provenance des captures, points du téléphone, sessions d'enregistrement, croisement et réanalyse par d'autres algorithmes (art. 6.1.a et 9.2.a), export admin pseudonymisé, données gardées après suppression du compte qualifiées de pseudonymisées et non plus d'anonymes.

Pour plus tard : table `AnalysisRun` pour les résultats recalculés (§4.4) ; table `SensorSample` quand un IMU ou un TOF sera branché.

## 6. RGPD et éthique : les points à trancher

| Risque | Constat | Proposition |
|---|---|---|
| **Réanalyse vs minimisation** (art. 5.1.c et 5.1.e) | Relancer des algos demande de garder des points bruts ; la minimisation demande de garder le moins possible et le moins longtemps possible. | Ne réanalyser **que les sessions d'enregistrement** (accord explicite, pseudonyme, 6 mois, audit §12). Les sessions normales du Pi restent sans points. |
| **Durée de 6 mois non appliquée** | Aucune purge automatique des captures d'enregistrement n'existe dans `server/src` (vérifié le 10/12). | Tâche planifiée de suppression à 6 mois, à faire **avant** d'étendre le stockage. |
| **Le téléphone envoie des points en session normale** | `pose.ts` envoie 3 points lissés à chaque mesure ; l'audit §12 dit que les points des sessions réelles ne quittent pas l'appareil (écrit pour le Pi). | Décider si c'est voulu (le téléphone n'a pas de calcul côté serveur) ; si oui, l'écrire dans la politique de confidentialité et lui donner la même durée de conservation. |
| **Finalité ultérieure** (art. 6.4) | Relancer un *nouvel* algorithme sur des données collectées pour un autre est un traitement ultérieur. | Vérifier que le texte de l'accord d'enregistrement (`ConsentForm`, politique) couvre « réanalyse par d'autres algorithmes de détection de posture » ; sinon le dire et redemander l'accord. |
| **Croisement = ré-identification** | Croiser plusieurs capteurs d'une même personne (horaires, gabarit, poste) rend la personne plus facile à retrouver. | Croiser sous pseudonyme seulement, côté serveur ; vues admin agrégées avec un seuil minimal de personnes (ex. ≥ 5) ; exports sans `userId`. |
| **« Anonyme » après suppression du compte** | Le schéma garde les sessions avec `userId` null et le pseudonyme recopié : c'est une **pseudonymisation**, pas une anonymisation (G29, avis 05/2014 ; considérant 26). Des séries de points du corps peuvent rester identifiantes (silhouette, démarche). | Ne pas les appeler « anonymes » dans la doc ; les garder dans la même durée de 6 mois, ou les supprimer. **À vérifier avec l'encadrant.** |
| **Données biométriques / de santé ?** | Les points du corps ne sont des données biométriques (art. 9) que s'ils servent à identifier une personne (art. 4.14 ; CEPD, lignes directrices 3/2019) : ce n'est pas notre cas. Une alerte de posture pourrait être vue comme une donnée de santé : **je ne suis pas sûr**, c'est à faire trancher. | Rester prudent : accès admin restreint, journal des accès, rappel que l'outil **ne pose aucun diagnostic** et ne remplace pas un professionnel de santé. |

## 7. Suites

- Purge à 6 mois des captures d'enregistrement (§6) : ajoutée entre-temps sur develop (module `recordings`). Les captures du téléphone suivent la durée de la politique (1er août 2027 au plus tard).
- Donnée de santé (§6) : la politique de confidentialité traite déjà les points, les alertes et les résumés comme des données de santé (art. 9), avec un consentement explicite. C'est l'hypothèse la plus prudente ; la faire confirmer par l'encadrant.

## Sources

- Lin, T.-Y. et al. (2014). *Microsoft COCO: Common Objects in Context*. ECCV. arXiv:1405.0312.
- Bazarevsky, V. et al. (2020). *BlazePose: On-device Real-time Body Pose tracking*. CVPR Workshop CV4ARVR. [arXiv:2006.10204](https://arxiv.org/abs/2006.10204).
- Haller, A. et al. (2019). *The Modular SSN Ontology: A Joint W3C and OGC Standard Specifying the Semantics of Sensors, Observations, Sampling, and Actuation*. Semantic Web 10(1), 9–32. [doi:10.3233/SW-180320](https://journals.sagepub.com/doi/10.3233/SW-180320).
- Janowicz, K. et al. (2019). *SOSA: A lightweight ontology for sensors, observations, samples, and actuators*. Journal of Web Semantics 56, 1–10. [arXiv:1805.09979](https://arxiv.org/pdf/1805.09979.pdf).
- Jeung, S. et al. (2024). *Motion-BIDS: an extension to the brain imaging data structure to organize motion data for reproducible research*. Scientific Data 11, 716. [PMC11219788](https://pmc.ncbi.nlm.nih.gov/articles/PMC11219788).
- W3C (2013). *PROV-O: The PROV Ontology*. Recommandation W3C.
- Règlement (UE) 2016/679 (RGPD), art. 4, 5, 6.4, 9, 89, considérant 26.
- Groupe de travail « Article 29 » (2014). *Avis 05/2014 sur les techniques d'anonymisation* (WP216).
- CEPD (2020). *Lignes directrices 3/2019 sur le traitement des données à caractère personnel par des dispositifs vidéo*.
