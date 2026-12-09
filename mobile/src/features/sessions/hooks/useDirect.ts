import { useEffect, useRef, useState } from 'react';

import { ApiError } from '@/services/http';

import { fusionnerAlertes } from '../bilan';
import { sessionsService } from '../services/sessions.service';
import type { LiveState, LiveStatus, LiveStep, PostureEvent } from '../types/sessions.types';

const ATTENTE_MIN_MS = 1000;
const ATTENTE_MAX_MS = 30 * 1000;

/**
 * Suit une session sur un Pi en direct (flux /live) : dernier état du Pi,
 * alertes, et étape en cours d'un enregistrement. Se reconnecte seul après une coupure (1 s, puis doublé jusqu'à
 * 30 s) ; à chaque connexion, relit les alertes enregistrées, car le flux ne
 * rejoue pas celles passées pendant la coupure. `surStatut` : pause, reprise
 * ou fin annoncées par le serveur (depuis ce téléphone ou le site).
 */
export function useDirect(
  sessionId: string | null,
  actif: boolean,
  surStatut: (statut: LiveStatus) => void,
) {
  const [etat, setEtat] = useState<LiveState | null>(null);
  const [alertes, setAlertes] = useState<PostureEvent[]>([]);
  const [etape, setEtape] = useState<LiveStep | null>(null);
  const [connecte, setConnecte] = useState(false);
  const rappel = useRef(surStatut);
  useEffect(() => {
    rappel.current = surStatut;
  });

  useEffect(() => {
    if (!sessionId || !actif) return;
    const controleur = new AbortController();
    let finie = false;
    let attente = ATTENTE_MIN_MS;

    const relireAlertes = () =>
      sessionsService.events(sessionId).then(
        (enregistrees) => {
          if (!controleur.signal.aborted)
            setAlertes((recues) => fusionnerAlertes(enregistrees, recues));
        },
        () => undefined,
      );

    const surEvenement = (event: string, data: string) => {
      setConnecte(true);
      attente = ATTENTE_MIN_MS;
      if (event === 'status') {
        // Envoyé à chaque ouverture : la connexion est (re)faite.
        const statut = (JSON.parse(data) as { status: LiveStatus }).status;
        // En pause, le Pi éteint sa webcam : son dernier état n'est plus vrai.
        if (statut !== 'running') setEtat(null);
        finie = statut === 'ended' || statut === 'deleted';
        if (finie) setEtape(null);
        void relireAlertes();
        rappel.current(statut);
      } else if (event === 'state') {
        setEtat(JSON.parse(data) as LiveState);
      } else if (event === 'alert') {
        const alerte = JSON.parse(data) as PostureEvent;
        setAlertes((toutes) => fusionnerAlertes(toutes, [alerte]));
      } else if (event === 'step') {
        setEtape(JSON.parse(data) as LiveStep);
      }
    };

    const suivre = async () => {
      while (!controleur.signal.aborted && !finie) {
        try {
          await sessionsService.live(sessionId, surEvenement, controleur.signal);
        } catch (err) {
          if (controleur.signal.aborted) return;
          // Refus du serveur (401, 403, 404) : réessayer ne changerait rien.
          if (err instanceof ApiError && err.status < 500) return;
        }
        setConnecte(false);
        if (finie || controleur.signal.aborted) return;
        await new Promise((fin) => setTimeout(fin, attente));
        attente = Math.min(attente * 2, ATTENTE_MAX_MS);
      }
    };
    void suivre();
    return () => controleur.abort();
  }, [sessionId, actif]);

  return { etat, alertes, etape, connecte };
}
