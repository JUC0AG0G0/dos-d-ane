import { Download } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { LoadState } from '@/components/LoadState';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { STEP_LABELS } from '@/features/admin-recordings';
import { PostureSkeleton } from '@/features/sessions';
import { useApi } from '@/hooks/useApi';
import { ApiError } from '@/services';
import { formatDateTime } from '@/utils/format';
import { capturesService } from '../services/captures.service';
import type {
  CaptureFilters,
  CommonCapture,
  SessionKind,
} from '../types/captures.types';

const ALL = 'all';

const KIND_OPTIONS: [string, string][] = [
  [ALL, 'Toutes les sessions'],
  ['normal', 'Sessions d’analyse'],
  ['recording', 'Enregistrements'],
];

const DEVICE_LABELS: Record<string, string> = {
  mobile: 'Téléphone',
  raspberry: 'Raspberry Pi',
  desktop: 'Ordinateur',
  camera: 'Caméra',
};

const DEVICE_OPTIONS: [string, string][] = [
  [ALL, 'Tous les appareils'],
  ...Object.entries(DEVICE_LABELS),
];

const MODEL_LABELS: Record<string, string> = {
  'movenet-lightning': 'MoveNet Lightning',
  'movenet-thunder': 'MoveNet Thunder',
};

const PROCESSING_LABELS: Record<string, string> = {
  raw: 'Bruts',
  smoothed: 'Lissés',
};

const deviceLabel = (type: string | null) =>
  type ? (DEVICE_LABELS[type] ?? type) : 'Inconnu';
const modelLabel = (model: string | null) =>
  model ? (MODEL_LABELS[model] ?? model) : 'Inconnu';
const processingLabel = (processing: string | null) =>
  processing ? PROCESSING_LABELS[processing] : 'Inconnus';
const labelOf = (label: string | null) =>
  label ? (STEP_LABELS[label as keyof typeof STEP_LABELS] ?? label) : null;

/** « P05 » pour un enregistrement, sinon « Session d'analyse » : jamais de nom. */
const who = (c: CommonCapture) =>
  c.session.pseudonym ??
  (c.session.kind === 'recording' ? 'Volontaire' : 'Session d’analyse');

function Filter({
  value,
  onChange,
  label,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  options: [string, string][];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-52" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([optionValue, optionLabel]) => (
          <SelectItem key={optionValue} value={optionValue}>
            {optionLabel}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function CaptureDialog({
  capture: c,
  onClose,
}: {
  capture: CommonCapture | null;
  onClose: () => void;
}) {
  const details: [string, string][] = c
    ? [
        ['Session', who(c)],
        ['Appareil', deviceLabel(c.stream.deviceType)],
        ['Modèle', modelLabel(c.stream.model)],
        ['Points', processingLabel(c.stream.processing)],
        ['Prise', formatDateTime(c.capturedAt)],
        ['Reçue', formatDateTime(c.receivedAt)],
        ['Image', `${c.image.width} × ${c.image.height} px (non stockée)`],
        ['Articulations', `${c.keypoints.length} sur 17 (COCO)`],
        ...(c.step
          ? ([
              ['Étape', `${c.step.index} · ${labelOf(c.step.label)}`],
              ['Étiquette', labelOf(c.label) ?? '—'],
            ] as [string, string][])
          : []),
      ]
    : [];
  return (
    <Dialog open={!!c} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Capture</DialogTitle>
          <DialogDescription>
            Squelette redessiné à partir des points : aucune image n’est
            enregistrée.
          </DialogDescription>
        </DialogHeader>
        {c && (
          <div className="grid gap-4 sm:grid-cols-[3fr_2fr]">
            <PostureSkeleton
              capture={{
                imageWidth: c.image.width,
                imageHeight: c.image.height,
                keypoints: c.keypoints,
              }}
            />
            <dl className="grid content-start gap-2 text-sm">
              {details.map(([term, value]) => (
                <div key={term}>
                  <dt className="text-muted-foreground">{term}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Administration › Captures : toutes les captures, tous capteurs confondus,
 * au format commun et sans identité (ni nom, ni email, ni appareil ; le
 * pseudonyme seulement pour les enregistrements).
 */
export function CapturesView() {
  const [kind, setKind] = useState(ALL);
  const [deviceType, setDeviceType] = useState(ALL);
  const [loadingMore, setLoadingMore] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<CommonCapture | null>(null);

  const filters: CaptureFilters = {
    kind: kind === ALL ? undefined : (kind as SessionKind),
    deviceType: deviceType === ALL ? undefined : deviceType,
  };
  // Première page ; « Afficher plus » ajoute les suivantes dans data.
  const list = useApi(
    () => capturesService.list(filters),
    [kind, deviceType],
    'Impossible de charger les captures.',
  );
  const page = list.data;

  async function loadMore() {
    if (!page?.nextCursor) return;
    setLoadingMore(true);
    try {
      const next = await capturesService.list(filters, page.nextCursor);
      list.setData({ ...next, items: [...page.items, ...next.items] });
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Serveur injoignable.');
    } finally {
      setLoadingMore(false);
    }
  }

  async function download() {
    setExporting(true);
    try {
      const file = await capturesService.exportNdjson(filters);
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dos-d-ane-captures-${new Date().toISOString().slice(0, 10)}.ndjson`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Serveur injoignable.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="grid gap-6">
      <PageHeader
        title="Captures"
        description={
          page
            ? `${page.total.toLocaleString('fr-FR')} capture${page.total > 1 ? 's' : ''}, tous capteurs confondus, sans nom ni email : seulement le pseudonyme des enregistrements.`
            : 'Toutes les captures, tous capteurs confondus, sans nom ni email.'
        }
        actions={
          <Button variant="outline" onClick={download} disabled={exporting}>
            <Download />
            Exporter (NDJSON)
          </Button>
        }
      />
      <div className="flex flex-wrap gap-3">
        <Filter
          value={kind}
          onChange={setKind}
          label="Type de session"
          options={KIND_OPTIONS}
        />
        <Filter
          value={deviceType}
          onChange={setDeviceType}
          label="Appareil"
          options={DEVICE_OPTIONS}
        />
      </div>
      <Card>
        <CardContent>
          {!page ? (
            <LoadState error={list.error} className="h-40" />
          ) : page.items.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Aucune capture avec ces filtres.
            </p>
          ) : (
            <div className="grid gap-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Prise le</TableHead>
                    <TableHead>Session</TableHead>
                    <TableHead>Appareil</TableHead>
                    <TableHead>Modèle</TableHead>
                    <TableHead>Points</TableHead>
                    <TableHead className="text-right">Articulations</TableHead>
                    <TableHead>Consigne</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {page.items.map((c) => (
                    <TableRow key={c.captureId} className="relative">
                      <TableCell>
                        <button
                          type="button"
                          className="text-left font-medium after:absolute after:inset-0"
                          onClick={() => setSelected(c)}
                        >
                          {formatDateTime(c.capturedAt)}
                        </button>
                      </TableCell>
                      <TableCell>
                        {c.session.kind === 'recording' ? (
                          <Badge variant="outline">{who(c)}</Badge>
                        ) : (
                          who(c)
                        )}
                      </TableCell>
                      <TableCell>{deviceLabel(c.stream.deviceType)}</TableCell>
                      <TableCell>{modelLabel(c.stream.model)}</TableCell>
                      <TableCell>
                        {processingLabel(c.stream.processing)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {c.keypoints.length}
                      </TableCell>
                      <TableCell>{labelOf(c.label) ?? '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {page.nextCursor && (
                <Button
                  variant="outline"
                  className="justify-self-center"
                  onClick={loadMore}
                  disabled={loadingMore}
                >
                  Afficher plus
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
      <CaptureDialog capture={selected} onClose={() => setSelected(null)} />
    </section>
  );
}
