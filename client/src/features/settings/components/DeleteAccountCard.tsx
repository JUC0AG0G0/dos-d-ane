import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { FormField } from '@/components/FormField';
import { PasswordInput } from '@/components/PasswordInput';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ApiError } from '@/services';
import { useAuthStore } from '@/store';
import { settingsService } from '../services/settings.service';

export function DeleteAccountCard() {
  const [open, setOpen] = useState(false);

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle>Supprimer mon compte</CardTitle>
        <CardDescription>
          Ton compte, tes appareils et tes connexions sont supprimés
          définitivement. Tes données de posture sont gardées de façon anonyme
          pour améliorer les modèles.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="destructive" onClick={() => setOpen(true)}>
          Supprimer mon compte
        </Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>{open && <DeleteAccountForm />}</DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

function DeleteAccountForm() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await settingsService.deleteAccount(password);
      useAuthStore.getState().signOut();
      toast.success('Ton compte a été supprimé.');
      navigate('/', { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Serveur injoignable.');
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Supprimer ton compte ?</DialogTitle>
        <DialogDescription>
          Ton compte et tes informations personnelles (email, nom affiché,
          appareils, historique des connexions) seront supprimés. Cette action
          est irréversible.
        </DialogDescription>
      </DialogHeader>
      <p className="text-sm text-muted-foreground">
        Tes données de posture (points du corps, alertes, résumés) sont
        conservées sans lien avec toi, de façon anonyme, pour améliorer les
        modèles. Pense à exporter tes données avant si tu veux les garder.
      </p>
      <FormField label="Mot de passe" htmlFor="delete-password">
        <PasswordInput
          id="delete-password"
          autoComplete="current-password"
          required
          maxLength={128}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby="delete-password-hint"
        />
        <p
          id="delete-password-hint"
          className={
            error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'
          }
        >
          {error ?? 'Pour confirmer que c’est bien toi.'}
        </p>
      </FormField>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Annuler
          </Button>
        </DialogClose>
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? 'Suppression…' : 'Supprimer définitivement'}
        </Button>
      </DialogFooter>
    </form>
  );
}
