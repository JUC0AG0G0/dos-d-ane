import { useLocalSearchParams } from 'expo-router';

import { EcranSessionPi } from '@/features/sessions';

/** `sessionId` : session déjà lancée à rejoindre ; sans lui, une nouvelle est lancée. */
export default function SessionPi() {
  const { piId, nom, sessionId } = useLocalSearchParams<{
    piId: string;
    nom: string;
    sessionId?: string;
  }>();
  return <EcranSessionPi piId={piId} nom={nom} sessionId={sessionId} />;
}
