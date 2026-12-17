// Public Supabase settings. Both values are safe to ship to the browser:
// the publishable key only allows what the row-level security policies allow.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '';

// Private bucket for studio projects (projects/{id}/...) and raw video
// uploads (uploads/{uid}/...).
export const STUDIO_BUCKET = 'studio';
// Public bucket shared with webkit-wallpaper-website for published themes.
export const THEMES_BUCKET = 'themes';

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
}
