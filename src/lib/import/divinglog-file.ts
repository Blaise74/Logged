import { Directory, File, Paths } from 'expo-file-system';
import { openDatabaseAsync } from 'expo-sqlite';
import type { ParsedDive } from '../types';
import { parseDivingLog, type Row } from './divinglog';

/** True for an SQLite database file, which is what Diving Log saves (.sql or .db). */
export const isSqlite = (b: Uint8Array) => b.length > 16 && new TextDecoder().decode(b.subarray(0, 15)) === 'SQLite format 3';

/** Opens a Diving Log database the person picked, reads its logbook, and removes the temporary copy. */
export async function readDivingLogFile(uri: string, name: string): Promise<ParsedDive[]> {
  const dir = new Directory(Paths.document, 'SQLite');
  dir.create({ idempotent: true, intermediates: true });
  const tmp = new File(dir, 'divinglog-import.db');
  if (tmp.exists) tmp.delete();
  new File(uri).copy(tmp);
  const db = await openDatabaseAsync('divinglog-import.db', { useNewConnection: true });
  try {
    const all = async (table: string): Promise<Row[]> => {
      try { return await db.getAllAsync<Row>(`SELECT * FROM ${table}`); } catch { return []; }
    };
    const logbook = await all('Logbook');
    if (!logbook.length) throw new Error('This database has no Diving Log logbook in it');
    return parseDivingLog({ logbook, divetype: await all('Divetype'), equipment: await all('Equipment'), shop: await all('Shop'), trip: await all('Trip') }, name);
  } finally {
    await db.closeAsync();
    try { tmp.delete(); } catch { /* Already gone. */ }
  }
}
