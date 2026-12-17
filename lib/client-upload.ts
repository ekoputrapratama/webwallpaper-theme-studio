'use client';

import { STUDIO_BUCKET, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '@/lib/supabase/config';
import { getBrowserSupabase } from '@/lib/supabase/browser';

// kind 'blob': the video is already in storage; `url` holds its storage path
// (uploads/{uid}/...), which the server downloads.
export type VideoUpload =
  | { kind: 'blob'; url: string }
  | { kind: 'multipart'; file: File; reason?: string };

export const MULTIPART_SAFE_LIMIT = 4 * 1024 * 1024;

// Uploads with XMLHttpRequest so the editor can show progress
// (supabase-js upload() has no progress callback).
function putWithProgress(
  path: string,
  file: File,
  accessToken: string,
  onProgress: (percentage: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const encoded = path.split('/').map(encodeURIComponent).join('/');
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${SUPABASE_URL}/storage/v1/object/${STUDIO_BUCKET}/${encoded}`);
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.setRequestHeader('apikey', SUPABASE_PUBLISHABLE_KEY);
    xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / Math.max(e.total, 1)) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else {
        let msg = `HTTP ${xhr.status}`;
        try {
          const body = JSON.parse(xhr.responseText) as { message?: string; error?: string };
          msg = body.message || body.error || msg;
        } catch {
          // keep the status text
        }
        reject(new Error(msg));
      }
    };
    xhr.onerror = () => reject(new Error('network error'));
    xhr.send(file);
  });
}

export async function uploadVideoToStorage(
  file: File,
  onProgress: (percentage: number) => void
): Promise<VideoUpload> {
  const supabase = getBrowserSupabase();
  if (!supabase) {
    return {
      kind: 'multipart',
      file,
      reason:
        'Supabase is not configured in this build (missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY). Set them and redeploy so videos upload straight to storage.',
    };
  }

  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (!session) {
    return { kind: 'multipart', file, reason: 'You are signed out, so the video cannot be uploaded to cloud storage. Sign in again and retry.' };
  }

  try {
    const uid = session.user.id;
    const ext = file.name.includes('.') ? `.${file.name.split('.').pop()}` : '.mp4';
    const storagePath = `uploads/${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`;
    await putWithProgress(storagePath, file, session.access_token, onProgress);
    return { kind: 'blob', url: storagePath };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[upload] Supabase Storage upload failed (${message}), falling back to direct upload.`, err);
    return {
      kind: 'multipart',
      file,
      reason: `Supabase Storage upload failed (${message}). Check that the "studio" bucket exists, that its upload policy is applied, and that the file is under the project's upload size limit.`,
    };
  }
}
