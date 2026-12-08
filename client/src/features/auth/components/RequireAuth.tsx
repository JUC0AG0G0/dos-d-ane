import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/store';

/** Laisse passer les routes enfants seulement si l'utilisateur est connecté. */
export function RequireAuth() {
  const isSignedIn = useAuthStore((state) => state.accessToken !== null);
  const location = useLocation();
  return isSignedIn ? (
    <Outlet />
  ) : (
    <Navigate to="/login" replace state={{ from: location.pathname }} />
  );
}

/** Renvoie vers la page de consentement tant que la version courante n'est pas acceptée. */
export function RequireConsent() {
  const consentRequired = useAuthStore(
    (state) => state.user?.consentRequired === true,
  );
  return consentRequired ? <Navigate to="/consentement" replace /> : <Outlet />;
}

/** Pages de connexion et d'inscription : renvoie à l'accueil si déjà connecté. */
export function RedirectIfSignedIn() {
  const isSignedIn = useAuthStore((state) => state.accessToken !== null);
  return isSignedIn ? <Navigate to="/" replace /> : <Outlet />;
}

/** Laisse passer les routes enfants seulement pour un administrateur. */
export function RequireAdmin() {
  const isAdmin = useAuthStore((state) => state.user?.role === 'admin');
  return isAdmin ? <Outlet /> : <Navigate to="/" replace />;
}
