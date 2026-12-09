import { Injectable } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import type { AnalysisSessionStatus } from './dto/analysis-responses.dto.js';
import type {
  LiveStateDto,
  RecordingStepMessageDto,
} from './dto/device-messages.dto.js';
import type { PostureEventDto } from './dto/posture-results.dto.js';

/** Un Pi envoie au plus une image toutes les 2 s : plus souvent, les états sont ignorés. */
const MIN_INTERVAL_MS = 500;

export interface LiveState extends LiveStateDto {
  deviceId: string;
  /** Heure de réception par le serveur : à préférer à `at` (horloge du Pi) pour juger la fraîcheur. */
  receivedAt: Date;
}

/** Étape en cours d'un enregistrement, telle qu'envoyée par le Pi. */
export interface LiveStep extends RecordingStepMessageDto {
  deviceId: string;
}

/** Message relayé aux écrans qui suivent une session en direct (SSE). */
export type LiveMessage =
  | { type: 'state'; data: LiveState }
  /** Enregistrement : nouvelle étape (consigne, fin, consigne suivante). */
  | { type: 'step'; data: LiveStep }
  /** Début (endedAt null) ou fin d'une alerte, une seule fois même si le Pi la renvoie. */
  | { type: 'alert'; data: PostureEventDto }
  /** Statut de la session : à l'ouverture du flux, puis à chaque changement. */
  | { type: 'status'; data: { status: AnalysisSessionStatus | 'deleted' } }
  /** Rien d'autre à dire : garde la connexion ouverte. */
  | { type: 'ping'; data: '' };

/** Session arrêtée ou supprimée : plus rien n'arrivera, le flux se ferme. */
export const isFinal = (message: LiveMessage) =>
  message.type === 'status' &&
  (message.data.status === 'ended' || message.data.status === 'deleted');

/**
 * Dernier état en direct de chaque session en cours, et dernière étape de
 * chaque enregistrement, en mémoire seulement (jamais stockés, audit §7.2),
 * relayés aux écrans qui suivent la session.
 */
@Injectable()
export class LiveStates {
  private readonly bySession = new Map<string, LiveState>();
  private readonly stepBySession = new Map<string, LiveStep>();
  private readonly lastByDevice = new Map<string, number>();
  /** Un flux par session suivie, supprimé quand plus personne ne la suit. */
  private readonly feeds = new Map<string, Subject<LiveMessage>>();

  /** Garde l'état ; renvoie false s'il arrive trop tôt après le précédent du même appareil. */
  set(deviceId: string, state: LiveStateDto): boolean {
    const now = Date.now();
    if (now - (this.lastByDevice.get(deviceId) ?? 0) < MIN_INTERVAL_MS) {
      return false;
    }
    this.lastByDevice.set(deviceId, now);
    const live = { ...state, deviceId, receivedAt: new Date(now) };
    this.bySession.set(state.sessionId, live);
    this.publish(state.sessionId, { type: 'state', data: live });
    return true;
  }

  /** Garde la nouvelle étape d'un enregistrement et la relaie (une par étape : pas de limite). */
  setStep(deviceId: string, step: RecordingStepMessageDto) {
    const live = { ...step, deviceId };
    this.stepBySession.set(step.sessionId, live);
    this.publish(step.sessionId, { type: 'step', data: live });
  }

  /** Relaie un message à ceux qui suivent la session (personne : rien). */
  publish(sessionId: string, message: LiveMessage) {
    this.feeds.get(sessionId)?.next(message);
  }

  get(sessionId: string): LiveState | undefined {
    return this.bySession.get(sessionId);
  }

  /**
   * Suit une session : le dernier état connu et l'étape en cours tout de
   * suite, puis chaque nouveau.
   */
  watch(sessionId: string): Observable<LiveMessage> {
    return new Observable<LiveMessage>((subscriber) => {
      const last = this.bySession.get(sessionId);
      if (last) {
        subscriber.next({ type: 'state', data: last });
      }
      const step = this.stepBySession.get(sessionId);
      if (step) {
        subscriber.next({ type: 'step', data: step });
      }
      let feed = this.feeds.get(sessionId);
      if (!feed) {
        feed = new Subject<LiveMessage>();
        this.feeds.set(sessionId, feed);
      }
      const subscription = feed.subscribe(subscriber);
      return () => {
        subscription.unsubscribe();
        if (!feed.observed) {
          this.feeds.delete(sessionId);
        }
      };
    });
  }

  clear(sessionId: string) {
    this.bySession.delete(sessionId);
    this.stepBySession.delete(sessionId);
  }

  forgetDevice(deviceId: string) {
    this.lastByDevice.delete(deviceId);
  }
}
