import { StyleSheet, View } from 'react-native';

import { angleCou, angleTronc, classer, CONFIG } from '@/features/analysis';

import { lirePose } from '../captures';
import type { Capture } from '../types/sessions.types';
import { Mascotte } from './Mascotte';
import { SqueletteCapture } from './SqueletteCapture';

/**
 * Mascotte qui reprend la posture d'une capture : cou et tronc calculés depuis
 * l'oreille, l'épaule et la hanche, colorés selon les seuils de l'app. Sans
 * ces 3 points, on revient au squelette brut.
 */
export function MascotteCapture({ capture }: { capture: Capture }) {
  const pose = lirePose(capture.keypoints);
  if (!pose) {
    return (
      <View style={styles.squelette}>
        <SqueletteCapture capture={capture} />
      </View>
    );
  }

  const { oreille, epaule, hanche, sens } = pose;
  const cou = angleCou(epaule, oreille, sens);
  const tronc = angleTronc(epaule, hanche);
  const troncSigne = (epaule.x - hanche.x) * sens >= 0 ? tronc : -tronc;
  return (
    <Mascotte
      tronc={troncSigne}
      cou={cou}
      niveauTronc={classer(tronc, CONFIG.tronc)}
      niveauCou={classer(cou, CONFIG.cou)}
    />
  );
}

const styles = StyleSheet.create({
  squelette: { width: '70%', alignSelf: 'center' },
});
