// Appels HTTP vers le serveur Dos d'âne, depuis le processus principal
// uniquement : le jeton ne passe jamais par l'interface et le serveur n'a pas
// besoin d'autoriser l'origine de la fenêtre (CORS).
const API_URL = (
  process.env.DOSDANE_API_URL || "http://localhost:3000/api"
).replace(/\/$/, "");
const TIMEOUT_MS = 8000;

class ApiError extends Error {
  constructor(status, body) {
    const message = body?.message;
    super(
      Array.isArray(message)
        ? message.join(" ")
        : typeof message === "string"
          ? message
          : `L'API a répondu ${status}`,
    );
    this.status = status;
  }
}

/**
 * token() : jeton courant ou null. onExpiresAt(date) : reçoit l'en-tête
 * X-Session-Expires-At (la session serveur est prolongée à chaque appel).
 */
function createApiClient({ userAgent, token, onExpiresAt }) {
  return async function request(method, route, body) {
    const bearer = token();
    const response = await fetch(`${API_URL}${route}`, {
      method,
      headers: {
        "User-Agent": userAgent,
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(bearer && { Authorization: `Bearer ${bearer}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const expiresAt = response.headers.get("x-session-expires-at");
    if (expiresAt && bearer) onExpiresAt?.(expiresAt);
    const text = await response.text();
    let data;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      data = undefined;
    }
    if (!response.ok) throw new ApiError(response.status, data);
    return data;
  };
}

module.exports = { API_URL, ApiError, createApiClient };
