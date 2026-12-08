# Entraînement de la forêt aléatoire : résultats

> Résultats des entraînements d'un classifieur appris (forêt aléatoire, arbre de décision) comparés aux règles. Le plan (pourquoi, quel modèle, comment évaluer) est dans [algo-posture.md](algo-posture.md) §9 ; la collecte de nouvelles données dans [plan-enregistrement.md](plan-enregistrement.md). Une ligne de synthèse par entraînement dans la fiche de [poc-raspberry.md](poc-raspberry.md) §7.

| Temps | Date | Données | Résultat |
|---|---|---|---|
| 1 | 08/12/2026 | 4 volontaires enregistrés au terminal (`enregistrer.py`) | ❌ la forêt ne bat pas les règles : **règles gardées** |
| 2 | à venir | volontaires de la session d'enregistrement (R1 à R6) + les 4 premiers | 🔜 |

## 1. Temps 1 (08/12/2026) : la forêt ne bat pas les règles

### 1.1 Pourquoi ce premier essai

On voulait d'abord tester la forêt aléatoire sur le dataset déjà disponible grâce aux 4 volontaires, pour savoir si ces données suffisent. Réponse : **non**. D'où la suite : la **session d'enregistrement** dans l'app ([plan-enregistrement.md](plan-enregistrement.md)) stockera les points du corps et l'étiquette des volontaires qui l'acceptent, pour réentraîner avec plus de personnes (temps 2), puis comparer de nouveau aux règles.

### 1.2 Conditions

| | |
|---|---|
| Où | sur le Pi : `python -m outils.classifieur` (les CSV des volontaires ne sortent pas du Pi) ; Python 3.13.5, scikit-learn 1.9.1, SciPy 1.18.1, joblib 1.6.0, NumPy 2.5.3 (option `ia` de `pyproject.toml`) |
| Données | les 8 enregistrements d'`enregistrer.py` (`resultats/*P??_*.csv` : P01 × 5, dont `essai1_P01` ; P02, P03, P04) ; **2 443 images**. Écartées : CALIBRATION, TRANSITION, NECK_FLEXION (1 seule personne) et images sans angles |
| Entrées | `tete`, `tronc`, `cou`, `tete_tronc`, `ecart_epaules` ; le cou est recalculé depuis les points (absent des anciens CSV), comme dans `evaluer.py` ; cou inconnu (nez mal vu) sur 66 images : laissé vide, scikit-learn sait le gérer |
| Évaluation | **une personne mise de côté** (`LeaveOneGroupOut`, 4 tours) : chaque personne est prédite par un modèle qui ne l'a jamais vue. **Règles actuelles** (`posture.regles`) recalculées sur les mêmes images : les colonnes `regle_*` des anciens CSV viennent de règles plus anciennes |
| Alerte | règles : au moins une règle allumée ; modèle : une réponse autre que GOOD. Fausse alerte = alerte sur une image GOOD |
| Modèles | arbre de décision (profondeur 3) et forêt (200 arbres, profondeur 5), équilibrés (`class_weight="balanced"` : chaque posture pèse autant), graine fixée (`random_state=0`) : mêmes chiffres à chaque lancement ; 2 cœurs sur 4 (`n_jobs=2`) pour moins chauffer le Pi |
| Essais | **deux seulement, décidés d'avance** contre les fausses alertes : (1) alerte seulement si une mauvaise posture a au moins 60 % de probabilité ([algo-posture.md](algo-posture.md) §9.5) ; (2) forêt non équilibrée. En essayer beaucoup et garder le meilleur ajusterait le modèle à ces 4 personnes |
| Vérification | lecture des CSV contrôlée avec le lecteur d'`evaluer.py` sur les mêmes fichiers : mêmes chiffres pour les règles (F1 0,814 et 0,753) |

Images utilisées :

| | GOOD | FORWARD_HEAD | TRUNK_FORWARD | TRUNK_BACKWARD |
|---|---|---|---|---|
| P01 | 577 | 292 | 297 | 253 |
| P02 | 134 | 75 | 67 | 59 |
| P03 | 129 | 75 | 75 | 56 |
| P04 | 135 | 74 | 75 | 70 |
| **total** | **975** | **516** | **514** | **438** |

P01 fait **58 %** des images (5 enregistrements) : le F1 global reflète surtout P01, d'où les résultats par personne.

### 1.3 Résultats

**Penché en avant** (tête en avant et dos penché contre GOOD), l'alerte principale :

| | Précision | Rappel | F1 | Alerte sur les images GOOD |
|---|---|---|---|---|
| **Règles actuelles** | **0,89** | 0,75 | **0,81** | **9,7 %** |
| Arbre (profondeur 3) | 0,72 | 0,83 | 0,77 | 34 % |
| Forêt équilibrée | 0,67 | **0,87** | 0,75 | 46 % |
| Essai 1 : forêt sûre à 60 % | 0,81 | 0,71 | 0,76 | 17 % |
| Essai 2 : forêt non équilibrée | 0,73 | 0,83 | 0,78 | 32 % |

Par personne (F1, penché en avant) :

| | P01 | P02 | P03 | P04 |
|---|---|---|---|---|
| Règles | **0,82** | **0,97** | 0,71 | **0,72** |
| Arbre | 0,76 | 0,90 | **0,85** | 0,58 |
| Forêt équilibrée | 0,75 | 0,92 | 0,83 | 0,56 |
| Essai 1 | 0,74 | 0,89 | 0,84 | 0,62 |
| Essai 2 | 0,75 | **0,97** | 0,84 | 0,64 |

Toutes les comparaisons (F1 contre GOOD) :

| | Penché en avant | Avachi | Toutes |
|---|---|---|---|
| Règles | **0,81** | 0,49 | 0,75 |
| Arbre | 0,77 | 0,56 | **0,78** |
| Forêt équilibrée | 0,75 | 0,51 | 0,77 |
| Essai 1 | 0,76 | 0,49 | 0,72 |
| Essai 2 | 0,78 | 0,54 | **0,78** |

**Matrices de confusion** (lignes : consigne ; colonnes : réponse du modèle) :

Forêt équilibrée :

| | GOOD | FORWARD_HEAD | TRUNK_FORWARD | TRUNK_BACKWARD |
|---|---|---|---|---|
| GOOD | 524 | **202** | 56 | **193** |
| FORWARD_HEAD | 89 | 272 | 56 | 99 |
| TRUNK_FORWARD | 43 | 70 | 399 | 2 |
| TRUNK_BACKWARD | 130 | 55 | 3 | 250 |

Essai 1 (sûre à 60 %) :

| | GOOD | FORWARD_HEAD | TRUNK_FORWARD | TRUNK_BACKWARD |
|---|---|---|---|---|
| GOOD | 807 | 69 | 26 | 73 |
| FORWARD_HEAD | 173 | 247 | 26 | 70 |
| TRUNK_FORWARD | 123 | 25 | 366 | 0 |
| TRUNK_BACKWARD | 242 | 12 | 0 | 184 |

Essai 2 (non équilibrée) :

| | GOOD | FORWARD_HEAD | TRUNK_FORWARD | TRUNK_BACKWARD |
|---|---|---|---|---|
| GOOD | 662 | 138 | 72 | 103 |
| FORWARD_HEAD | 113 | 272 | 52 | 79 |
| TRUNK_FORWARD | 60 | 56 | 397 | 1 |
| TRUNK_BACKWARD | 160 | 47 | 4 | 227 |

**Arbre appris** (entraîné sur les 4 personnes) :

```text
tronc <= 14.4
├─ tronc <= -19.4                       → TRUNK_BACKWARD
└─ tronc >  -19.4
   ├─ tete <= 46.4                      → FORWARD_HEAD
   └─ tete >  46.4                      → GOOD
tronc > 14.4
├─ tete_tronc <= 139.8
│  ├─ cou <= 42.2                       → FORWARD_HEAD
│  └─ cou >  42.2                       → TRUNK_FORWARD
└─ tete_tronc >  139.8
   ├─ cou <= 18.1                       → TRUNK_BACKWARD
   └─ cou >  18.1                       → TRUNK_FORWARD
```

**Importance des entrées** : forêt équilibrée : tronc 37 %, cou 21 %, tête 20 %, tête-tronc 19 %, écart des épaules 3 % ; forêt non équilibrée : tronc 41 %, tête 23 %, tête-tronc 17 %, cou 16 %, écart des épaules 3 %.

**Sur le Pi** : script entier (4 modèles) en 30 s ; forêt 5,7 s pour les 4 tours, arbre 0,1 s ; 52,5 → 56,4 °C, `throttled=0x0`. Prédiction d'**une** image par une forêt de 200 arbres (`n_jobs=1`, mesurée sur des données inventées de même taille) : **48 ms**, à remesurer avec moins d'arbres avant un éventuel branchement dans `poc.py`.

### 1.4 Ce qu'on en retient

- **Sur l'alerte principale (penché en avant), aucun modèle ne bat les règles.** La forêt trouve plus de mauvaises postures (rappel 0,87 contre 0,75), mais sonne sur 17 à 46 % des images en bonne posture, contre 9,7 % pour les règles. Le seuil de 60 % (essai 1) réduit les fausses alertes, mais fait rater autant de mauvaises postures que les règles.
- **Son apport : la tête en avant calée au dossier**, que les règles ratent (P03 : F1 0,71 → 0,83 à 0,85).
- **Pourquoi autant de fausses alertes** : la bonne posture varie beaucoup d'une personne à l'autre, et celle de l'un ressemble à la tête en avant d'un autre (tête de P01 à 48–51° en travail normal). L'erreur la plus fréquente est GOOD → FORWARD_HEAD (202 images). Avec 4 personnes, dont une qui fait 58 % des données, un réglage de plus ne corrige pas ça : **il faut plus de volontaires**.
- **L'arbre appris retrouve presque les seuils des règles**, choisis d'après la littérature : tronc > 14° (règle : 20°), tête < 46° (règle : 50°), **cou > 42° (règle : 42°)**, tronc < −19° pour l'avachi (règle « allongé » : −30°).
- **L'écart des épaules ne sert presque à rien** (3 %) : on peut l'enlever des entrées au temps 2.
- **Avachi** : les règles ne sonnent que pour « allongé » (tronc < −30°), **volontairement** : l'avachi léger se confond avec « calé au dossier », qui n'est pas une faute. Un modèle qui apprend « s'appuyer en arrière = mauvais » sonnerait chez quelqu'un simplement calé au dossier. Au temps 2, enregistrer aussi une bonne posture **calée au dossier** ([algo-posture.md](algo-posture.md) §9.3).

### 1.5 Décision et suite

- **On garde les règles.** Le modèle n'est pas enregistré (pas de `models/classifieur.joblib`).
- **Prochaine étape : entraîner sur plusieurs volontaires** enregistrés par la session d'enregistrement de l'app, qui stockera leurs points du corps et l'étiquette ([plan-enregistrement.md](plan-enregistrement.md), R1 à R6 ; au moins 10 personnes), avec le même script et les mêmes mesures, puis comparer de nouveau aux règles.

**Limites à dire** : 4 personnes ; P01 pèse 58 % des données ; postures jouées 30 s ; l'étiquette est la consigne, pas la vérité (P03 a fait « tête en avant » calé au dossier).

### 1.6 Refaire l'entraînement

Sur le Pi, depuis `edge/` :

```bash
source .venv/bin/activate
pip install -e ".[pi,dev,ia]"
python -m outils.classifieur
```

Les chiffres sont identiques à chaque lancement (graine fixée). Le script n'écrit rien : il affiche seulement les résultats.
