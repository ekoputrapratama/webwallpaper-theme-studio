export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { isSupabaseConfigured } from '@/lib/supabase/config';
import { isSupabaseAdminConfigured } from '@/lib/supabase/server';
import { remoteEnabled } from '@/lib/persist';

export async function GET() {
  const onVercel = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);
  return Response.json({
    ok: true,
    storage: {
      mode: remoteEnabled() ? 'supabase (durable)' : 'local /tmp (ephemeral)',
      onVercel,
      supabaseConfigured: isSupabaseConfigured(),
      supabaseServerKeySet: isSupabaseAdminConfigured(),
    },
  });
}
