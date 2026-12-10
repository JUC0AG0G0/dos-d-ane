import { ChevronRight, Download } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { LoadState } from '@/components/LoadState';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { ApiError } from '@/services';
import { useApi } from '@/hooks/useApi';
import { formatDate, formatDateTime } from '@/utils/format';
import { recordingsService } from '../services/recordings.service';
import type { RecordingSummary } from '../types/recordings.types';

/** « 8 à vérifier », « 7 validées · 1 retirée », « en cours ». */
function Steps({ recording: r }: { recording: RecordingSummary }) {
  if (!r.endedAt) return <Badge variant="outline">En cours</Badge>;
  return (
    <span className="flex flex-wrap gap-1">
      {r.toCheck > 0 && <Badge variant="warning">{r.toCheck} à vérifier</Badge>}
      {r.validated > 0 && (
        <Badge variant="success">
          {r.validated} validée{r.validated > 1 ? 's' : ''}
        </Badge>
      )}
      {r.removed > 0 && (
        <Badge variant="outline">
          {r.removed} retirée{r.removed > 1 ? 's' : ''}
        </Badge>
      )}
    </span>
  );
}

/** Enregistrements des volontaires, à vérifier puis exporter pour l'entraînement. */
export function RecordingsView() {
  const list = useApi(
    recordingsService.list,
    [],
    'Impossible de charger les enregistrements.',
  );
  const [exporting, setExporting] = useState(false);
  const waiting =
    list.data?.filter((r) => r.endedAt && r.toCheck > 0).length ?? 0;

  async function download() {
    setExporting(true);
    try {
      const file = await recordingsService.exportCsv();
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dos-d-ane-enregistrements-${new Date().toISOString().slice(0, 10)}.csv`;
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
        title="Enregistrements"
        description={
          waiting > 0
            ? `${waiting} enregistrement${waiting > 1 ? 's' : ''} à vérifier. Seules les étapes validées partent dans l’export.`
            : 'Vérifiez chaque enregistrement : seules les étapes validées partent dans l’export.'
        }
        actions={
          <Button variant="outline" onClick={download} disabled={exporting}>
            <Download />
            Exporter les étapes validées (CSV)
          </Button>
        }
      />
      <Card>
        <CardContent>
          {!list.data ? (
            <LoadState error={list.error} className="h-40" />
          ) : list.data.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Aucun enregistrement pour l’instant.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Volontaire</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Images</TableHead>
                  <TableHead>Étapes</TableHead>
                  <TableHead>Suppression le</TableHead>
                  <TableHead className="w-8" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.data.map((r) => (
                  <TableRow key={r.id} className="relative">
                    <TableCell className="font-medium">
                      <Link
                        to={`/admin/enregistrements/${r.id}`}
                        className="after:absolute after:inset-0"
                      >
                        {r.pseudonym ?? 'Volontaire'}
                      </Link>
                    </TableCell>
                    <TableCell>{formatDateTime(r.startedAt)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {r.captureCount.toLocaleString('fr-FR')}
                    </TableCell>
                    <TableCell>
                      <Steps recording={r} />
                    </TableCell>
                    <TableCell>{formatDate(r.expiresAt)}</TableCell>
                    <TableCell>
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
