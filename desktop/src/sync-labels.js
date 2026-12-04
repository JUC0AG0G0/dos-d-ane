// Textes d'état de l'enregistrement sur le compte.
export function syncLabel(recording, sync, error = null) {
  const pending = sync?.pending ?? 0;
  if (recording === 'starting') return {tone: 'busy', text: 'Connexion au compte…'};
  if (recording === 'local') {
    // Refus du serveur : on affiche sa raison, pas « injoignable ».
    const reason = error && !error.offline && error.message ? error.message : 'serveur injoignable';
    return {tone: 'local', text: `Non enregistrée sur le compte (${reason})`};
  }
  if (sync?.status === 'held' && pending) {
    return {tone: 'local', text: `Reconnectez-vous · ${pending} envoi${pending > 1 ? 's' : ''} en attente`};
  }
  if (sync?.status === 'offline' && pending) {
    return {tone: 'local', text: `Hors ligne · ${pending} envoi${pending > 1 ? 's' : ''} en attente`};
  }
  if (recording === 'saved') {
    return {tone: 'saved', text: pending ? `Envoi en cours (${pending})` : 'Enregistrée sur votre compte'};
  }
  return pending ? {tone: 'busy', text: `${pending} envoi${pending > 1 ? 's' : ''} en attente`} : null;
}

export function formatDuration(seconds) {
  const minutes = Math.round((Number(seconds) || 0) / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

export function weekLabel(stats) {
  const week = stats?.thisWeek;
  if (!week) return null;
  const sessions = `${week.sessions} session${week.sessions > 1 ? 's' : ''}`;
  return `Cette semaine : ${sessions} · ${formatDuration(week.durationSeconds)}`;
}
