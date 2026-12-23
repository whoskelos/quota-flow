// Reintentos con espera exponencial y jitter completo (AWS Builders' Library):
// la espera es un valor aleatorio entre 0 y el tope, que crece con cada intento.
export const MAX_ATTEMPTS = 5;
const BASE_DELAY_MS = 2000;
const MAX_DELAY_MS = 60000;

export const backoffDelay = (attempt, random = Math.random) =>
  Math.round(random() * Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** attempt));

// Tipos de fallo de una petición a la nube:
//   "network"   sin conexión, tiempo agotado, 5xx o 429: se reintenta
//   "auth"      sesión no válida (401): reintentar no sirve, hay que volver a entrar
//   "permanent" permisos, datos inválidos u otro 4xx: reintentar no lo arregla
export function classifyError(error, status) {
  if (!error) {
    return null;
  }
  const message = String(error.message ?? "");
  if (status === 401 || error.code === "PGRST301" || /jwt/i.test(message)) {
    return "auth";
  }
  if (!status || status === 429 || status >= 500) {
    return "network";
  }
  return "permanent";
}
