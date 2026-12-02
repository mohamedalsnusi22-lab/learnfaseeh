// Supabase client for the standalone (Vercel) build: login + cross-device
// progress sync.
//
// The publishable (anon) key below is safe to ship in the client bundle:
// it only identifies the project, and row-level security on
// public.user_progress restricts every user to their own row. Override the
// values at build time with VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
// (e.g. Vercel environment variables) when pointing at another project.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const FALLBACK_URL = "https://icjqvcfvvzmzhvztybmo.supabase.co";
const FALLBACK_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImljanF2Y2Z2dnptemh2enR5Ym1vIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyMzc3NzQsImV4cCI6MjExMTgxMzc3NH0.buEfKGLgIWlFaMtR4MROAxttVh3e8PQneSlZUl5SN44";

function env(name: string): string | undefined {
  try {
    const value = (
      import.meta as unknown as { env?: Record<string, string | undefined> }
    ).env?.[name];
    return value && value.length > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

export const SUPABASE_URL = env("VITE_SUPABASE_URL") ?? FALLBACK_URL;
export const SUPABASE_ANON_KEY =
  env("VITE_SUPABASE_ANON_KEY") ?? FALLBACK_ANON_KEY;

export const supabase: SupabaseClient = createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
);
