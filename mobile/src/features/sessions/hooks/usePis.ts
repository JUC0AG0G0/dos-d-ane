import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { useChargement } from '@/hooks/useChargement';

import { pisDuCompte } from '../raspberry';
import { sessionsService } from '../services/sessions.service';

const RELECTURE_MS = 15 * 1000;

const chargerPis = () => sessionsService.devices().then(pisDuCompte);

/**
 * Raspberry Pi du compte, relus toutes les 15 s tant que l'écran est visible :
 * un Pi qui s'allume ou se coupe change d'état sans quitter l'écran.
 */
export function usePis() {
  const [etat, recharger] = useChargement(chargerPis);

  useFocusEffect(
    useCallback(() => {
      const id = setInterval(recharger, RELECTURE_MS);
      return () => clearInterval(id);
    }, [recharger]),
  );

  return etat;
}
