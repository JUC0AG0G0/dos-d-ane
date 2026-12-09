"""Programme d'un enregistrement guidé (posture/enregistrement.py) : étapes, étiquettes, points envoyés."""

import random

import numpy as np

from posture.enregistrement import (ANNONCE, CONSIGNE_CALIBRATION, CONSIGNE_FIN, CONSIGNE_RETOUR, PARTIES,
                                    POSTURES, TRANSITION, Deroule, keypoints, programme)
from posture.regles import DUREE_CALIBRATION


def test_programme_calibration_puis_chaque_posture_suivie_d_un_retour():
    etapes = programme(hasard=random.Random(1))
    assert etapes[0] == ("CALIBRATION", DUREE_CALIBRATION, CONSIGNE_CALIBRATION)
    postures = [e for e, _, _ in etapes[1::2]]
    assert sorted(postures) == sorted(p for p, _ in POSTURES)          # chaque posture une fois
    assert all(e == "GOOD" for e, _, _ in etapes[2::2])                 # un retour après chacune
    assert etapes[-1] == ("GOOD", 30, CONSIGNE_FIN)
    assert etapes[-3][2] == CONSIGNE_RETOUR
    assert len(etapes) == 1 + 2 * len(POSTURES)


def test_programme_ordre_des_postures_au_hasard():
    ordres = {tuple(e for e, _, _ in programme(hasard=random.Random(graine))[1::2]) for graine in range(20)}
    assert len(ordres) > 1


def test_deroule_etiquette_transition_au_debut_de_chaque_etape():
    d = Deroule([("CALIBRATION", 20, "a"), ("FORWARD_HEAD", 30, "b"), ("GOOD", 15, "c")])
    assert d.duree == 65
    m = d.moment(0)
    assert (m.numero, m.total, m.etiquette, m.image, m.consigne, m.suivante) == (1, 3, "CALIBRATION",
                                                                                 "TRANSITION", "a", "b")
    assert m.reste == 20
    assert d.moment(TRANSITION - 0.1).image == "TRANSITION"
    assert d.moment(TRANSITION).image == "CALIBRATION"
    m = d.moment(20)                               # début de l'étape 2
    assert (m.numero, m.etiquette, m.image) == (2, "FORWARD_HEAD", "TRANSITION")
    assert d.moment(20 + TRANSITION + 1).image == "FORWARD_HEAD"
    assert d.moment(50 - ANNONCE).reste == ANNONCE


def test_deroule_derniere_etape_sans_suivante_puis_fini():
    d = Deroule([("CALIBRATION", 20, "a"), ("GOOD", 15, "c")])
    m = d.moment(30)
    assert (m.numero, m.suivante) == (2, None)
    assert d.moment(35) is None
    assert d.moment(1000) is None


def test_keypoints_17_points_nommes_ramenes_dans_l_image():
    pts = np.zeros((17, 3), dtype=np.float32)
    pts[:, 0], pts[:, 1], pts[:, 2] = 100.4, 50.6, 0.87654
    pts[3] = (-12.0, 200.0, 0.05)                  # dans la bande ajoutée à gauche, peu sûr
    pts[4] = (700.0, 500.0, 1.2)                   # au-delà de l'image
    k = keypoints(pts, 640, 480)
    assert [p["bodyPart"] for p in k] == PARTIES and len(PARTIES) == 17
    assert k[0] == {"bodyPart": "nose", "x": 100, "y": 51, "confidence": 0.877}
    assert (k[3]["x"], k[3]["confidence"]) == (0, 0.05)                 # gardé même peu sûr
    assert (k[4]["x"], k[4]["y"], k[4]["confidence"]) == (640, 480, 1.0)
    assert all(isinstance(p["x"], int) and isinstance(p["y"], int) for p in k)
