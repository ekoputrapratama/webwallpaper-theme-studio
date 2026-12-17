import { getRequestUser } from '@/lib/auth';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Sign-in happens in the browser with Supabase Auth, which stores the session
// in cookies. This route only reports who is signed in and signs out.

export async function GET() {
  const user = await getRequestUser();
  return Response.json({ user });
}

export async function DELETE() {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabase();
    await supabase.auth.signOut().catch(() => {});
  }
  return Response.json({ ok: true });
}
