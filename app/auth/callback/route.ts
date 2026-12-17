import { NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Supabase sends the browser here after Google/GitHub sign-in and after a
// password-reset link, with a one-time code to swap for a session cookie.
function safeNext(raw: string | null): string {
  // Only same-site paths, never another host.
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/';
  return raw;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const next = safeNext(url.searchParams.get('next'));

  if (code) {
    const supabase = await createServerSupabase();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, url.origin));
    const login = new URL('/login', url.origin);
    login.searchParams.set('error', error.message);
    return NextResponse.redirect(login);
  }

  const login = new URL('/login', url.origin);
  login.searchParams.set('error', url.searchParams.get('error_description') || 'Sign-in did not complete.');
  return NextResponse.redirect(login);
}
