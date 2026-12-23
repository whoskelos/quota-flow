import { supabase } from "@/lib/supabase";
import { classifyError } from "@/utils/retry";

// Una petición colgada nunca falla y por tanto nunca se reintentaría.
const REQUEST_TIMEOUT_MS = 10000;
const COLUMNS = "id,status,data,generated_at,created_at,updated_at,deleted_at";

export class SyncError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = "SyncError";
    this.kind = kind;
  }
}

// Postgres devuelve las fechas con otro formato (+00:00): se normalizan para poder compararlas.
const iso = (value) => (value ? new Date(value).toISOString() : null);

export const toRemote = (budget) => ({
  id: budget.id,
  status: budget.status,
  data: budget.data,
  generated_at: budget.generatedAt ?? null,
  created_at: budget.createdAt,
  updated_at: budget.updatedAt,
  deleted_at: budget.deletedAt ?? null,
});

export const fromRemote = (row) => ({
  id: row.id,
  status: row.status,
  data: row.data,
  generatedAt: iso(row.generated_at),
  createdAt: iso(row.created_at),
  updatedAt: iso(row.updated_at),
  deletedAt: iso(row.deleted_at),
});

const failure = ({ error, status }) =>
  new SyncError(classifyError(error, status), error.message);

// Cada petición se corta por dos motivos: se acaba el tiempo (se reintentará) o la
// sincronización se cancela, p. ej. al cerrar sesión (no se reintenta).
const requestSignal = (cancelSignal) =>
  cancelSignal
    ? AbortSignal.any([cancelSignal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
    : AbortSignal.timeout(REQUEST_TIMEOUT_MS);

// Si el cliente lanza en vez de devolver un error (red caída, petición abortada),
// también es un fallo de red que se puede reintentar.
async function request(run, cancelSignal) {
  let result;
  try {
    result = await run(requestSignal(cancelSignal));
  } catch (error) {
    result = { error: { message: error?.message ?? "Sin conexión" }, status: 0 };
  }
  if (cancelSignal?.aborted) {
    throw new SyncError("aborted", "Sincronización cancelada");
  }
  if (result.error) {
    throw failure(result);
  }
  return result;
}

export async function fetchBudgets(cancelSignal) {
  const result = await request(
    (signal) =>
      supabase
        .from("budgets")
        .select(COLUMNS)
        .order("updated_at", { ascending: false })
        .abortSignal(signal),
    cancelSignal,
  );
  return result.data.map(fromRemote);
}

// Idempotente: el id lo genera el navegador, así que subir lo mismo dos veces no duplica.
// `applied: false` significa que la nube ya tiene una versión más reciente
// (el trigger de la base ignora la escritura).
export async function pushBudget(budget, cancelSignal) {
  const result = await request(
    (signal) =>
      supabase
        .from("budgets")
        .upsert(toRemote(budget), { onConflict: "id" })
        .select("id")
        .abortSignal(signal),
    cancelSignal,
  );
  return { applied: result.data.length > 0 };
}
