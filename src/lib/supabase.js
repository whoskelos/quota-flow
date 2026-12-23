import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(url && publishableKey);

// Solo se usa la clave publicable: la seguridad la dan el login y las políticas
// RLS de la base de datos, no el secreto de la clave.
export const supabase = isSupabaseConfigured
  ? createClient(url, publishableKey)
  : null;
