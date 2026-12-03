import { fetch as fetchExpo } from 'expo/fetch';

import { env } from '@/config/env';
import { jetonActuel, signalerSessionExpiree } from '@/store/auth.store';

import { decouperSse } from './sse';

export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown) {
    super(messageDe(body) ?? `L'API a répondu ${status}`);
    this.status = status;
    this.body = body;
  }
}

/**
 * Message lisible d'une réponse d'erreur NestJS : `message` est une chaîne,
 * ou une liste quand la validation des champs échoue (on garde la première).
 */
function messageDe(body: unknown): string | null {
  const message = (body as { message?: unknown } | null)?.message;
  if (typeof message === 'string') return message;
  if (Array.isArray(message) && typeof message[0] === 'string') return message[0];
  return null;
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/**
 * Appelle l'API et renvoie son JSON (undefined pour une réponse vide).
 * Ajoute le jeton de session ; un 401 ferme la session locale.
 */
export async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const token = jetonActuel();
  const response = await fetch(`${env.apiUrl}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const text = await response.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  if (!response.ok) {
    if (response.status === 401 && token) signalerSessionExpiree();
    throw new ApiError(response.status, data);
  }
  return data as T;
}

/**
 * Adresse et en-têtes d'un fichier de l'API, pour un composant qui le charge
 * lui-même (Image, vidéo) sans passer par `request` : il faut lui donner le jeton.
 */
export function sourceApi(path: string): { uri: string; headers: Record<string, string> } {
  const token = jetonActuel();
  return {
    uri: `${env.apiUrl}${path}`,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  };
}

/**
 * Suit un flux Server-Sent Events jusqu'à sa fermeture ou `signal.abort()`.
 * Le fetch de React Native ne lit pas une réponse au fil de l'eau : celui
 * d'Expo, oui.
 */
async function events(
  path: string,
  surEvenement: (event: string, data: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const token = jetonActuel();
  const response = await fetchExpo(`${env.apiUrl}${path}`, {
    headers: {
      Accept: 'text/event-stream',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    signal,
  });
  if (!response.ok || !response.body) {
    if (response.status === 401 && token) signalerSessionExpiree();
    throw new ApiError(response.status, undefined);
  }
  const lecteur = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let reste = '';
  for (;;) {
    const { value, done } = await lecteur.read();
    if (done) return;
    const decoupe = decouperSse(reste + value);
    reste = decoupe.reste;
    for (const message of decoupe.messages) surEvenement(message.event, message.data);
  }
}

export const http = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  delete: <T>(path: string) => request<T>('DELETE', path),
  events,
};
