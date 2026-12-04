// Preload de la grande fenêtre (site web) : avant que le site démarre, on
// place la session du desktop dans son stockage, pour qu'il s'ouvre connecté.
// Le site ne reçoit aucune autre API d'Electron.
const { ipcRenderer } = require("electron");

try {
  const session = ipcRenderer.sendSync("web:session");
  if (session?.accessToken) {
    // On garde l'appareil déjà connu du site (deviceId) pour qu'une connexion
    // faite dans le site ne crée pas un nouvel appareil à chaque fois.
    let deviceId = null;
    try {
      deviceId = JSON.parse(localStorage.getItem(session.key) ?? "null")?.state?.deviceId ?? null;
    } catch {
      deviceId = null;
    }
    localStorage.setItem(
      session.key,
      JSON.stringify({
        state: { accessToken: session.accessToken, user: session.user, deviceId },
        version: 0,
      }),
    );
  } else if (session?.key) {
    // Desktop déconnecté : le site ne doit pas rester connecté.
    localStorage.removeItem(session.key);
  }
} catch {
  // Sans session, le site affiche simplement sa page de connexion.
}
