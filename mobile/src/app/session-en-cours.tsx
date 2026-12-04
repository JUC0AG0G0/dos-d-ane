import { useLocalSearchParams } from 'expo-router';

import { lireModele } from '@/features/analysis';
import { EcranSessionEnCours } from '@/features/sessions';

export default function SessionEnCours() {
  const { modele } = useLocalSearchParams<{ modele?: string }>();
  return <EcranSessionEnCours modele={lireModele(modele)} />;
}
