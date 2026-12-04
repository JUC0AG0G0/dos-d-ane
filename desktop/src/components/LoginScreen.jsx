import {useEffect, useState} from 'react';
import WindowHeader from './WindowHeader.jsx';

export default function LoginScreen({auth, onClose}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    window.desktop?.resize('login');
  }, []);

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await auth.login(email, password);
    if (!result?.ok) {
      setError(result?.error ?? 'Connexion impossible.');
      setPending(false);
    }
  }

  return (
    <div className="shell login-shell">
      <WindowHeader onClose={onClose}/>
      <form className="login no-drag" onSubmit={onSubmit}>
        <h1>Connexion</h1>
        <p className="login-intro">Connectez-vous avec votre compte Dos d’âne pour suivre votre posture.</p>
        {error && <p className="message" role="alert">{error}</p>}
        <label htmlFor="login-email">Email</label>
        <input
          id="login-email"
          type="email"
          autoComplete="email"
          placeholder="jules@test.fr"
          required
          autoFocus
          value={email}
          onChange={event => setEmail(event.target.value)}
        />
        <label htmlFor="login-password">Mot de passe</label>
        <input
          id="login-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={event => setPassword(event.target.value)}
          aria-invalid={error ? true : undefined}
        />
        <button type="submit" className="primary" disabled={pending}>
          {pending ? 'Connexion…' : 'Se connecter'}
        </button>
        <p className="login-note">Pas encore de compte ? Créez-le depuis l’application web.</p>
      </form>
    </div>
  );
}
