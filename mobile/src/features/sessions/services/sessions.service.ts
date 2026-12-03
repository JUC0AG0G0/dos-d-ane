import { http } from '@/services/http';

import type {
  Device,
  PostureEvent,
  PostureSummary,
  SessionDetail,
  SessionSummary,
} from '../types/sessions.types';
import { SESSIONS_ROUTES as R } from './sessions.routes';

/** Sessions sur un Raspberry Pi : le serveur prévient le Pi à chaque changement. */
export const sessionsService = {
  /** Appareils du compte, ce téléphone compris. */
  devices: () => http.get<Device[]>(R.userDevices),
  /** Sessions terminées du compte, la plus récente en premier. */
  ended: (limit: number) => http.get<SessionSummary[]>(R.sessionsParStatut('ended', limit)),
  get: (id: string) => http.get<SessionDetail>(R.session(id)),
  /** Nouvelle session en préparation, avec ses appareils. */
  create: (deviceIds: string[]) => http.post<SessionDetail>(R.sessions, { deviceIds }),
  start: (id: string) => http.post<SessionDetail>(R.start(id)),
  pause: (id: string) => http.post<SessionDetail>(R.pause(id)),
  resume: (id: string) => http.post<SessionDetail>(R.resume(id)),
  stop: (id: string) => http.post<SessionDetail>(R.stop(id)),
  remove: (id: string) => http.delete<void>(R.session(id)),
  /** Flux en direct : jusqu'à la fin de la session, une coupure ou signal.abort(). */
  live: (id: string, surEvenement: (event: string, data: string) => void, signal: AbortSignal) =>
    http.events(R.live(id), surEvenement, signal),
  /** Alertes des Pi de la session, dans l'ordre. */
  events: (id: string) => http.get<PostureEvent[]>(R.events(id)),
  /** Résumés (toutes les 5 min) des Pi de la session, dans l'ordre. */
  summaries: (id: string) => http.get<PostureSummary[]>(R.summaries(id)),
};
