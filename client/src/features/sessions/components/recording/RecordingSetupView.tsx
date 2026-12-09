import { Circle, CircleDot, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LoadState } from '@/components/LoadState';
import { PageHeader } from '@/components/PageHeader';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { useApi } from '@/hooks/useApi';
import { usePageCrumb } from '@/hooks/usePageCrumb';
import { usePolling } from '@/hooks/usePolling';
import { piState } from '@/utils/raspberry';
import { useAction } from '../../hooks/useAction';
import { sessionsService } from '../../services/sessions.service';
import type { Device, RecordingLabel } from '../../types/sessions.types';
import { RECORDING_LABELS } from '../../utils';
import { DeviceTile } from '../DeviceTile';
import { RecordingMascot } from './RecordingMascot';

/** Ce que deviennent les données : le texte de l'accord. */
const USES = [
  'Le Raspberry Pi analyse l’image comme d’habitude : elle reste dans le Pi et n’est jamais enregistrée.',
  'À chaque image, la position de 17 points de votre corps (yeux, oreilles, épaules, hanches…) est envoyée au serveur, avec la consigne affichée à ce moment-là.',
  'Ces données servent seulement à entraîner et à vérifier l’IA qui reconnaît les postures. Un administrateur vérifie que chaque consigne a été suivie.',
  'Elles sont rangées sous un pseudonyme (P05, P06…), pas sous votre nom, et supprimées au bout de 6 mois.',
];

const STEPS = [
  '2 minutes de travail normal, pour connaître votre posture habituelle',
  '4 postures de 30 secondes, dans un ordre tiré au hasard : tête en avant, buste penché, allongé dans la chaise, regard sur le téléphone',
  '15 secondes de retour à la normale après chaque posture',
];

/** Postures demandées, montrées par la mascotte (l'ordre réel est tiré au hasard). */
const POSTURES: RecordingLabel[] = [
  'FORWARD_HEAD',
  'TRUNK_FORWARD',
  'TRUNK_BACKWARD',
  'NECK_FLEXION',
];

/** Raspberry Pi utilisable pour un enregistrement : en ligne et libre. */
function usable(device: Device) {
  return !!piState(device)?.usable && !device.openSessionId;
}

/**
 * Préparation d'un enregistrement : à quoi servent les données, choix du
 * Raspberry Pi, accord, puis lancement (la page de la session prend le relais).
 */
export function RecordingSetupView() {
  usePageCrumb('Enregistrement');
  const navigate = useNavigate();
  const { run, busy } = useAction();
  const [chosen, setChosen] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const devices = useApi(
    sessionsService.devices,
    [],
    'Impossible de charger vos appareils.',
  );
  // Un Pi qui s'allume ou se coupe change d'état sans recharger la page.
  usePolling(devices.reload, 15_000);
  const pis = devices.data?.filter((d) => d.type === 'raspberry') ?? null;
  const free = pis?.filter(usable) ?? [];
  // Un seul Pi disponible : choisi d'office.
  const piId =
    chosen && free.some((d) => d.id === chosen)
      ? chosen
      : free.length === 1
        ? free[0].id
        : null;

  const launch = async () => {
    if (!piId) return;
    const session = await run(async () => {
      const created = await sessionsService.createRecording(piId);
      try {
        return await sessionsService.start(created.id);
      } catch (error) {
        // Pas lancé : ne pas laisser une préparation vide derrière soi.
        await sessionsService.remove(created.id).catch(() => undefined);
        throw error;
      }
    }, 'Impossible de lancer l’enregistrement.');
    if (session) navigate(`/sessions/${session.id}`);
  };

  return (
    <section className="grid gap-6">
      <PageHeader
        title="Enregistrement"
        description="Aidez-nous à améliorer la détection des postures en enregistrant quelques postures guidées, pendant 5 minutes."
      />
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_360px]">
        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>À quoi servent les données</CardTitle>
              <CardDescription>
                Contrairement à une session normale, votre posture n’est pas
                analysée : vous suivez simplement les consignes à l’écran.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="grid list-disc gap-2 pl-5 text-sm">
                {USES.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Déroulé (5 minutes)</CardTitle>
              <CardDescription>
                Installez-vous à votre poste, de profil face au Raspberry Pi,
                comme pour une session normale. Gardez cette page ouverte : elle
                affiche chaque consigne avec son compte à rebours.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <ol className="grid list-decimal gap-2 pl-5 text-sm">
                {STEPS.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ol>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {POSTURES.map((label) => (
                  <figure key={label} className="grid gap-1 text-center">
                    <RecordingMascot label={label} demo />
                    <figcaption className="text-sm font-medium">
                      {RECORDING_LABELS[label]}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Raspberry Pi</CardTitle>
              <CardDescription>
                Celui qui vous regarde pendant l’enregistrement.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!pis ? (
                <LoadState error={devices.error} className="h-24" />
              ) : pis.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Aucun Raspberry Pi sur votre compte.{' '}
                  <Link to="/settings/devices" className="underline">
                    Ajoutez-en un
                  </Link>{' '}
                  avec le code de son étiquette.
                </p>
              ) : (
                pis.map((device, index) => {
                  const ok = usable(device);
                  const pi = piState(device)!;
                  const selected = device.id === piId;
                  return (
                    <div key={device.id}>
                      {index > 0 && <Separator />}
                      <button
                        type="button"
                        disabled={!ok}
                        onClick={() => setChosen(device.id)}
                        aria-pressed={selected}
                        className="flex w-full items-center gap-3 py-3 text-left disabled:opacity-60"
                      >
                        {selected ? (
                          <CircleDot className="size-4 shrink-0 text-primary" />
                        ) : (
                          <Circle className="size-4 shrink-0 text-muted-foreground" />
                        )}
                        <DeviceTile type={device.type} />
                        <span className="grid min-w-0 flex-1 gap-1 text-sm">
                          <span className="font-medium">{device.name}</span>
                          <span>
                            {pi.usable && device.openSessionId ? (
                              <Badge variant="outline">
                                Dans une autre session
                              </Badge>
                            ) : (
                              <Badge variant={pi.variant}>{pi.label}</Badge>
                            )}
                          </span>
                        </span>
                      </button>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Votre accord</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm">
              <label
                htmlFor="recording-consent"
                className="flex cursor-pointer items-start gap-3"
              >
                <Checkbox
                  id="recording-consent"
                  checked={agreed}
                  onCheckedChange={(value) => setAgreed(value === true)}
                  className="mt-0.5"
                />
                <span>
                  J’accepte que la position des points de mon corps soit envoyée
                  et conservée 6 mois sous pseudonyme, pour entraîner l’IA de
                  Dos d’âne. Je peux arrêter à tout moment.
                </span>
              </label>
              <Button onClick={launch} disabled={!agreed || !piId || busy}>
                <CircleDot />
                Démarrer l’enregistrement
              </Button>
              {!piId && pis && pis.length > 0 && (
                <p className="text-muted-foreground">
                  {free.length === 0
                    ? 'Aucun Raspberry Pi disponible : allumez-en un, ou arrêtez sa session en cours.'
                    : 'Choisissez un Raspberry Pi.'}
                </p>
              )}
            </CardContent>
          </Card>
          <Alert variant="success">
            <ShieldCheck />
            <AlertTitle>Aucune image ne quitte le Raspberry Pi</AlertTitle>
            <AlertDescription>
              Seules les positions des points du corps sont envoyées, et
              seulement pendant un enregistrement.
            </AlertDescription>
          </Alert>
        </div>
      </div>
    </section>
  );
}
