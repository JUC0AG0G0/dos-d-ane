import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ApiError } from '@/services';
import { settingsService } from '../services/settings.service';

export function ExportDataCard() {
  const [pending, setPending] = useState(false);

  async function download() {
    setPending(true);
    try {
      const file = await settingsService.exportData();
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `dos-d-ane-export-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Serveur injoignable.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Exporter mes données</CardTitle>
        <CardDescription>
          Un fichier JSON avec ton compte, tes appareils, tes connexions et
          toutes tes données de posture.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button
          variant="outline"
          onClick={() => void download()}
          disabled={pending}
        >
          {pending ? 'Préparation…' : 'Exporter mes données'}
        </Button>
      </CardContent>
    </Card>
  );
}
