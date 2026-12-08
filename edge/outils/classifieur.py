"""Itération 2 : une forêt aléatoire décide-t-elle mieux que les règles ? (docs/algo-posture.md §9)

Lit les enregistrements guidés (resultats/*P??_*.csv, faits avec outils/enregistrer.py), sur le Pi :
les mesures des volontaires n'en sortent pas.

Lancer depuis edge/ avec .venv activé (après pip install -e ".[ia]") :
    python -m outils.classifieur
"""

import collections
import csv
import time
from pathlib import Path

import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import confusion_matrix
from sklearn.model_selection import LeaveOneGroupOut, cross_val_predict
from sklearn.tree import DecisionTreeClassifier, export_text

from outils.evaluer import angles_ligne, f1
from posture.chemins import DOSSIER_RESULTATS
from posture.pi import temperature_pi, throttled_pi
from posture.regles import postures

# NECK_FLEXION écarté : une seule personne l'a fait
ETIQUETTES = ("GOOD", "FORWARD_HEAD", "TRUNK_FORWARD", "TRUNK_BACKWARD")

# Chaque comparaison : les images de ces étiquettes (mauvaises) contre celles de GOOD
COMPARAISONS = {
    "penché en avant": ("FORWARD_HEAD", "TRUNK_FORWARD"),
    "avachi": ("TRUNK_BACKWARD",),
    "toutes": ("FORWARD_HEAD", "TRUNK_FORWARD", "TRUNK_BACKWARD"),
}

# Entrées des modèles (algo-posture.md §9.3) ; pas longueur_tronc : elle dépend de la distance à la caméra
ENTREES = ("tete", "tronc", "cou", "tete_tronc", "ecart_epaules")
HASARD = 0      # graine fixée : mêmes chiffres à chaque lancement


def personne(chemin):
    """P01 pour P01_2026-10-12_1226.csv comme pour essai1_P01_2026-10-12_1108.csv."""
    return next(m for m in Path(chemin).name.split("_") if m[:1] == "P" and m[1:].isdigit())


def charger(fichiers):
    """Images utilisables : (personne, étiquette, angles).

    Sans CALIBRATION, TRANSITION, NECK_FLEXION, ni image ignorée (angles vides).
    """
    images = []
    for chemin in fichiers:
        with open(chemin, newline="") as f:
            for l in csv.DictReader(f):
                if l["etiquette"] in ETIQUETTES and l["tete"]:
                    a = angles_ligne(l)
                    a["tete_tronc"] = float(l["tete_tronc"])
                    a["ecart_epaules"] = float(l["ecart_epaules"]) if l["ecart_epaules"] else None
                    images.append((personne(chemin), l["etiquette"], a))
    return images


def alerte_regles(a):
    """Les règles actuelles allument-elles au moins une mauvaise posture ?"""
    return any(mauvaise for mauvaise, _ in postures(a).values())


def note(etiquettes, alertes, mauvaises):
    """Précision, rappel, F1 : images des étiquettes mauvaises contre GOOD (fausse alerte = alerte en GOOD)."""
    vp = fn = fp = 0
    for e, alerte in zip(etiquettes, alertes):
        if e in mauvaises:
            vp += alerte
            fn += not alerte
        elif e == "GOOD":
            fp += alerte
    return f1(vp, fn, fp)


def afficher_notes(titre, images, alertes):
    """Une ligne par comparaison, au total puis pour chaque personne (alertes : une par image)."""
    print(f"\n===== {titre} =====")
    for nom, mauvaises in COMPARAISONS.items():
        print(f"{nom} (contre GOOD)")
        for p in ["total", *sorted({p for p, _, _ in images})]:
            choix = [(e, al) for (q, e, _), al in zip(images, alertes) if p in ("total", q)]
            precision, rappel, score = note(*zip(*choix), mauvaises)
            print(f"   {p:6s} précision {precision:.2f}  rappel {rappel:.2f}  F1 {score:.2f}")


def foret(equilibree):
    """200 arbres de 5 questions au plus ; 2 cœurs sur 4 : le Pi chauffe moins."""
    return RandomForestClassifier(n_estimators=200, max_depth=5, random_state=HASARD, n_jobs=2,
                                  class_weight="balanced" if equilibree else None)


def modeles():
    """Nom → (modèle, seuil) : un arbre explicable et la forêt, candidat principal (algo-posture.md §9.2).

    class_weight="balanced" : chaque posture pèse autant (deux fois plus de GOOD que de chaque mauvaise).
    seuil : une image n'est mauvaise que si une mauvaise posture a au moins cette probabilité (§9.5) ;
    None : la posture la plus probable.
    Deux essais seulement, décidés d'avance (08/12/2026) : en essayer beaucoup et garder le meilleur
    ajusterait le modèle à ces 4 personnes.
    """
    return {
        "Arbre de décision (profondeur 3, équilibré)":
            (DecisionTreeClassifier(max_depth=3, class_weight="balanced", random_state=HASARD), None),
        "Forêt (équilibrée)": (foret(True), None),
        "Forêt, essai 1 (équilibrée, alerte si sûre à 60 %)": (foret(True), 0.6),
        "Forêt, essai 2 (non équilibrée)": (foret(False), None),
    }


def predire(modele, seuil, X, y, groupes):
    """Réponse pour chaque image, par un modèle qui n'a jamais vu cette personne (algo-posture.md §9.4)."""
    if seuil is None:
        return cross_val_predict(modele, X, y, groups=groupes, cv=LeaveOneGroupOut())
    proba = cross_val_predict(modele, X, y, groups=groupes, cv=LeaveOneGroupOut(), method="predict_proba")
    classes = np.unique(y)          # ordre des colonnes de proba
    mauvaises = classes != "GOOD"
    proba = proba[:, mauvaises]
    return np.where(proba.max(axis=1) >= seuil, classes[mauvaises][proba.argmax(axis=1)], "GOOD")


def tableau(images):
    """X (entrées de chaque image, NaN si inconnue), y (étiquettes), groupes (personnes)."""
    X = np.array([[np.nan if a[k] is None else a[k] for k in ENTREES] for _, _, a in images])
    y = np.array([e for _, e, _ in images])
    groupes = np.array([p for p, _, _ in images])
    return X, y, groupes


def afficher_confusion(y, predit):
    print("matrice de confusion (lignes : consigne ; colonnes : réponse du modèle)")
    print(f"   {'':16s}" + "".join(f"{e:>16s}" for e in ETIQUETTES))
    for e, ligne in zip(ETIQUETTES, confusion_matrix(y, predit, labels=ETIQUETTES)):
        print(f"   {e:16s}" + "".join(f"{n:16d}" for n in ligne))


def main():
    fichiers = sorted(DOSSIER_RESULTATS.glob("*P[0-9][0-9]_*.csv"))
    images = charger(fichiers)
    print(f"===== {len(images)} images utilisables ({len(fichiers)} fichiers) =====")
    print(f"{'':6s}" + "".join(f"{e:>16s}" for e in ETIQUETTES))
    for p in sorted({p for p, _, _ in images}):
        n = collections.Counter(e for q, e, _ in images if q == p)
        print(f"{p:6s}" + "".join(f"{n[e]:16d}" for e in ETIQUETTES))
    n = collections.Counter(e for _, e, _ in images)
    print(f"{'total':6s}" + "".join(f"{n[e]:16d}" for e in ETIQUETTES))
    sans_cou = sum(a["cou"] is None for _, _, a in images)
    print(f"cou inconnu (nez mal vu) : {sans_cou} images")

    afficher_notes("Règles actuelles (posture.regles)", images, [alerte_regles(a) for _, _, a in images])

    X, y, groupes = tableau(images)
    print(f"\nPi avant l'entraînement : {temperature_pi()} °C, throttled={throttled_pi()}")
    for nom, (modele, seuil) in modeles().items():
        debut = time.perf_counter()
        predit = predire(modele, seuil, X, y, groupes)
        duree = time.perf_counter() - debut
        afficher_notes(f"{nom}, une personne mise de côté ({duree:.1f} s)", images, predit != "GOOD")
        afficher_confusion(y, predit)
        modele.fit(X, y)        # sur tout le monde, pour lire ce qu'il a appris
        if isinstance(modele, DecisionTreeClassifier):
            print(export_text(modele, feature_names=list(ENTREES), decimals=1))
        else:
            importances = sorted(zip(ENTREES, modele.feature_importances_), key=lambda kv: -kv[1])
            print("importance des entrées : " + ", ".join(f"{k} {v:.0%}" for k, v in importances))
    print(f"\nPi après l'entraînement : {temperature_pi()} °C, throttled={throttled_pi()}")


if __name__ == "__main__":
    main()
