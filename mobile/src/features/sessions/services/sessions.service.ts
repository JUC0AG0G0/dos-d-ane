import { http } from '@/services/http';

import type {
  AnalysisSession,
  Capture,
  CaptureInput,
  CapturePage,
  Device,
  PostureEvent,
  PostureSummary,
  SessionSummary,
} from '../types/sessions.types';
import { SESSIONS_ROUTES as R } from './sessions.routes';

export const sessionsService = {
  /**
   * Session en préparation. Sans `deviceIds`, le serveur y met l'appareil qui
   * fait la requête (ce téléphone) ; avec, ces appareils (un Raspberry Pi).
   */
  create: (deviceIds?: string[]) =>
    http.post<AnalysisSession>(R.sessions, deviceIds ? { deviceIds } : {}),
  /** Session d'enregistrement avec un seul Raspberry Pi, après l'accord du volontaire. */
  createRecording: (piId: string) =>
    http.post<AnalysisSession>(R.sessions, {
      deviceIds: [piId],
      kind: 'recording',
      recordingConsent: true,
    }),
  /** Sessions terminées du compte, la plus récente en premier. */
  ended: (limit: number) => http.get<SessionSummary[]>(R.sessionsParStatut('ended', limit)),
  get: (id: string) => http.get<AnalysisSession>(R.session(id)),
  start: (id: string) => http.post<AnalysisSession>(R.start(id)),
  pause: (id: string) => http.post<AnalysisSession>(R.pause(id)),
  resume: (id: string) => http.post<AnalysisSession>(R.resume(id)),
  stop: (id: string) => http.post<AnalysisSession>(R.stop(id)),
  remove: (id: string) => http.delete<void>(R.session(id)),
  /** Flux en direct (Raspberry Pi) : jusqu'à la fin de la session, une coupure ou signal.abort(). */
  live: (id: string, surEvenement: (event: string, data: string) => void, signal: AbortSignal) =>
    http.events(R.live(id), surEvenement, signal),
  /** Alertes des Raspberry Pi de la session, dans l'ordre. */
  events: (id: string) => http.get<PostureEvent[]>(R.events(id)),
  /** Résumés (toutes les 5 min) des Raspberry Pi de la session, dans l'ordre. */
  summaries: (id: string) => http.get<PostureSummary[]>(R.summaries(id)),
  addCapture: (id: string, capture: CaptureInput) => http.post<unknown>(R.captures(id), capture),
  /** Captures de la session, de la plus ancienne à la plus récente, par pages de 50. */
  captures: (id: string, curseur?: string) => http.get<CapturePage>(R.captures(id, curseur)),
  capture: (id: string) => http.get<Capture>(R.capture(id)),
  /** Appareils du compte, ce téléphone compris. */
  devices: () => http.get<Device[]>(R.devices),
};
