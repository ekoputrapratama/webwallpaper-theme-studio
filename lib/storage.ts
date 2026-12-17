import fs from 'node:fs';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import { STUDIO_BUCKET } from './supabase/config';
import { getAdminSupabase, isSupabaseAdminConfigured } from './supabase/server';
import { mimeFor } from './mime';

export function isRemoteStorageConfigured(): boolean {
  return isSupabaseAdminConfigured();
}

function bucket() {
  return getAdminSupabase().storage.from(STUDIO_BUCKET);
}

// Video uploads reach the server as a storage path inside the studio bucket
// ("uploads/{uid}/..."). A full Supabase object URL is accepted too.
export function storagePathFromUrl(url: string): string | null {
  const raw = String(url || '').trim();
  if (!raw) return null;
  if (raw.startsWith('uploads/')) return raw;
  try {
    const { pathname } = new URL(raw);
    const m = pathname.match(/\/storage\/v1\/object\/(?:authenticated\/|public\/|sign\/)?([^/]+)\/(.+)$/);
    if (!m || m[1] !== STUDIO_BUCKET) return null;
    return decodeURIComponent(m[2]);
  } catch {
    return null;
  }
}

export function tmpFileNameFromUrl(url: string, fallback = 'video.mp4'): string {
  const p = storagePathFromUrl(url);
  const name = p ? p.split('/').pop() : '';
  return name && name.trim() ? name : fallback;
}

// Downloads a video the user uploaded from the browser. Only paths inside the
// caller's own uploads/{uid}/ folder are accepted.
export async function downloadUrlToFile(url: string, dest: string, uid: string): Promise<void> {
  const storagePath = storagePathFromUrl(url);
  if (!storagePath || storagePath.includes('..') || !storagePath.startsWith(`uploads/${uid}/`)) {
    throw new Error('Failed to download uploaded video (not an upload of this account)');
  }
  const { data, error } = await bucket().download(storagePath);
  if (error || !data) {
    throw new Error(`Failed to download uploaded video (path=${storagePath}, ${error?.message || 'not found'})`);
  }
  const tmp = `${dest}.part`;
  await pipeline(
    Readable.fromWeb(data.stream() as unknown as NodeWebReadableStream),
    createWriteStream(tmp)
  );
  fs.renameSync(tmp, dest);
}

export interface StorageObject {
  pathname: string;
  size: number;
}

export async function storagePut(storagePath: string, data: Buffer): Promise<void> {
  const { error } = await bucket().upload(storagePath, data, {
    upsert: true,
    contentType: mimeFor(storagePath) || 'application/octet-stream',
  });
  if (error) throw new Error(`Storage upload failed (${storagePath}): ${error.message}`);
}

// Supabase lists one folder level at a time, so walk sub-folders.
export async function storageList(prefix: string): Promise<StorageObject[]> {
  const out: StorageObject[] = [];
  const walk = async (folder: string) => {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await bucket().list(folder, { limit: 1000, offset });
      if (error) throw new Error(`Storage list failed (${folder}): ${error.message}`);
      const items = data || [];
      for (const item of items) {
        const full = folder ? `${folder}/${item.name}` : item.name;
        if (item.id === null) {
          await walk(full);
        } else {
          out.push({ pathname: full, size: Number(item.metadata?.size ?? 0) });
        }
      }
      if (items.length < 1000) break;
    }
  };
  await walk(prefix.replace(/\/+$/, ''));
  return out;
}

export async function storageRead(
  storagePath: string
): Promise<{ stream: Readable; size: number } | null> {
  const { data, error } = await bucket().download(storagePath);
  if (error || !data) return null;
  return {
    stream: Readable.fromWeb(data.stream() as unknown as NodeWebReadableStream),
    size: data.size,
  };
}

export async function storageDelete(storagePath: string): Promise<void> {
  if (!storagePath) return;
  const { error } = await bucket().remove([storagePath]);
  if (error) throw new Error(`Storage delete failed (${storagePath}): ${error.message}`);
}
