export interface MessageSse {
  event: string;
  data: string;
}

/**
 * Découpe le texte reçu d'un flux Server-Sent Events en messages complets.
 * Un message finit par une ligne vide ; `reste` est le début du suivant,
 * coupé entre deux morceaux, à placer devant le prochain morceau reçu.
 */
export function decouperSse(texte: string): { messages: MessageSse[]; reste: string } {
  const blocs = texte.replace(/\r/g, '').split('\n\n');
  const reste = blocs.pop() ?? '';
  const messages: MessageSse[] = [];
  for (const bloc of blocs) {
    let event = 'message';
    const data: string[] = [];
    for (const ligne of bloc.split('\n')) {
      if (ligne.startsWith('event:')) event = ligne.slice(6).trim();
      else if (ligne.startsWith('data:')) data.push(ligne.slice(5).trimStart());
    }
    if (data.length > 0) messages.push({ event, data: data.join('\n') });
  }
  return { messages, reste };
}
