import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

import { couleurs, couleursNiveau, rayons } from '@/styles/theme';

import { MASCOTTE, silhouette } from '../captures';
import { PastilleAngle } from './PastilleAngle';

type XY = { x: number; y: number };
type NiveauCouleur = keyof typeof couleursNiveau;

/**
 * Mascotte assise à son bureau (comme la maquette de l'écran de session), dans
 * la posture donnée par deux angles : `tronc` (0 = droit, positif = penché en
 * avant, négatif = avachi) et `cou` (90 = oreille au-dessus de l'épaule, moins
 * = tête en avant). Seuls l'oreille, l'épaule et la hanche sont marquées,
 * reliées par le cou et le tronc dans la couleur de leur niveau ; le reste du
 * corps n'est qu'une forme. Sert aux captures du téléphone et au direct d'un
 * Raspberry Pi (qui n'envoie que ses angles).
 */
export function Mascotte({
  tronc,
  cou,
  niveauTronc,
  niveauCou,
}: {
  tronc: number;
  cou: number;
  niveauTronc: NiveauCouleur;
  niveauCou: NiveauCouleur;
}) {
  const p = silhouette(tronc, cou);
  const hx = p.hanche.x;

  const forme: [XY, XY][] = [
    [p.hanche, p.genou],
    [p.genou, p.cheville],
    [p.cheville, p.pied],
    [p.epaule, p.coude],
    [p.coude, p.poignet],
    [p.hanche, p.epaule],
    [p.epaule, p.oreille],
  ];
  const mesures: [XY, XY, string][] = [
    [p.hanche, p.epaule, couleursNiveau[niveauTronc]],
    [p.epaule, p.oreille, couleursNiveau[niveauCou]],
  ];
  const trait = (a: XY, b: XY, couleur: string, epaisseur: number, cle: string) => (
    <Line
      key={cle}
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={couleur}
      strokeWidth={epaisseur}
      strokeLinecap="round"
    />
  );
  const decor = (x1: number, y1: number, x2: number, y2: number, cle: string) =>
    trait({ x: x1, y: y1 }, { x: x2, y: y2 }, couleurs.bordure, 6, cle);

  return (
    <View style={styles.cadre}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${MASCOTTE.largeur} ${MASCOTTE.hauteur}`}>
        <Rect width={MASCOTTE.largeur} height={MASCOTTE.hauteur} fill={couleurs.vertFondPastille} />

        <Line x1={20} y1={282} x2={300} y2={282} stroke={couleurs.bordure} strokeWidth={3} />
        {decor(hx - 34, 108, hx - 34, 212, 'dossier')}
        {decor(hx - 34, 212, hx + 50, 212, 'assise')}
        {decor(hx + 8, 212, hx + 8, 282, 'pied-chaise')}
        <Rect x={268} y={100} width={18} height={62} rx={5} fill={couleurs.bordure} />
        {decor(236, 176, 310, 176, 'bureau')}
        {decor(296, 176, 296, 282, 'pied-bureau')}

        <Line
          x1={hx}
          y1={p.hanche.y}
          x2={hx}
          y2={p.hanche.y - 120}
          stroke={couleurs.vert}
          strokeWidth={2}
          strokeDasharray="6 6"
        />

        {forme.map(([a, b], i) => trait(a, b, couleurs.vertPale, 26, `forme-${i}`))}
        <Circle cx={p.oreille.x + 4} cy={p.oreille.y - 4} r={24} fill={couleurs.vertPale} />

        {mesures.map(([a, b, couleur], i) => trait(a, b, couleur, 5, `mesure-${i}`))}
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

      <View style={styles.pastilles} pointerEvents="none">
        <PastilleAngle libelle="Cou" angle={cou} niveau={niveauCou} />
        <PastilleAngle libelle="Tronc" angle={Math.abs(tronc)} niveau={niveauTronc} />
      </View>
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
  pastilles: { position: 'absolute', top: 10, left: 10, gap: 8, alignItems: 'flex-start' },
});
