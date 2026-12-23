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
};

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
}

export const noSession = () =>
  fakeSupabase.auth.getSession.mockResolvedValue({ data: { session: null } });

// Simula un evento de Supabase Auth (p. ej. la sesión caduca).
export const emitAuthEvent = (event, session = null) => authListener?.(event, session);
