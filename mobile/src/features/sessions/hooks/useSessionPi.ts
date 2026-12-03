import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { sessionsService } from '../services/sessions.service';
import type { AnalysisSession } from '../types/sessions.types';

const RELECTURE_MS = 15 * 1000;

type Etat =
  | { statut: 'lancement' }
  | { statut: 'erreur'; message: string }
  | { statut: 'ok'; session: AnalysisSession };

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Crée la session avec ce Pi et la lance ; supprimée si le lancement échoue. */
async function lancer(piId: string): Promise<AnalysisSession> {
  const creee = await sessionsService.create([piId]);
  try {
    return await sessionsService.start(creee.id);
  } catch (err) {
    await sessionsService.remove(creee.id).catch(() => undefined);
    throw err;
  }
}

/**
 * Session analysée par un Raspberry Pi : lancée à l'ouverture (ou rejointe
 * avec `sessionId`), puis relue toutes les 15 s, car elle peut aussi être
 * mise en pause ou arrêtée depuis le site.
 */
export function useSessionPi(piId: string, sessionId?: string) {
  const [etat, setEtat] = useState<Etat>({ statut: 'lancement' });
  const [occupe, setOccupe] = useState(false);
  const lance = useRef(false);

  useEffect(() => {
    // Une seule fois, même si l'effet est rejoué : sinon deux sessions.
    if (lance.current) return;
    lance.current = true;
    (sessionId ? sessionsService.get(sessionId) : lancer(piId)).then(
      (session) => setEtat({ statut: 'ok', session }),
      (err: unknown) => setEtat({ statut: 'erreur', message: message(err) }),
    );
  }, [piId, sessionId]);

  const id = etat.statut === 'ok' ? etat.session.id : null;
  const terminee = etat.statut === 'ok' && etat.session.status === 'ended';

  const recharger = useCallback(() => {
    if (!id) return;
    sessionsService.get(id).then(
      (session) => setEtat({ statut: 'ok', session }),
      () => undefined,
    );
  }, [id]);

  // Filet si le direct est coupé : il annonce déjà pauses et fin.
  useEffect(() => {
    if (terminee) return;
    const minuteur = setInterval(recharger, RELECTURE_MS);
    return () => clearInterval(minuteur);
  }, [recharger, terminee]);

  const agir = useCallback(
    async (action: (id: string) => Promise<AnalysisSession>) => {
      if (!id) return;
      setOccupe(true);
      try {
        setEtat({ statut: 'ok', session: await action(id) });
      } catch (err) {
        Alert.alert('Action impossible', message(err));
        // La session a pu changer ailleurs (arrêtée depuis le site…).
        recharger();
      } finally {
        setOccupe(false);
      }
    },
    [id, recharger],
  );

  return {
    etat,
    occupe,
    recharger,
    pause: () => agir(sessionsService.pause),
    reprendre: () => agir(sessionsService.resume),
    terminer: () => agir(sessionsService.stop),
  };
}
