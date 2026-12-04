import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { lireModele, MODELE_PAR_DEFAUT, type Modele } from '@/features/analysis';

const CLE = 'dosdane.modele';

/** Modèle d'IA choisi pour les sessions, retenu sur ce téléphone. */
export function useModeleChoisi() {
  const [modele, setModele] = useState<Modele>(MODELE_PAR_DEFAUT);

  useEffect(() => {
    AsyncStorage.getItem(CLE)
      .then((valeur) => setModele(lireModele(valeur)))
      .catch(() => undefined);
  }, []);

  const choisir = useCallback((choix: Modele) => {
    setModele(choix);
    AsyncStorage.setItem(CLE, choix).catch(() => undefined);
  }, []);

  return [modele, choisir] as const;
}
