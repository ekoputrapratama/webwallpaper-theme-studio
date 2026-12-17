import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';

function requiresAuth(pathname: string): boolean {
  if (pathname === '/login' || pathname.startsWith('/login')) return false;
  if (pathname.startsWith('/auth/')) return false;
  if (pathname === '/api/auth/session' || pathname.startsWith('/api/auth/session')) return false;
  if (
    pathname === '/' ||
    pathname.startsWith('/editor/') ||
    pathname.startsWith('/p/')
  ) {
    return true;
  }
  if (pathname.startsWith('/api/projects')) return true;
  return false;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Without Supabase settings the app runs in local mode (single 'local' user).
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return NextResponse.next();

  // Refresh the Supabase session on every request so server routes always see
  // a valid access token, and pass any updated cookies on.
  let response = NextResponse.next({ request: req });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return req.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => req.cookies.set(name, value));
        response = NextResponse.next({ request: req });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers || {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  if (!requiresAuth(pathname) || signedIn) return response;

  if (pathname.startsWith('/api')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const login = new URL('/login', req.url);
  if (pathname !== '/') login.searchParams.set('next', pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/', '/login', '/auth/:path*', '/editor/:path*', '/p/:path*', '/api/:path*'],
};
