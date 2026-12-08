"""Itération 2 : une forêt aléatoire décide-t-elle mieux que les règles ? (docs/algo-posture.md §9)

Lit les enregistrements guidés (resultats/*P??_*.csv, faits avec outils/enregistrer.py), sur le Pi :
les mesures des volontaires n'en sortent pas.

Lancer depuis edge/ avec .venv activé (après pip install -e ".[ia]") :
    python -m outils.classifieur
"""

import collections
import csv
from pathlib import Path

from outils.evaluer import angles_ligne, f1
from posture.chemins import DOSSIER_RESULTATS
from posture.regles import postures

# NECK_FLEXION écarté : une seule personne l'a fait
ETIQUETTES = ("GOOD", "FORWARD_HEAD", "TRUNK_FORWARD", "TRUNK_BACKWARD")

# Chaque comparaison : les images de ces étiquettes (mauvaises) contre celles de GOOD
COMPARAISONS = {
    "penché en avant": ("FORWARD_HEAD", "TRUNK_FORWARD"),
    "avachi": ("TRUNK_BACKWARD",),
    "toutes": ("FORWARD_HEAD", "TRUNK_FORWARD", "TRUNK_BACKWARD"),
}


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


if __name__ == "__main__":
    main()
