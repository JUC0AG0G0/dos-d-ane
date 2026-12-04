import {countVisible} from './pose/landmarks.js';

// Résumé de posture toutes les 5 min, au format de POST /analysis-sessions/:id/summaries.
// Même calcul que le Raspberry Pi (edge/posture/score.py) : score = part du
// temps en vert parmi le temps où la posture a pu être jugée.
export const SUMMARY_PERIOD_MS = 5 * 60 * 1000;
// Sans image pendant plus de 2 s, le temps écoulé compte comme absent.
export const ABSENCE_GAP_MS = 2000;

const COLORS = ['green', 'orange', 'red', 'ignored', 'absent'];
const empty = () => Object.fromEntries(COLORS.map(color => [color, 0]));

export function colorFor(assessment) {
  if (!assessment) return 'absent';
  if (assessment.state === 'good') return 'green';
  if (assessment.state === 'warning') return 'orange';
  if (assessment.state === 'bad') return 'red';
  // Quelqu'un est là mais la posture ne peut pas être jugée (cadrage).
  return countVisible(assessment.landmarks) >= 3 ? 'ignored' : 'absent';
}

export function scoreOf(ms) {
  const judged = ms.green + ms.orange + ms.red;
  return judged > 0 ? Math.round((100 * ms.green) / judged) : null;
}

export function createSessionRecorder({
  periodMs = SUMMARY_PERIOD_MS,
  gapMs = ABSENCE_GAP_MS,
  tag = Date.now().toString(36),
} = {}) {
  let periodStart = null;
  let last = null;
  let ms = empty();
  let count = 0;

  function extendAbsence(now) {
    if (last !== null && now - last > gapMs) {
      ms.absent += now - last;
      last = now;
    }
  }

  function summary(now) {
    const total = COLORS.reduce((sum, color) => sum + ms[color], 0);
    const result = total < 1000 ? null : {
      clientId: `res_${tag}_${++count}`,
      periodStart: new Date(periodStart).toISOString(),
      periodEnd: new Date(now).toISOString(),
      score: scoreOf(ms),
      secondsGreen: Math.round(ms.green / 1000),
      secondsOrange: Math.round(ms.orange / 1000),
      secondsRed: Math.round(ms.red / 1000),
      secondsIgnored: Math.round(ms.ignored / 1000),
      secondsAbsent: Math.round(ms.absent / 1000),
    };
    ms = empty();
    periodStart = now;
    last = now;
    return result;
  }

  return {
    /** Une image analysée : le temps depuis la précédente prend sa couleur. */
    observe(color, now) {
      if (periodStart === null) {
        periodStart = now;
        last = now;
        return;
      }
      const elapsed = now - last;
      if (elapsed > 0) ms[elapsed > gapMs ? 'absent' : color] += elapsed;
      last = now;
    },
    /** Renvoie le résumé de la période quand elle a duré 5 min, sinon null. */
    tick(now) {
      if (periodStart === null) return null;
      extendAbsence(now);
      return now - periodStart >= periodMs ? summary(now) : null;
    },
    /** Pause ou fin : résumé de la période entamée (null si presque vide). */
    flush(now) {
      if (periodStart === null) return null;
      extendAbsence(now);
      const result = summary(now);
      periodStart = null;
      last = null;
      return result;
    },
    /** Score de la période en cours, pour l'affichage. */
    peek() {
      return scoreOf(ms);
    },
  };
}
