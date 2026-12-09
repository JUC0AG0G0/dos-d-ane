import { CircleCheck, Loader, Square, Trash2, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useNow } from '@/hooks/useNow';
import { usePolling } from '@/hooks/usePolling';
import { useAction } from '../../hooks/useAction';
import { useLiveSession } from '../../hooks/useLiveSession';
import { sessionsService } from '../../services/sessions.service';
import type { LiveStep, SessionDetail } from '../../types/sessions.types';
import {
  RECORDING_LABELS,
  formatTime,
  plural,
  sessionTitle,
} from '../../utils';
import { RecordingMascot } from '../recording/RecordingMascot';
import { SessionHeader } from './SessionHeader';

/** Le Pi annonce l'étape suivante 5 s avant (edge/posture/enregistrement.py, ANNONCE). */
const ANNOUNCE_S = 5;

/** Relecture du nombre d'images après la fin : la file d'envoi du Pi peut avoir du retard. */
const SETTLE_MS = 60_000;

/** Consigne en grand, compte à rebours, consigne suivante. */
function StepCard({ step, now }: { step: LiveStep; now: number }) {
  const left = Math.max(0, Math.ceil((Date.parse(step.endsAt) - now) / 1000));
  const soon = step.next !== null && left <= ANNOUNCE_S;
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <Card>
      <CardContent className="grid gap-6 py-4 text-center">
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">
            Étape {step.index} sur {step.total} · {RECORDING_LABELS[step.label]}
          </p>
          <Progress value={(100 * (step.index - 1)) / step.total} />
        </div>
        <div className="grid items-center gap-6 md:grid-cols-[minmax(0,320px)_1fr]">
          <RecordingMascot
            label={step.label}
            className="mx-auto max-w-80 md:max-w-none"
          />
          <div className="grid gap-6">
            <p className="text-3xl font-bold text-balance sm:text-4xl">
              {step.instruction}
            </p>
            <p
              className="text-6xl font-bold tabular-nums text-primary"
              aria-live="off"
            >
              {clock}
            </p>
          </div>
        </div>
        <p
          className={
            soon
              ? 'rounded-md bg-primary/10 p-3 text-lg font-medium'
              : 'text-muted-foreground'
          }
        >
          {step.next ? `Ensuite : ${step.next}` : 'Dernière étape'}
        </p>
      </CardContent>
    </Card>
  );
}

/**
 * Session d'enregistrement : la consigne du Pi en grand pendant le déroulé,
 * puis le nombre d'images reçues. Pas d'analyse de posture, pas de pause.
 */
export function RecordingView({
  session,
  onChange,
  reload,
}: {
  session: SessionDetail;
  onChange: (session: SessionDetail) => void;
  reload: () => void;
}) {
  const navigate = useNavigate();
  const running = session.status === 'running';
  const ended = session.status === 'ended';
  const now = useNow(running);
  const { run, busy } = useAction();
  const [stopping, setStopping] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const live = useLiveSession(session.id, running);
  const title = sessionTitle(session);
  // Images reçues, et fin du programme si le flux est coupé à ce moment-là.
  usePolling(reload, 5_000, running);
  // Le Pi a fini (ou la session a été arrêtée ailleurs) : afficher le bilan.
  useEffect(() => {
    if (live.status === 'ended') reload();
  }, [live.status, reload]);
  // Après la fin, la file d'envoi du Pi peut encore avoir des images en retard.
  const [settling, setSettling] = useState(true);
  useEffect(() => {
    if (!ended) return;
    const left = SETTLE_MS - (Date.now() - Date.parse(session.endedAt!));
    const timer = setTimeout(() => setSettling(false), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [ended, session.endedAt]);
  usePolling(reload, 5_000, ended && settling);

  const act = async (action: () => Promise<SessionDetail>) => {
    const updated = await run(action);
    if (updated) onChange(updated);
  };
  const remove = async () => {
    setDeleting(false);
    const done = await run(
      () => sessionsService.remove(session.id).then(() => true),
      'Impossible de supprimer l’enregistrement.',
    );
    if (done) {
      toast.success(`${title} supprimé`);
      navigate('/sessions');
    }
  };

  const pi = session.devices.find((d) => d.type === 'raspberry');
  const received = `${plural(session.captureCount, 'image')} reçue${session.captureCount > 1 ? 's' : ''}`;

  return (
    <section className="grid gap-6">
      <SessionHeader
        title={ended ? title : 'Enregistrement en cours'}
        status={session.status}
        description={[
          session.startedAt &&
            (ended
              ? `De ${formatTime(session.startedAt)} à ${formatTime(session.endedAt!)}`
              : `Démarré à ${formatTime(session.startedAt)}`),
          pi?.name,
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          ended ? (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setDeleting(true)}
            >
              <Trash2 />
              Supprimer l’enregistrement
            </Button>
          ) : (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                running
                  ? setStopping(true)
                  : act(() => sessionsService.start(session.id))
              }
            >
              {running ? <Square /> : <CircleCheck />}
              {running ? 'Arrêter' : 'Démarrer'}
            </Button>
          )
        }
      />

      {ended ? (
        <Alert variant="success">
          <CircleCheck />
          <AlertTitle>Merci, l’enregistrement est terminé</AlertTitle>
          <AlertDescription>
            {session.captureCount > 0
              ? `${received}. Un administrateur vérifiera que chaque consigne a été suivie avant de s’en servir pour entraîner l’IA.`
              : 'Aucune image reçue.'}
          </AlertDescription>
        </Alert>
      ) : running && live.step ? (
        <StepCard step={live.step} now={now} />
      ) : running ? (
        <Card>
          <CardContent className="flex items-center justify-center gap-3 py-12 text-muted-foreground">
            <Loader className="size-5 animate-spin" />
            Le Raspberry Pi allume sa caméra : la première consigne arrive.
          </CardContent>
        </Card>
      ) : (
        <Alert>
          <AlertTitle>Enregistrement pas encore démarré</AlertTitle>
          <AlertDescription>
            Démarrez-le, ou revenez à la page Enregistrement pour recommencer.
          </AlertDescription>
        </Alert>
      )}

      {running && !live.connected && live.status !== null && (
        <Alert variant="destructive">
          <WifiOff />
          <AlertTitle>Connexion au serveur perdue</AlertTitle>
          <AlertDescription>
            Le Raspberry Pi continue l’enregistrement : continuez à suivre la
            consigne, elle se remettra à jour au retour de la connexion.
          </AlertDescription>
        </Alert>
      )}

      {running && (
        <p className="text-sm text-muted-foreground">
          {received} par le serveur.
        </p>
      )}

      <ConfirmDialog
        open={stopping}
        title="Arrêter l’enregistrement ?"
        description="Il ne pourra pas reprendre : il faudra en recommencer un. Les images déjà reçues sont conservées."
        confirmLabel="Arrêter"
        onConfirm={() => {
          setStopping(false);
          act(() => sessionsService.stop(session.id));
        }}
        onClose={() => setStopping(false)}
      />
      <ConfirmDialog
        open={deleting}
        title="Supprimer l’enregistrement ?"
        description="Les positions reçues seront supprimées du serveur et ne serviront pas à entraîner l’IA."
        confirmLabel="Supprimer"
        onConfirm={remove}
        onClose={() => setDeleting(false)}
      />
    </section>
  );
}
