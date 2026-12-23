import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { supabase } from "@/lib/supabase";

const MEMBER_CACHE_PREFIX = "quota-flow:member:";

const readMemberCache = (userId) => {
  try {
    return localStorage.getItem(MEMBER_CACHE_PREFIX + userId) === "1";
  } catch {
    return false;
  }
};
const writeMemberCache = (userId, isMember) => {
  try {
    if (isMember) {
      localStorage.setItem(MEMBER_CACHE_PREFIX + userId, "1");
    } else {
      localStorage.removeItem(MEMBER_CACHE_PREFIX + userId);
    }
  } catch {
    // sin acceso al almacenamiento: solo se pierde el uso sin conexión
  }
};

const MESSAGES = {
  invalid: "El email o la contraseña no son correctos.",
  notMember: "Esta cuenta no tiene acceso a esta aplicación.",
  offline: "No se pudo conectar. Revisa tu conexión e inténtalo de nuevo.",
  generic: "No se pudo iniciar sesión. Inténtalo de nuevo.",
  notConfigured:
    "Falta la configuración de Supabase (VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY).",
};

// Sesión de Supabase Auth. Estar autenticado no basta: la cuenta tiene que estar
// además en `budget_members` (el proyecto comparte Auth con otras aplicaciones).
export const useAuthStore = defineStore("auth", () => {
  const session = ref(null);
  const isMember = ref(false);
  const initialized = ref(false);
  let initPromise = null;

  const isSignedIn = computed(() => Boolean(session.value) && isMember.value);
  const email = computed(() => session.value?.user?.email ?? "");

  // Devuelve true/false si la base responde y null si no se pudo comprobar.
  const fetchMembership = async () => {
    const { data, error } = await supabase.rpc("is_budget_member");
    return error ? null : data === true;
  };

  // Sin conexión se confía en una comprobación anterior de este mismo usuario;
  // la base de datos sigue aplicando sus políticas en cada petición.
  const resolveMembership = async (userId) => {
    const result = await fetchMembership();
    if (result === null) {
      return readMemberCache(userId);
    }
    writeMemberCache(userId, result);
    return result;
  };

  const clear = () => {
    session.value = null;
    isMember.value = false;
  };

  const init = () => {
    if (!initPromise) {
      initPromise = (async () => {
        if (!supabase) {
          initialized.value = true;
          return;
        }
        // No se hacen peticiones dentro de este callback (bloquearía el cliente).
        supabase.auth.onAuthStateChange((event, newSession) => {
          if (event === "SIGNED_OUT" || !newSession) {
            clear();
          } else {
            session.value = newSession;
          }
        });
        const { data } = await supabase.auth.getSession();
        if (data?.session) {
          session.value = data.session;
          isMember.value = await resolveMembership(data.session.user.id);
          if (!isMember.value) {
            await supabase.auth.signOut();
            clear();
          }
        }
        initialized.value = true;
      })();
    }
    return initPromise;
  };

  // Devuelve un mensaje de error, o null si se ha iniciado sesión.
  const signIn = async (emailValue, password) => {
    if (!supabase) {
      return MESSAGES.notConfigured;
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailValue.trim(),
      password,
    });
    if (error) {
      if (error.status === 400 || error.code === "invalid_credentials") {
        return MESSAGES.invalid;
      }
      return error.name === "AuthRetryableFetchError" || !error.status
        ? MESSAGES.offline
        : MESSAGES.generic;
    }
    const member = await fetchMembership();
    if (member === null) {
      await supabase.auth.signOut();
      clear();
      return MESSAGES.offline;
    }
    if (!member) {
      await supabase.auth.signOut();
      clear();
      return MESSAGES.notMember;
    }
    writeMemberCache(data.session.user.id, true);
    session.value = data.session;
    isMember.value = true;
    return null;
  };

  const signOut = async () => {
    const userId = session.value?.user?.id;
    if (userId) {
      writeMemberCache(userId, false);
    }
    clear();
    await supabase?.auth.signOut();
  };

  return { session, email, isSignedIn, initialized, init, signIn, signOut };
});
