import { CheckCheck, Clock } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { LoadState } from '@/components/LoadState';
import { PageHeader } from '@/components/PageHeader';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useApi } from '@/hooks/useApi';
import { usePageCrumb } from '@/hooks/usePageCrumb';
import { apiErrorMessage } from '@/utils/api-error';
import { formatDate, formatDateTime } from '@/utils/format';
import { recordingsService } from '../services/recordings.service';
import type { RecordingDetail } from '../types/recordings.types';
import { referenceOf } from '../angles';
import { StepReviewCard } from './StepReviewCard';

const name = (r: { pseudonym: string | null }) => r.pseudonym ?? 'Volontaire';

/**
 * Vérification d'un enregistrement (edge/docs/plan-enregistrement.md §5) :
 * chaque étape, comparée à la bonne posture de la personne, se valide ou se
 * retire ; « Tout valider » valide celles qui restent à vérifier.
 */
export function RecordingReviewView({ id }: { id: string }) {
  const detail = useApi(
    () => recordingsService.get(id),
    [id],
    'Impossible de charger l’enregistrement.',
  );
  const recording = detail.data;
  const calibrationStep = recording?.steps.find(
    (s) => s.label === 'CALIBRATION',
  );
  const calibration = useApi(
    () =>
      calibrationStep
        ? recordingsService.stepCaptures(id, calibrationStep.index)
        : Promise.resolve(null),
    [id, calibrationStep?.index],
    'Impossible de charger la calibration.',
  );
  const reference = calibration.data
    ? referenceOf(calibration.data.captures)
    : null;
  const [busy, setBusy] = useState(false);
  usePageCrumb(recording ? name(recording) : null);

  const update = async (action: () => Promise<RecordingDetail>) => {
    setBusy(true);
    try {
      await action();
      detail.reload();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'La vérification a échoué.'));
    } finally {
      setBusy(false);
    }
  };

  if (!recording) return <LoadState error={detail.error} className="h-96" />;
  const ended = recording.endedAt !== null;

  return (
    <section className="grid gap-6">
      <PageHeader
        title={`Enregistrement de ${name(recording)}`}
        description={`${formatDateTime(recording.startedAt)} · ${recording.captureCount} images · ${recording.toCheck} étape${recording.toCheck > 1 ? 's' : ''} à vérifier · supprimé automatiquement le ${formatDate(recording.expiresAt)}`}
        actions={
          <Button
            disabled={!ended || busy || recording.toCheck === 0}
            onClick={() => update(() => recordingsService.validateAll(id))}
          >
            <CheckCheck />
            Tout valider
          </Button>
        }
      />
      {!ended && (
        <Alert>
          <Clock />
          <AlertTitle>Enregistrement en cours</AlertTitle>
          <AlertDescription>Il se vérifie une fois terminé.</AlertDescription>
        </Alert>
      )}
      <Alert>
        <AlertDescription>
          Validez une étape si la consigne a été suivie : la courbe s’écarte de
          la référence (pointillés) dans le bon sens et le squelette change.
          Retirez-la si la personne n’a pas bougé, est mal vue (squelette qui
          saute ou à moitié vide), ou a changé de posture en cours d’étape.
        </AlertDescription>
      </Alert>
      {recording.steps.map((step) => (
        <StepReviewCard
          key={step.index}
          recordingId={id}
          step={step}
          reference={reference}
          preloaded={
            step.label === 'CALIBRATION' ? calibration.data : undefined
          }
          canReview={ended}
          busy={busy}
          onReview={(index, status) =>
            update(() => recordingsService.review(id, index, status))
          }
        />
      ))}
    </section>
  );
}
