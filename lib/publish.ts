import { THEMES_BUCKET } from './supabase/config';
import { getAdminSupabase, isSupabaseAdminConfigured } from './supabase/server';
import { slugify, type ThemeMeta } from './themes';

// Published themes go to the same Supabase project as webkit-wallpaper-website:
// a row in public.themes and two files in the public "themes" bucket, under the
// publisher's own folder ({uid}/{slug}-{ts}/...).

export type PublishInput = {
  uid: string;
  meta: ThemeMeta;
  tags: string[];
  donationUrl: string;
  zip: Buffer;
  thumbnail: Buffer;
  themeId?: string | null;
};

export type PublishResult = { id: string; wallpaperUrl: string; thumbnailUrl: string };

function storagePathFromPublicUrl(url: string): string | null {
  const m = new RegExp(`/storage/v1/object/public/${THEMES_BUCKET}/([^?]+)`).exec(url || '');
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return null;
  }
}

export async function publishTheme(input: PublishInput): Promise<PublishResult> {
  if (!isSupabaseAdminConfigured()) {
    throw new Error('Publishing requires Supabase to be configured on the server (SUPABASE_SECRET_KEY).');
  }

  const supabase = getAdminSupabase();
  const bucket = supabase.storage.from(THEMES_BUCKET);

  let existing: { user_id: string; thumbnail_url: string | null } | null = null;
  if (input.themeId) {
    const { data, error } = await supabase
      .from('themes')
      .select('user_id, thumbnail_url')
      .eq('id', input.themeId)
      .maybeSingle();
    if (error) throw new Error(`Could not read the published theme: ${error.message}`);
    if (data) {
      if (data.user_id && String(data.user_id) !== input.uid) {
        throw new Error('This published theme belongs to another account and cannot be updated.');
      }
      existing = data;
    }
  }

  let base = `${input.uid}/${slugify(input.meta.name)}-${Date.now()}`;
  if (existing) {
    const thumbPath = storagePathFromPublicUrl(String(existing.thumbnail_url || ''));
    // Reuse the old folder only if it is the publisher's own.
    if (thumbPath && thumbPath.startsWith(`${input.uid}/`)) {
      const slash = thumbPath.lastIndexOf('/');
      if (slash > 0) base = thumbPath.slice(0, slash);
    }
  }

  const thumbPath = `${base}/thumbnail.gif`;
  const zipPath = `${base}/wallpaper.zip`;

  const up1 = await bucket.upload(thumbPath, input.thumbnail, {
    upsert: true,
    contentType: 'image/gif',
    cacheControl: '31536000',
  });
  if (up1.error) throw new Error(`Thumbnail upload failed: ${up1.error.message}`);
  const up2 = await bucket.upload(zipPath, input.zip, {
    upsert: true,
    contentType: 'application/zip',
    cacheControl: '31536000',
  });
  if (up2.error) throw new Error(`Theme upload failed: ${up2.error.message}`);

  // The files are cached for a year, so a version query makes an updated
  // theme show its new files straight away.
  const v = `?v=${Date.now()}`;
  const thumbnailUrl = bucket.getPublicUrl(thumbPath).data.publicUrl + v;
  const wallpaperUrl = bucket.getPublicUrl(zipPath).data.publicUrl + v;

  const themeData = {
    // Same limits as the themes table's checks.
    name: (input.meta.name || '').trim().slice(0, 100) || 'Untitled',
    description: (input.meta.description || '').slice(0, 1000),
    author: (input.meta.author || '').trim().slice(0, 100) || 'Anonymous',
    user_id: input.uid,
    thumbnail_url: thumbnailUrl,
    wallpaper_url: wallpaperUrl,
    type: 'theme',
    tags: Array.isArray(input.tags) ? input.tags.slice(0, 20) : [],
    donation_url: input.donationUrl || '',
    updated_at: new Date().toISOString(),
  };

  let id: string;
  if (existing && input.themeId) {
    const { error } = await supabase
      .from('themes')
      .update(themeData)
      .eq('id', input.themeId)
      .eq('user_id', input.uid);
    if (error) throw new Error(`Could not update the published theme: ${error.message}`);
    id = input.themeId;
  } else {
    const { data, error } = await supabase.from('themes').insert(themeData).select('id').single();
    if (error || !data) throw new Error(`Could not publish the theme: ${error?.message || 'no row'}`);
    id = String(data.id);
  }

  return { id, wallpaperUrl, thumbnailUrl };
}
