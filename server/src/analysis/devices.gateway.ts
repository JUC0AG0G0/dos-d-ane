import type { IncomingMessage } from 'node:http';
import { Logger, type OnModuleDestroy, UseFilters } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WsException,
} from '@nestjs/websockets';
import { WebSocket, type WebSocketServer } from 'ws';
import type { AuthenticatedSocket } from '../auth/auth.guard.js';
import { AuthService } from '../auth/auth.service.js';
import { DeviceAllowed } from '../auth/decorators.js';
import { DeviceType, SessionKind } from '../entities/index.js';
import { AnalysisService } from './analysis.service.js';
import {
  DeviceConnections,
  REPLACED_CLOSE_CODE,
} from './device-connections.js';
import {
  LiveStateDto,
  RecordingEndMessageDto,
  RecordingStepMessageDto,
} from './dto/device-messages.dto.js';
import { LiveStates } from './live-states.js';
import { WsValidationFilter } from './ws-validation.filter.js';

/** Codes de fermeture (la plage 4000–4999 est réservée aux applications). */
export const CloseCode = {
  /** Jeton absent, invalide ou expiré : refaire un login avant de revenir. */
  Unauthorized: 4401,
  /** Session ouverte depuis un appareil qui n'est pas un Raspberry Pi. */
  Forbidden: 4403,
  /** Le même appareil s'est reconnecté ailleurs : cette connexion est fermée. */
  Replaced: REPLACED_CLOSE_CODE,
  /** Erreur du serveur (base injoignable…) : réessayer plus tard. */
  InternalError: 1011,
} as const;

/**
 * Ping du serveur à chaque connexion (le Pi répond `pong` tout seul) : sans
 * réponse au ping précédent, la connexion est coupée. Un Pi débranché sans
 * fermer sa connexion passe ainsi hors ligne en 30 à 60 s.
 */
const HEARTBEAT_MS = 30_000;

type DeviceSocket = AuthenticatedSocket & {
  deviceId?: string;
  /** A répondu au dernier ping. */
  alive?: boolean;
};

/**
 * Connexion WebSocket ouverte par le Raspberry Pi (audit §7.2) : commandes
 * serveur → Pi et état en direct Pi → serveur.
 *
 * Le jeton (`Authorization: Bearer <JWT>` d'un login raspberry) est vérifié
 * une seule fois, à l'ouverture ; jamais dans l'URL, qui finit dans les logs.
 * Tant que la vérification n'est pas finie, le guard global refuse les messages ;
 * le message `ready` dit au Pi qu'elle est finie, et quelle session il doit
 * analyser : un Pi déconnecté pendant un start ou un stop se remet à jour ainsi.
 */
@WebSocketGateway({
  // Le préfixe global `api` ne s'applique pas aux WebSockets.
  path: '/api/devices/ws',
  // Un message d'état fait moins de 1 Ko : au-delà, la connexion est coupée.
  maxPayload: 16 * 1024,
})
@UseFilters(WsValidationFilter)
// Toute la passerelle est faite pour le Pi : ouverte aux sessions d'appareil.
@DeviceAllowed()
export class DevicesGateway
  implements
    OnGatewayInit,
    OnGatewayConnection,
    OnGatewayDisconnect,
    OnModuleDestroy
{
  private readonly logger = new Logger(DevicesGateway.name);
  private heartbeat?: NodeJS.Timeout;

  constructor(
    private readonly auth: AuthService,
    private readonly analysis: AnalysisService,
    private readonly connections: DeviceConnections,
    private readonly liveStates: LiveStates,
  ) {}

  afterInit(server: WebSocketServer) {
    this.heartbeat = setInterval(() => {
      for (const client of server.clients as Set<DeviceSocket>) {
        if (client.alive === false) {
          // Pas de pong : fermée sans attendre, handleDisconnect suit.
          this.logger.warn(`Sans réponse au ping : ${client.deviceId ?? '?'}`);
          client.terminate();
          continue;
        }
        client.alive = false;
        client.ping();
      }
    }, HEARTBEAT_MS);
  }

  onModuleDestroy() {
    clearInterval(this.heartbeat);
  }

  async handleConnection(client: DeviceSocket, request: IncomingMessage) {
    client.alive = true;
    client.on('pong', () => {
      client.alive = true;
      // Connecté = session active : sans ça, elle expire au bout d'1 h sans requête.
      if (client.auth) {
        this.auth
          .extendSession(client.auth.sessionId)
          .catch((err: unknown) =>
            this.logger.error('Échec de la prolongation de session', err),
          );
      }
    });
    // Une promesse rejetée ici arrêterait le serveur : tout passe par le catch.
    try {
      const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
      const auth =
        scheme === 'Bearer' && token
          ? await this.auth.authenticate(token)
          : null;
      if (!auth) {
        this.logger.warn('Connexion refusée : jeton absent ou invalide');
        client.close(CloseCode.Unauthorized, 'Connexion requise');
        return;
      }
      const device = await this.auth.sessionDevice(auth.sessionId);
      if (device.type !== DeviceType.Raspberry) {
        this.logger.warn(`Connexion refusée : appareil ${device.type}`);
        client.close(CloseCode.Forbidden, 'Réservé aux Raspberry Pi');
        return;
      }
      client.auth = auth;
      client.deviceId = device.id;
      // Enregistrée avant de lire la session : un start ou un stop arrivé
      // entre-temps est gardé et envoyé juste après `ready`.
      this.connections.add(device.id, client);
      const session = await this.analysis.runningSession(device.id);
      if (client.readyState !== WebSocket.OPEN) {
        // Fermée pendant la vérification : handleDisconnect est déjà passé.
        this.connections.remove(device.id, client);
        return;
      }
      this.connections.ready(device.id, client, {
        deviceId: device.id,
        sessionId: session?.id ?? null,
        kind: session?.kind ?? null,
      });
      this.logger.log(
        `Appareil connecté : ${device.id} (session ${session ? `${session.id}, ${session.kind}` : 'aucune'})`,
      );
    } catch (err) {
      this.logger.error('Échec de la vérification de connexion', err);
      client.close(CloseCode.InternalError, 'Erreur du serveur');
    }
  }

  handleDisconnect(client: DeviceSocket) {
    if (client.deviceId) {
      this.connections.remove(client.deviceId, client);
      this.liveStates.forgetDevice(client.deviceId);
      this.logger.log(`Appareil déconnecté : ${client.deviceId}`);
    }
  }

  /**
   * État en direct d'une image (contrat §3). Validé par LiveStateDto : tout
   * champ inconnu (points du corps…) fait refuser le message. Accepté
   * seulement pour la session en cours de cet appareil.
   */
  @SubscribeMessage('state')
  async state(
    @ConnectedSocket() client: DeviceSocket,
    @MessageBody() state: LiveStateDto,
  ) {
    const deviceId = client.deviceId!;
    const running = await this.analysis.runningSession(deviceId);
    if (running?.id !== state.sessionId) {
      throw new WsException('Session pas en cours pour cet appareil');
    }
    this.liveStates.set(deviceId, state);
  }

  /**
   * Nouvelle étape d'un enregistrement (contrat §9) : gardée en mémoire et
   * relayée à l'app (flux /live, event step). Seulement pour l'enregistrement
   * en cours de cet appareil.
   */
  @SubscribeMessage('recording:step')
  async recordingStep(
    @ConnectedSocket() client: DeviceSocket,
    @MessageBody() step: RecordingStepMessageDto,
  ) {
    const deviceId = client.deviceId!;
    const running = await this.analysis.runningSession(deviceId);
    if (
      running?.id !== step.sessionId ||
      running.kind !== SessionKind.recording
    ) {
      throw new WsException('Enregistrement pas en cours pour cet appareil');
    }
    this.liveStates.setStep(deviceId, step);
  }

  /**
   * Fin du programme d'enregistrement (contrat §9) : le serveur arrête la
   * session (session:stop au Pi, status ended dans le flux). Déjà arrêtée par
   * la personne : rien à faire.
   */
  @SubscribeMessage('recording:end')
  async recordingEnd(
    @ConnectedSocket() client: DeviceSocket,
    @MessageBody() end: RecordingEndMessageDto,
  ) {
    const ended = await this.analysis.endRecording(
      client.deviceId!,
      end.sessionId,
    );
    if (ended) {
      this.logger.log(`Enregistrement terminé par le Pi : ${end.sessionId}`);
    }
  }

  @SubscribeMessage('ping')
  ping(@MessageBody() data: unknown) {
    return { event: 'pong', data };
  }
}
