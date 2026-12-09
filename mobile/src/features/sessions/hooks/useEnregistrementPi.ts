import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { sessionsService } from '../services/sessions.service';
import type { AnalysisSession } from '../types/sessions.types';

/** Nombre d'images reçues relu toutes les 5 s pendant l'enregistrement. */
const RELECTURE_MS = 5 * 1000;
/** Après la fin, la file d'envoi du Pi peut encore avoir des images en retard. */
const APRES_FIN_MS = 60 * 1000;

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * Session d'enregistrement sur un Raspberry Pi : créée et lancée par
 * `demarrer` (après l'accord), ou rejointe avec `sessionId` ; puis relue pour
 * suivre le nombre d'images reçues et la fin annoncée par le Pi.
 */
export function useEnregistrementPi(sessionId?: string) {
  const [session, setSession] = useState<AnalysisSession | null>(null);
  const [chargement, setChargement] = useState(!!sessionId);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    sessionsService
      .get(sessionId)
      .then(setSession, (err: unknown) => setErreur(message(err)))
      .finally(() => setChargement(false));
  }, [sessionId]);

  const id = session?.id ?? null;
  const statut = session?.status ?? null;
  const finLe = session?.endedAt ?? null;

  const recharger = useCallback(() => {
    if (!id) return;
    sessionsService.get(id).then(setSession, () => undefined);
  }, [id]);

  useEffect(() => {
    if (!id || statut === 'setup') return;
    const reste = finLe ? APRES_FIN_MS - (Date.now() - Date.parse(finLe)) : Infinity;
    if (reste <= 0) return;
    const minuteur = setInterval(recharger, RELECTURE_MS);
    const arret = Number.isFinite(reste) ? setTimeout(() => clearInterval(minuteur), reste) : null;
    return () => {
      clearInterval(minuteur);
      if (arret) clearTimeout(arret);
    };
  }, [id, statut, finLe, recharger]);

  const agir = useCallback(async (action: () => Promise<AnalysisSession | void>) => {
    setOccupe(true);
    try {
      const resultat = await action();
      if (resultat) setSession(resultat);
      return true;
    } catch (err) {
      Alert.alert('Action impossible', message(err));
      return false;
    } finally {
      setOccupe(false);
    }
  }, []);

  /** Crée l'enregistrement avec ce Pi et le lance ; supprimé si le lancement échoue. */
  const demarrer = (piId: string) =>
    agir(async () => {
      const creee = await sessionsService.createRecording(piId);
      try {
        return await sessionsService.start(creee.id);
      } catch (err) {
        await sessionsService.remove(creee.id).catch(() => undefined);
        throw err;
      }
    });

  return {
    session,
    chargement,
    erreur,
    occupe,
    recharger,
    demarrer,
    arreter: () => (id ? agir(() => sessionsService.stop(id)) : Promise.resolve(false)),
    supprimer: () => (id ? agir(() => sessionsService.remove(id)) : Promise.resolve(false)),
  };
}
