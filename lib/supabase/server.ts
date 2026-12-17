import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, isSupabaseConfigured } from './config';

// Per-request client that acts as the signed-in user (reads the auth cookies).
// Create a new one for every request.
export async function createServerSupabase(): Promise<SupabaseClient> {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return store.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}

function secretKey(): string {
  // SUPABASE_SECRET_KEY is the new-style secret key (sb_secret_...);
  // SUPABASE_SERVICE_ROLE_KEY is the legacy service_role JWT. Either works.
  return process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}

export function isSupabaseAdminConfigured(): boolean {
  return isSupabaseConfigured() && Boolean(secretKey());
}

let admin: SupabaseClient | null = null;

// Server-only client with the secret key. It bypasses row-level security, so
// every caller must check ownership itself (persist.ts and publish.ts do).
// Never import this from a client component.
export function getAdminSupabase(): SupabaseClient {
  if (!isSupabaseAdminConfigured()) {
    throw new Error('Supabase is not configured on the server (missing SUPABASE_SECRET_KEY).');
  }
  if (!admin) {
    admin = createClient(SUPABASE_URL, secretKey(), {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return admin;
}
