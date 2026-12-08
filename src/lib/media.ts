import { Directory, File, Paths } from 'expo-file-system';
import { newId } from './db';

/**
 * Photos and recordings live in the app's documents folder. We store only the
 * path inside it ("gear/abc.jpg"), because the folder's absolute location
 * changes when iOS updates or restores the app.
 */
export function keep(uri: string, folder: string, fallbackExt = 'jpg'): string {
  const dir = new Directory(Paths.document, folder);
  dir.create({ idempotent: true, intermediates: true });
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase();
  const name = `${newId()}.${ext && ext.length <= 4 && /^[a-z0-9]+$/.test(ext) ? ext : fallbackExt}`;
  new File(uri).copy(new File(dir, name));
  return `${folder}/${name}`;
}

/** Where a kept file is now. Older builds stored absolute URIs; their last two segments are the stored path. */
export function mediaUri(stored: string): string {
  const rel = stored.includes('://') || stored.startsWith('/') ? stored.split('/').slice(-2).join('/') : stored;
  return new File(Paths.document, rel).uri;
}

export function discard(stored: string) {
  try {
    const f = new File(mediaUri(stored));
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
}
