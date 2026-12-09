"""Programme d'un enregistrement guidé : étapes, consignes, étiquette de chaque image.

Partagé par outils/enregistrer.py (au terminal, avec un opérateur) et par la session d'enregistrement
lancée depuis l'app (poc.py --service, docs/plan-enregistrement.md) : les données étiquetées doivent
venir du même programme. Sans OpenCV : testable sur un PC.
"""

import random
from dataclasses import dataclass

from posture.regles import DUREE_CALIBRATION

# Le 12/10, seul face au Pi, le volontaire changeait de posture jusqu'à 15 s en retard : il ne voyait
# pas la consigne changer. L'étape suivante est donc annoncée ANNONCE s avant, et les TRANSITION s
# du début de chaque étape (la personne est en train de bouger) ne comptent pas.
TRANSITION = 5
ANNONCE = 5
# TRUNK_BACKWARD : jusqu'à P04 (12/10), consigne « avachissez-vous » ; avachi souvent léger, qui se
# confond avec « calé au dossier ». L'alerte ne vise plus que l'avachi prononcé, d'où la consigne.
POSTURES = [
    ("FORWARD_HEAD", "Avancez la tête vers l'écran, sans bouger le dos"),
    ("TRUNK_FORWARD", "Penchez tout le buste en avant, comme pour lire de près"),
    ("TRUNK_BACKWARD", "Allongez-vous dans la chaise : fesses vers l'avant, dos très en arrière"),
    ("NECK_FLEXION", "Regardez votre téléphone, tenu bas devant vous, sans bouger le dos"),
]
CONSIGNE_CALIBRATION = "Installez-vous comme d'habitude, au fond de la chaise, et travaillez normalement"
CONSIGNE_RETOUR = "Revenez à votre posture normale et continuez à travailler"
CONSIGNE_FIN = "Revenez à votre posture normale, puis buvez une gorgée d'eau"

# Noms des 17 points MoveNet (format COCO), dans l'ordre du modèle, comme les attend le serveur.
PARTIES = ["nose", "left_eye", "right_eye", "left_ear", "right_ear", "left_shoulder", "right_shoulder",
           "left_elbow", "right_elbow", "left_wrist", "right_wrist", "left_hip", "right_hip", "left_knee",
           "right_knee", "left_ankle", "right_ankle"]


def programme(duree_posture=30, duree_retour=15, duree_calibration=DUREE_CALIBRATION, hasard=random):
    """Liste des étapes (étiquette, durée en s, consigne) ; ordre des postures tiré au hasard."""
    etapes = [("CALIBRATION", duree_calibration, CONSIGNE_CALIBRATION)]
    for etiquette, consigne in hasard.sample(POSTURES, len(POSTURES)):
        etapes.append((etiquette, duree_posture, consigne))
        etapes.append(("GOOD", duree_retour, CONSIGNE_RETOUR))
    etapes[-1] = ("GOOD", 30, CONSIGNE_FIN)
    return etapes


@dataclass(frozen=True)
class Moment:
    """Où en est le programme à un instant donné."""
    numero: int              # étape en cours, à partir de 1
    total: int
    etiquette: str           # consigne de l'étape (CALIBRATION, GOOD, FORWARD_HEAD…)
    image: str               # étiquette de l'image : TRANSITION pendant les TRANSITION premières s
    consigne: str
    reste: float             # secondes avant la fin de l'étape
    suivante: str | None     # consigne de l'étape suivante, None à la dernière


class Deroule:
    """Déroulé d'un programme à partir de son début : une seule horloge décide de l'étape en cours,
    donc l'étiquette d'une image est toujours la consigne affichée à ce moment-là."""

    def __init__(self, etapes):
        self.etapes = etapes
        self.duree = sum(d for _, d, _ in etapes)

    def moment(self, ecoule):
        """Moment du programme `ecoule` secondes après son début ; None une fois fini."""
        debut = 0.0
        for numero, (etiquette, duree, consigne) in enumerate(self.etapes, 1):
            if ecoule < debut + duree:
                dans_etape = max(0.0, ecoule - debut)
                suivante = self.etapes[numero][2] if numero < len(self.etapes) else None
                image = "TRANSITION" if dans_etape < TRANSITION else etiquette
                return Moment(numero, len(self.etapes), etiquette, image, consigne,
                              debut + duree - ecoule, suivante)
            debut += duree
        return None


def keypoints(pts, largeur, hauteur):
    """Les 17 points bruts de MoveNet pour le serveur : pixels entiers ramenés dans l'image (MoveNet
    peut placer un point dans la bande ajoutée pour faire un carré), confiance réelle, même faible."""
    return [{"bodyPart": nom,
             "x": min(max(round(float(x)), 0), largeur),
             "y": min(max(round(float(y)), 0), hauteur),
             "confidence": round(min(max(float(c), 0.0), 1.0), 3)}
            for nom, (x, y, c) in zip(PARTIES, pts)]
