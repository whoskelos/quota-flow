// Qué le decimos a la persona sobre un presupuesto respecto a la nube:
//   "cloud"  la nube tiene esta versión
//   "local"  no ha podido subirse todavía; se seguirá intentando
//   "error"  la nube lo ha rechazado
//   null     se está subiendo ahora mismo (dura un instante: no se muestra nada)
export const syncStatusOf = (budget) => {
  if (budget.sync === "synced") {
    return "cloud";
  }
  if (budget.sync === "error") {
    return "error";
  }
  return budget.syncFailed ? "local" : null;
};

// Los que necesitan atención de la persona: no están guardados en la nube.
export const needsAttention = (budget) => ["local", "error"].includes(syncStatusOf(budget));

export const SYNC_COPY = {
  cloud: {
    badge: "En la nube",
    hint: "Guardado en la nube y en este dispositivo.",
  },
  local: {
    badge: "No está en la nube",
    hint: "Guardado solo en este dispositivo. Se subirá cuando haya conexión.",
  },
  error: {
    badge: "No se pudo guardar en la nube",
    hint: "La nube ha rechazado este presupuesto. Sigue guardado en este dispositivo.",
  },
};
