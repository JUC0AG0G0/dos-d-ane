import { useLocalSearchParams } from 'expo-router';

import { EcranEnregistrement } from '@/features/sessions';

/** `sessionId` : enregistrement déjà lancé à rejoindre ; sans lui, préparation d'un nouveau. */
export default function Enregistrement() {
  const { sessionId } = useLocalSearchParams<{ sessionId?: string }>();
  return <EcranEnregistrement sessionId={sessionId} />;
}
