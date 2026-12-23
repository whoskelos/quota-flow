import { beforeEach, vi } from "vitest";
import { resetFakeSupabase } from "./fakeSupabase";

vi.mock("@/lib/supabase", async () => {
  const { fakeSupabase } = await import("./fakeSupabase");
  return { supabase: fakeSupabase, isSupabaseConfigured: true };
});

beforeEach(() => {
  localStorage.clear();
  resetFakeSupabase();
});
