/**
 * Appareil d'une participation visible par son utilisateur. Seule la
 * suppression du compte le met à null, en même temps que la session : une
 * participation détachée n'est jamais renvoyée à un utilisateur.
 */
export function attached<T>(device: T | null): T {
  if (device === null) {
    throw new Error('Participation détachée de son appareil');
  }
  return device;
}
