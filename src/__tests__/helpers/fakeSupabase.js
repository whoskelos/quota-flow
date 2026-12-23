import { vi } from "vitest";

export const fakeSession = {
  access_token: "token",
  user: { id: "user-1", email: "aeria.trois@gmail.com" },
};

let authListener = null;

// Sustituto del cliente de Supabase en los tests: ninguna prueba sale a la red.
export const fakeSupabase = {
  auth: {
    getSession: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    onAuthStateChange: vi.fn(),
  },
  rpc: vi.fn(),
  from: vi.fn(),
};

// La nube en memoria. `fail` simula un fallo, p. ej. { status: 0, error: { message: "..." } }
// para la red caída o { status: 503, error: { message: "..." } } para el servidor.
export const cloud = { rows: new Map(), fail: null, pushes: [], hang: false };

export const networkDown = () => {
  cloud.fail = { status: 0, error: { message: "TypeError: Failed to fetch" } };
};
export const cloudFails = (status, code = "") => {
  cloud.fail = { status, error: { message: `error ${status}`, code } };
};

function budgetsTable() {
  let op = null;
  let payload = null;
  let signal = null;
  const reply = (data) =>
    cloud.fail
      ? { data: null, error: cloud.fail.error, status: cloud.fail.status }
      : { data, error: null, status: 200 };
  // Una petición colgada solo termina cuando se aborta su señal, como un fetch real.
  const hung = () =>
    new Promise((resolve) => {
      const abort = () =>
        resolve({ data: null, error: { message: "AbortError: aborted" }, status: 0 });
      if (signal?.aborted) {
        abort();
      }
      signal?.addEventListener("abort", abort, { once: true });
    });
  const run = () => {
    if (cloud.hang) {
      return hung();
    }
    if (cloud.fail) {
      return reply();
    }
    if (op === "upsert") {
      cloud.pushes.push(payload);
      const stored = cloud.rows.get(payload.id);
      // Como el trigger de la base: una escritura más antigua no cambia nada.
      if (stored && Date.parse(payload.updated_at) < Date.parse(stored.updated_at)) {
        return reply([]);
      }
      cloud.rows.set(payload.id, { ...payload });
      return reply([{ id: payload.id }]);
    }
    return reply([...cloud.rows.values()]);
  };
  const builder = {
    select() {
      op ??= "select";
      return builder;
    },
    upsert(row) {
      op = "upsert";
      payload = row;
      return builder;
    },
    order: () => builder,
    abortSignal(value) {
      signal = value;
      return builder;
    },
    then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
  };
  return builder;
}

// Por defecto hay una sesión de un miembro autorizado, para que el resto de
// tests entren en la app sin pasar por el login.
export function resetFakeSupabase() {
  authListener = null;
  fakeSupabase.auth.getSession.mockReset().mockResolvedValue({
    data: { session: fakeSession },
  });
  fakeSupabase.auth.signInWithPassword.mockReset();
  fakeSupabase.auth.signOut.mockReset().mockResolvedValue({ error: null });
  fakeSupabase.auth.onAuthStateChange.mockReset().mockImplementation((callback) => {
    authListener = callback;
    return { data: { subscription: { unsubscribe() {} } } };
  });
  fakeSupabase.rpc.mockReset().mockResolvedValue({ data: true, error: null });
  fakeSupabase.from.mockReset().mockImplementation(budgetsTable);
  cloud.rows.clear();
  cloud.fail = null;
  cloud.hang = false;
  cloud.pushes = [];
}

export const noSession = () =>
  fakeSupabase.auth.getSession.mockResolvedValue({ data: { session: null } });

// Simula un evento de Supabase Auth (p. ej. la sesión caduca).
export const emitAuthEvent = (event, session = null) => authListener?.(event, session);
