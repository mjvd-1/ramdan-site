"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

let client: SupabaseClient | null = null;

/** One shared browser client. Row-level security in the database decides what a user may read or change. */
export function supabase(): SupabaseClient {
  if (!isConfigured) throw new Error("Supabase is not set up yet. Add the keys to .env.local.");
  client ??= createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
  return client;
}
