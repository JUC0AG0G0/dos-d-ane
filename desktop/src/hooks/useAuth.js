import {useCallback, useEffect, useState} from 'react';

// Hors Electron (npm run dev:web), il n'y a pas de pont vers le processus
// principal : l'interface s'ouvre sans connexion.
const WITHOUT_DESKTOP = {status: 'signed-in', user: null, offline: true};

export function useAuth() {
  const bridge = window.desktop?.auth;
  const [state, setState] = useState(bridge ? {status: 'loading', user: null} : WITHOUT_DESKTOP);

  useEffect(() => {
    if (!bridge) return undefined;
    const unsubscribe = bridge.onChange(setState);
    bridge.state().then(value => value && setState(value));
    return unsubscribe;
  }, [bridge]);

  const login = useCallback(
    (email, password) => bridge?.login(email, password) ?? Promise.resolve({ok: true}),
    [bridge],
  );
  const logout = useCallback(() => bridge?.logout(), [bridge]);

  return {...state, login, logout};
}
