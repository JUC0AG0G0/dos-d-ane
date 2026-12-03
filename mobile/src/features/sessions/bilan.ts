import type { LiveColor, PostureEvent, PostureSummary } from './types/sessions.types';

export interface TotauxPosture {
  /** Secondes passées dans chaque état. */
  secondes: Record<LiveColor, number>;
  total: number;
  /** % du temps suivi (vert, orange, rouge) en bonne posture ; null si rien n'a été suivi. */
  score: number | null;
}

/**
 * Bilan de plusieurs résumés, calculé comme le site (postureTotals). Le score
 * d'un résumé est le temps en bonne posture sur son temps suivi : le score
 * d'ensemble est leur moyenne pondérée par le temps suivi (une période presque
 * vide ne pèse presque rien).
 */
export function totauxPosture(resumes: PostureSummary[]): TotauxPosture {
  const secondes = { green: 0, orange: 0, red: 0, ignored: 0, absent: 0 };
  let bon = 0;
  let suivi = 0;
  for (const r of resumes) {
    secondes.green += r.secondsGreen;
    secondes.orange += r.secondsOrange;
    secondes.red += r.secondsRed;
    secondes.ignored += r.secondsIgnored;
    secondes.absent += r.secondsAbsent;
    const temps = r.secondsGreen + r.secondsOrange + r.secondsRed;
    if (r.score !== null && temps > 0) {
      bon += (r.score / 100) * temps;
      suivi += temps;
    }
  }
  const total = Object.values(secondes).reduce((somme, s) => somme + s, 0);
  return { secondes, total, score: suivi ? Math.round((100 * bon) / suivi) : null };
}

/**
 * Alertes de deux sources (enregistrées, reçues en direct), la plus récente
 * en premier. La fin d'une alerte remplace son début (même id), jamais
 * l'inverse : un début reçu en retard n'efface pas une alerte finie.
 */
export function fusionnerAlertes(...sources: PostureEvent[][]): PostureEvent[] {
  const parId = new Map<string, PostureEvent>();
  for (const alerte of sources.flat()) {
    if (!parId.get(alerte.id)?.endedAt) parId.set(alerte.id, alerte);
  }
  return [...parId.values()].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}

/** « moins d'une minute », « 25 min », « 1 h 05 min ». */
export function dureeLisible(secondes: number): string {
  const minutes = Math.floor(secondes / 60);
  if (minutes < 1) return 'moins d’une minute';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${String(m).padStart(2, '0')} min` : `${h} h`;
}
