import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Rect } from 'react-native-svg';

import { couleurs, couleursNiveau, rayons } from '@/styles/theme';

import { MASCOTTE, silhouette } from '../captures';
import {
  adoucir,
  avancementDemo,
  melanger,
  MOUVEMENT_MS,
  PARTIE_EN_MOUVEMENT,
  POSES,
  type Pose,
} from '../enregistrement';
import type { RecordingLabel } from '../types/sessions.types';

type XY = { x: number; y: number };

/** Partie du corps à bouger, et regard vers le téléphone. */
const EN_MOUVEMENT = couleursNiveau.orange;

/** Réglage « réduire les animations » du téléphone. */
function useAnimationsReduites() {
  const [reduites, setReduites] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduites);
    const abonnement = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduites);
    return () => abonnement.remove();
  }, []);
  return reduites;
}

/**
 * Posture affichée : glisse vers la nouvelle posture quand `consigne` change ;
 * avec `demo`, va et vient sans fin entre la posture normale et la posture demandée.
 */
function usePoseAnimee(consigne: RecordingLabel, demo: boolean): Pose {
  const reduites = useAnimationsReduites();
  const [pose, setPose] = useState(() => POSES[demo ? 'GOOD' : consigne]);
  const affichee = useRef(pose);
  useEffect(() => {
    const cible = POSES[consigne];
    const depart = demo ? POSES.GOOD : affichee.current;
    const debut = Date.now();
    let image = 0;
    const suivante = () => {
      const t = Date.now() - debut;
      const k = reduites ? 1 : demo ? avancementDemo(t) : adoucir(Math.min(1, t / MOUVEMENT_MS));
      affichee.current = melanger(depart, cible, k);
      setPose(affichee.current);
      if (!reduites && (demo || k < 1)) image = requestAnimationFrame(suivante);
    };
    image = requestAnimationFrame(suivante);
    return () => cancelAnimationFrame(image);
  }, [consigne, demo, reduites]);
  return pose;
}

/**
 * Mascotte assise à son bureau, dans la posture demandée par une consigne
 * d'enregistrement : un exemple à imiter, jamais les points de la personne.
 */
export function MascotteConsigne({
  consigne,
  demo = false,
}: {
  consigne: RecordingLabel;
  /** Montre le mouvement en boucle (présentation avant l'accord). */
  demo?: boolean;
}) {
  const pose = usePoseAnimee(consigne, demo);
  const p = silhouette(pose.tronc, pose.cou, pose.avanceHanche);
  const partie = PARTIE_EN_MOUVEMENT[consigne];
  const hx = MASCOTTE.hanche.x;
  const tete = { x: p.oreille.x + 4, y: p.oreille.y - 4 };
  const telephone = { x: p.poignet.x + 4, y: p.poignet.y + 6 };

  const forme: [XY, XY][] = [
    [p.hanche, p.genou],
    [p.genou, p.cheville],
    [p.cheville, p.pied],
    [p.epaule, p.coude],
    [p.coude, p.poignet],
    [p.hanche, p.epaule],
    [p.epaule, p.oreille],
  ];
  const trait = (a: XY, b: XY, couleur: string, epaisseur: number, cle: string, tirets = false) => (
    <Line
      key={cle}
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={couleur}
      strokeWidth={epaisseur}
      strokeLinecap="round"
      strokeDasharray={tirets ? '6 6' : undefined}
    />
  );
  const decor = (x1: number, y1: number, x2: number, y2: number, cle: string) =>
    trait({ x: x1, y: y1 }, { x: x2, y: y2 }, couleurs.bordure, 6, cle);

  return (
    <View style={styles.cadre} accessibilityRole="image" accessibilityLabel="Posture demandée">
      <Svg width="100%" height="100%" viewBox={`0 0 ${MASCOTTE.largeur} ${MASCOTTE.hauteur}`}>
        <Rect width={MASCOTTE.largeur} height={MASCOTTE.hauteur} fill={couleurs.vertFondPastille} />

        <Line x1={20} y1={282} x2={300} y2={282} stroke={couleurs.bordure} strokeWidth={3} />
        {decor(hx - 34, 108, hx - 34, 212, 'dossier')}
        {decor(hx - 34, 212, hx + 50, 212, 'assise')}
        {decor(hx + 8, 212, hx + 8, 282, 'pied-chaise')}
        <Rect x={268} y={100} width={18} height={62} rx={5} fill={couleurs.bordure} />
        {decor(236, 176, 310, 176, 'bureau')}
        {decor(296, 176, 296, 282, 'pied-bureau')}

        {forme.map(([a, b], i) => trait(a, b, couleurs.vertPale, 26, `forme-${i}`))}
        <Circle cx={tete.x} cy={tete.y} r={24} fill={couleurs.vertPale} />

        {pose.telephone > 0 ? (
          <G opacity={pose.telephone}>
            {trait(tete, telephone, EN_MOUVEMENT, 2, 'regard', true)}
            <Rect
              x={telephone.x - 7}
              y={telephone.y - 12}
              width={14}
              height={24}
              rx={3}
              fill="#334155"
              rotation={-30}
              origin={`${telephone.x}, ${telephone.y}`}
            />
          </G>
        ) : null}

        {trait(
          p.hanche,
          p.epaule,
          partie === 'tronc' ? EN_MOUVEMENT : couleurs.vert,
          5,
          'mesure-tronc',
        )}
        {trait(
          p.epaule,
          p.oreille,
          partie === 'cou' ? EN_MOUVEMENT : couleurs.vert,
          5,
          'mesure-cou',
        )}
        {[p.hanche, p.epaule, p.oreille].map((q, i) => (
          <Circle
            key={`point-${i}`}
            cx={q.x}
            cy={q.y}
            r={7}
            fill={couleurs.carte}
            stroke={couleurs.vertFonce}
            strokeWidth={3}
          />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  cadre: {
    width: '100%',
    aspectRatio: MASCOTTE.largeur / MASCOTTE.hauteur,
    borderRadius: rayons.icone,
    overflow: 'hidden',
  },
});
