import { isSupabaseConfigured } from './supabase/config';
import { createServerSupabase } from './supabase/server';

export type RequestUser = { uid: string; email: string | null; name: string | null };

export async function getRequestUser(): Promise<RequestUser | null> {
  if (!isSupabaseConfigured()) {
    return { uid: 'local', email: null, name: null };
  }
  try {
    const supabase = await createServerSupabase();
    // getClaims verifies the access token's signature, unlike getSession.
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims?.sub) return null;
    const claims = data.claims as Record<string, unknown>;
    const meta = (claims.user_metadata || {}) as Record<string, unknown>;
    const name = meta.full_name || meta.name || meta.display_name || null;
    return {
      uid: String(claims.sub),
      email: claims.email ? String(claims.email) : null,
      name: name ? String(name) : null,
    };
  } catch {
    return null;
  }
}
