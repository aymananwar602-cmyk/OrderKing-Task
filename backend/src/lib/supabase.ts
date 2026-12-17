import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import type { Database } from '../types/database.js';

export type Db = SupabaseClient<Database>;

const stateless = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/**
 * Bypasses row level security. Used only where that is the point: reading QR tokens for
 * admins, writing to the private photo bucket, and background jobs.
 */
export const serviceDb: Db = createClient<Database>(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: stateless,
});

/** A fresh client per sign-in, so one person's session never leaks into another request. */
export const createAuthClient = (): Db =>
  createClient<Database>(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { auth: stateless });

/** Queries run as the signed-in user, so row level security applies behind the API's own checks. */
export const createUserDb = (accessToken: string): Db =>
  createClient<Database>(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { accessToken: async () => accessToken });

export const tokenVerifier = createAuthClient();
