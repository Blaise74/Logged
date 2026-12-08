import type { SQLiteDatabase } from 'expo-sqlite';
import { downsample } from './dive-math';
import { isSameDive } from './import';
import type { Dive, ParsedDive } from './types';

export async function migrate(db: SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS dives (id TEXT PRIMARY KEY NOT NULL, start TEXT NOT NULL, json TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS dives_start ON dives (start);
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS gear (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS kits (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS packs (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL);
  `);
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export async function allDives(db: SQLiteDatabase): Promise<Dive[]> {
  const rows = await db.getAllAsync<{ json: string }>('SELECT json FROM dives ORDER BY start DESC');
  return rows.map((r) => JSON.parse(r.json) as Dive);
}

export async function saveDive(db: SQLiteDatabase, d: Dive) {
  await db.runAsync('INSERT OR REPLACE INTO dives (id, start, json) VALUES (?, ?, ?)', d.id, d.start, JSON.stringify(d));
}

export async function deleteDive(db: SQLiteDatabase, id: string) {
  await db.runAsync('DELETE FROM dives WHERE id = ?', id);
}

/** Split parsed dives into new ones and ones already in the log. */
export function sortOutDuplicates(parsed: ParsedDive[], existing: Dive[]) {
  const fresh: ParsedDive[] = [], dupes: ParsedDive[] = [];
  for (const p of parsed) {
    if (existing.some((e) => isSameDive(e, p)) || fresh.some((f) => isSameDive(f, p))) dupes.push(p);
    else fresh.push(p);
  }
  return { fresh, dupes };
}

/**
 * Save new dives, numbering any that came without a number after the highest one in the log.
 * Dives newer than everything already logged get kitId (your current kit); older history doesn't.
 */
export async function addDives(db: SQLiteDatabase, parsed: ParsedDive[], existing: Dive[], kitId?: string | null) {
  let next = existing.reduce((m, d) => Math.max(m, d.number ?? 0), 0);
  const latest = existing.reduce((m, d) => (d.start > m ? d.start : m), '');
  const sorted = [...parsed].sort((a, b) => a.start.localeCompare(b.start));
  await db.withTransactionAsync(async () => {
    for (const p of sorted) {
      const number = p.number ?? ++next;
      next = Math.max(next, number);
      const kit = kitId && p.start > latest ? { kitId } : {};
      await saveDive(db, { ...p, ...kit, number, id: newId(), samples: downsample(p.samples, 600) });
    }
  });
}

export async function getKv<T>(db: SQLiteDatabase, key: string, fallback: T): Promise<T> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  return row ? (JSON.parse(row.value) as T) : fallback;
}

export async function setKv(db: SQLiteDatabase, key: string, value: unknown) {
  await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', key, JSON.stringify(value));
}

export type DocTable = 'gear' | 'kits' | 'packs';

export async function allDocs<T>(db: SQLiteDatabase, table: DocTable): Promise<T[]> {
  const rows = await db.getAllAsync<{ json: string }>(`SELECT json FROM ${table}`);
  return rows.map((r) => JSON.parse(r.json) as T);
}

export async function saveDoc<T extends { id: string }>(db: SQLiteDatabase, table: DocTable, doc: T) {
  await db.runAsync(`INSERT OR REPLACE INTO ${table} (id, json) VALUES (?, ?)`, doc.id, JSON.stringify(doc));
}

export async function deleteDoc(db: SQLiteDatabase, table: DocTable, id: string) {
  await db.runAsync(`DELETE FROM ${table} WHERE id = ?`, id);
}

export { newId };
