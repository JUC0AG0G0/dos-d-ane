import {useEffect, useState} from 'react';
import {weekLabel} from '../sync-labels.js';

export default function AccountBar({user, offline, onLogout, running, synced = true}) {
  const [stats, setStats] = useState(null);

  // Rechargé à l'ouverture et quand la fin de session est arrivée au serveur.
  useEffect(() => {
    const bridge = window.desktop?.analysis;
    if (!user || running || !synced || !bridge) return undefined;
    let cancelled = false;
    bridge.stats().then(value => {
      if (!cancelled && value) setStats(value);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user, running, synced]);

  const week = weekLabel(stats);
  return (
    <div className="account-bar">
      <span>
        {user ? <>Connecté : <strong>{user.displayName}</strong></> : 'Sans compte'}
        {offline && user && ' · hors ligne'}
        {week && <small className="account-week">{week}</small>}
      </span>
      {user && <button onClick={onLogout}>Se déconnecter</button>}
    </div>
  );
}
