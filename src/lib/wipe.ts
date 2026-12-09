import { Directory, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import type { SQLiteDatabase } from 'expo-sqlite';
import { cloudFetch } from './cloud/client';
import { cloudConfigured } from './cloud/config';
import { getKv } from './db';
import { stopSurfaceTimer } from './widgets';

/**
 * Deletes everything Logged keeps on this phone: dives, sites, gear, settings,
 * photos, voice notes and the buddy signing key. The database file itself
 * stays (empty), so the app keeps working.
 */
export async function wipeEverything(db: SQLiteDatabase) {
  // Logged Pro: delete the backup, buddy dives and Garmin link on the server too, while this phone's key still exists.
  if (cloudConfigured() && ((await getKv<string | null>(db, 'cloudLastSync', null)) || (await getKv<unknown>(db, 'account', null)))) {
    try { await cloudFetch(db, 'POST', '/v1/forget'); } catch { /* Offline: covered by asking us in the privacy policy. */ }
  }
  await db.execAsync('DELETE FROM dives; DELETE FROM kv; DELETE FROM gear; DELETE FROM kits; DELETE FROM packs;');
  try {
    for (const entry of new Directory(Paths.document).list()) {
      if (entry instanceof Directory && entry.name === 'SQLite') continue;
      try { entry.delete(); } catch { /* Skip anything the system holds open. */ }
    }
  } catch { /* No documents folder yet. */ }
  try { await SecureStore.deleteItemAsync('logged.signing-key'); } catch { /* Not in a signed build. */ }
  try { await stopSurfaceTimer(); } catch { /* No timer running. */ }
}
