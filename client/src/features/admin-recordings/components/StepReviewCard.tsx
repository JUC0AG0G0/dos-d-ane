import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { LoadState } from '@/components/LoadState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { PostureSkeleton } from '@/features/sessions';
import { useApi } from '@/hooks/useApi';
import { anglesOf, referenceOf, type Angles, type Reference } from '../angles';
import { STATUS_BADGES, STEP_LABELS } from '../labels';
import { recordingsService } from '../services/recordings.service';
import type {
  RecordingStep,
  StepCapture,
  StepCaptures,
} from '../types/recordings.types';
import { AngleChart, type AnglePoint } from './AngleChart';

const ANGLES: { key: keyof Angles; title: string }[] = [
  { key: 'head', title: 'Tête' },
  { key: 'trunk', title: 'Tronc' },
  { key: 'neck', title: 'Cou' },
];

const degrees = (value: number | null) =>
  value === null ? '—' : `${Math.round(value)}°`;

/** Début, milieu et fin de la posture : trois squelettes, sans image. */
function Skeletons({ captures }: { captures: StepCapture[] }) {
  const posture = captures.filter((c) => c.label !== 'TRANSITION');
  if (posture.length === 0) return null;
  const picks = [
    ['début', posture[0]],
    ['milieu', posture[Math.floor(posture.length / 2)]],
    ['fin', posture[posture.length - 1]],
  ] as const;
  return (
    <div className="grid grid-cols-3 gap-3">
      {picks.map(([name, capture]) => (
        <figure key={name} className="grid gap-1 text-center">
          <PostureSkeleton capture={capture} className="bg-card" />
          <figcaption className="text-xs text-muted-foreground">
            {name}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

/**
 * Une étape d'un enregistrement : squelettes, courbes des angles comparées à
 * la bonne posture de la personne, et la décision de l'admin. La calibration
 * sert de référence : elle ne se valide ni ne se retire.
 */
export function StepReviewCard({
  recordingId,
  step,
  reference,
  preloaded,
  canReview,
  busy,
  onReview,
}: {
  recordingId: string;
  step: RecordingStep;
  reference: Reference | null;
  /** Points déjà chargés (la calibration, lue pour la référence). */
  preloaded?: StepCaptures | null;
  /** Enregistrement terminé. */
  canReview: boolean;
  busy: boolean;
  onReview: (index: number, status: 'validated' | 'removed') => void;
}) {
  const [removing, setRemoving] = useState(false);
  const removed = step.status === 'removed';
  const calibration = step.label === 'CALIBRATION';
  const loaded = useApi(
    () =>
      preloaded || removed
        ? Promise.resolve(preloaded ?? null)
        : recordingsService.stepCaptures(recordingId, step.index),
    [recordingId, step.index, removed, preloaded],
    'Impossible de charger les points de l’étape.',
  );
  const captures = loaded.data?.captures ?? [];
  const start = captures.length ? Date.parse(captures[0].capturedAt) : 0;
  const seconds = (c: StepCapture) => (Date.parse(c.capturedAt) - start) / 1000;
  const measured = captures.map((c) => ({
    t: seconds(c),
    angles: anglesOf(c),
  }));
  const transitions = captures.filter((c) => c.label === 'TRANSITION');
  const transitionEnd = transitions.length
    ? seconds(transitions[transitions.length - 1])
    : 0;
  const duration = captures.length ? seconds(captures[captures.length - 1]) : 0;
  const posture = calibration ? reference : referenceOf(captures);
  const missed = measured.filter((m) => m.angles === null).length;
  const badge = STATUS_BADGES[step.status];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Étape {step.index} · {STEP_LABELS[step.label]}
          {calibration ? (
            <Badge variant="secondary">Référence</Badge>
          ) : (
            <Badge variant={badge.variant}>{badge.label}</Badge>
          )}
        </CardTitle>
        <CardDescription>
          {removed
            ? 'Retirée : ses points ont été supprimés.'
            : `${step.captureCount} images${
                captures.length ? ` · ${missed} mal vues (sans angles)` : ''
              }`}
        </CardDescription>
        {!calibration && !removed && (
          <CardAction className="flex gap-2">
            {step.status !== 'validated' && (
              <Button
                size="sm"
                disabled={!canReview || busy}
                onClick={() => onReview(step.index, 'validated')}
              >
                <Check />
                Valider
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={!canReview || busy}
              onClick={() => setRemoving(true)}
            >
              <Trash2 />
              Retirer
            </Button>
          </CardAction>
        )}
      </CardHeader>
      {!removed && (
        <CardContent className="grid gap-4">
          {!loaded.data ? (
            <LoadState error={loaded.error} className="h-40" />
          ) : (
            <>
              <Skeletons captures={captures} />
              <div className="grid gap-4 md:grid-cols-3">
                {ANGLES.map(({ key, title }) => (
                  <AngleChart
                    key={key}
                    title={title}
                    points={measured.flatMap(({ t, angles }) => {
                      const value = angles?.[key];
                      return value === null || value === undefined
                        ? []
                        : [{ t, value } satisfies AnglePoint];
                    })}
                    reference={calibration ? null : (reference?.[key] ?? null)}
                    transitionEnd={transitionEnd}
                    duration={duration}
                  />
                ))}
              </div>
              <p className="text-sm text-muted-foreground">
                {calibration
                  ? 'Bonne posture de la personne'
                  : 'Pendant la posture'}{' '}
                (médianes) : tête {degrees(posture?.head ?? null)}, tronc{' '}
                {degrees(posture?.trunk ?? null)}, cou{' '}
                {degrees(posture?.neck ?? null)}
                {!calibration && reference
                  ? ` — référence : ${degrees(reference.head)}, ${degrees(reference.trunk)}, ${degrees(reference.neck)}`
                  : ''}
                . Zone grisée : transition, la personne bouge encore.
                {captures.length > 0 &&
                  transitions.length === captures.length &&
                  ' Toute l’étape est en transition : pas de posture à comparer.'}
              </p>
            </>
          )}
        </CardContent>
      )}
      <ConfirmDialog
        open={removing}
        title={`Retirer l’étape ${step.index} ?`}
        description="Ses points seront supprimés tout de suite et ne serviront pas à l’entraînement. C’est définitif."
        confirmLabel="Retirer"
        onConfirm={() => {
          setRemoving(false);
          onReview(step.index, 'removed');
        }}
        onClose={() => setRemoving(false)}
      />
    </Card>
  );
}
