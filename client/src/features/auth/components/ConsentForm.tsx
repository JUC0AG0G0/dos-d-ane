import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ErrorAlert } from '@/components/ErrorAlert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ApiError } from '@/services';
import { useAuthStore } from '@/store';
import { useLogout } from '../hooks/useLogout';
import { authService } from '../services/auth.service';

export function ConsentForm() {
  const consentRequired = useAuthStore(
    (state) => state.user?.consentRequired === true,
  );
  const navigate = useNavigate();
  const logout = useLogout();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!consentRequired) return <Navigate to="/" replace />;

  async function accept() {
    setPending(true);
    setError(null);
    try {
      useAuthStore.getState().setUser(await authService.acceptConsent());
      navigate('/', { replace: true });
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : 'Serveur injoignable, réessaie dans un instant.',
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ton accord avant de continuer</CardTitle>
        <CardDescription>
          Dos d'âne a besoin de ton consentement pour fonctionner.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <ErrorAlert message={error} />
        <p>
          Tes données de posture (points du corps, alertes et résumés envoyés
          par ton Raspberry Pi) peuvent révéler des informations sur ta santé :
          ce sont des <strong>données de santé</strong> au sens de l'article 9
          du RGPD.
        </p>
        <p>Elles servent à :</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>analyser ta posture et te proposer conseils et exercices ;</li>
          <li>
            améliorer les modèles et les exercices, à partir de données
            anonymisées.
          </li>
        </ul>
        <p>
          Aucune image n'est enregistrée. Tu peux exporter tes données ou
          supprimer ton compte à tout moment dans Paramètres › Compte.
        </p>
        <p>
          <Link
            to="/legal/privacy"
            target="_blank"
            className="font-medium text-primary hover:underline"
          >
            Lire la politique de confidentialité
          </Link>
        </p>
        <p className="font-medium">
          Dos d'âne ne remplace pas l'avis d'un professionnel de santé.
        </p>
      </CardContent>
      <CardFooter className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={() => void logout()}>
          Se déconnecter
        </Button>
        <Button onClick={() => void accept()} disabled={pending}>
          {pending ? 'Enregistrement…' : "J'accepte"}
        </Button>
      </CardFooter>
    </Card>
  );
}
