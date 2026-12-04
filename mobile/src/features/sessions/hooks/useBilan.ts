import { useCallback, useEffect, useState } from 'react';

import { sessionsService } from '../services/sessions.service';
import type { PostureEvent, PostureSummary, AnalysisSession } from '../types/sessions.types';

/** Un résumé arrive toutes les 5 min : inutile de relire plus souvent. */
const RELECTURE_MS = 30 * 1000;
// Après l'arrêt, le Pi envoie son dernier résumé et ferme ses alertes :
// relire souvent un moment, sinon le bilan reste incomplet.
const APRES_ARRET_MS = 30 * 1000;
const RELECTURE_APRES_ARRET_MS = 3000;

/**
 * Résumés (toutes les 5 min) et alertes enregistrées d'une session sur un Pi :
 * relus toutes les 30 s pendant la session, toutes les 3 s juste après l'arrêt.
 * `resumes` null tant que le premier chargement n'est pas fini.
 */
export function useBilan(session: AnalysisSession | null) {
  const [resumes, setResumes] = useState<PostureSummary[] | null>(null);
  const [alertes, setAlertes] = useState<PostureEvent[]>([]);
  const [erreur, setErreur] = useState(false);
  const id = session?.id ?? null;
  const statut = session?.status;
  const finA = session?.endedAt ? Date.parse(session.endedAt) : null;

  const charger = useCallback(() => {
    if (!id) return;
    Promise.all([sessionsService.summaries(id), sessionsService.events(id)]).then(
      ([r, a]) => {
        setResumes(r);
        setAlertes(a);
        setErreur(false);
      },
      () => setErreur(true),
    );
  }, [id]);

  useEffect(charger, [charger]);

  useEffect(() => {
    if (statut !== 'running') return;
    const minuteur = setInterval(charger, RELECTURE_MS);
    return () => clearInterval(minuteur);
  }, [charger, statut]);

  // Après l'arrêt : seulement pendant les 30 s qui suivent (pas en rejoignant plus tard).
  useEffect(() => {
    if (finA === null) return;
    const reste = APRES_ARRET_MS - (Date.now() - finA);
    if (reste <= 0) return;
    const minuteur = setInterval(charger, RELECTURE_APRES_ARRET_MS);
    const fin = setTimeout(() => clearInterval(minuteur), reste);
    return () => {
      clearInterval(minuteur);
      clearTimeout(fin);
    };
  }, [charger, finA]);

  return { resumes, alertes, erreur };
}
