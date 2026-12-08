import { getRandomBytes } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { getKv, setKv } from '../db';
import { identity } from '../identity';
import { cloudJson } from './client';
import { backupKey, hashOf, open, plan, seal, type LocalRecord, type SyncState } from './core';

/**
 * Backup and sync. Every dive, gear item, kit, packing list and setting is
 * encrypted on the phone before it's sent, with a key only your phones have.
 * Last change wins. Photos and voice notes stay on the phone for now.
 */
const TABLES: { kind: LocalRecord['kind']; table: string }[] = [
  { kind: 'dive', table: 'dives' }, { kind: 'gear', table: 'gear' }, { kind: 'kit', table: 'kits' }, { kind: 'pack', table: 'packs' },
];
/** Settings that belong to this phone, never synced. */
const LOCAL_ONLY = /^(cloud|signing|agreed|surface|widget|tester)/;

async function readLocal(db: SQLiteDatabase): Promise<LocalRecord[]> {
  const out: LocalRecord[] = [];
  for (const { kind, table } of TABLES) {
    const rows = await db.getAllAsync<{ id: string; json: string }>(`SELECT id, json FROM ${table}`);
    for (const r of rows) out.push({ kind, id: r.id, json: r.json });
  }
  const kv = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM kv');
  for (const r of kv) if (!LOCAL_ONLY.test(r.key)) out.push({ kind: 'kv', id: r.key, json: r.value });
  return out;
}

async function writeLocal(db: SQLiteDatabase, kind: LocalRecord['kind'], id: string, json: string | null) {
  if (kind === 'kv') {
    if (LOCAL_ONLY.test(id)) return;
    if (json === null) await db.runAsync('DELETE FROM kv WHERE key = ?', id);
    else await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', id, json);
    return;
  }
  const table = TABLES.find((t) => t.kind === kind)?.table;
  if (!table) return;
  if (json === null) await db.runAsync(`DELETE FROM ${table} WHERE id = ?`, id);
  else if (kind === 'dive') await db.runAsync('INSERT OR REPLACE INTO dives (id, start, json) VALUES (?, ?, ?)', id, (JSON.parse(json) as { start: string }).start, json);
  else await db.runAsync(`INSERT OR REPLACE INTO ${table} (id, json) VALUES (?, ?)`, id, json);
}

export interface SyncResult { sent: number; received: number; at: string }

export async function syncNow(db: SQLiteDatabase): Promise<SyncResult> {
  const me = await identity(db);
  const key = backupKey(me.secret);
  const state = await getKv<SyncState>(db, 'cloudSync', { cursor: 0, hashes: {} });
  const local = await readLocal(db);
  const { changed, deleted, dirty } = plan(local, state);

  // 1. Take in changes from your other phones, except records changed here since the last sync.
  let received = 0, cursor = state.cursor, more = true;
  while (more) {
    const page = await cloudJson<{ records: { kind: LocalRecord['kind']; id: string; deleted: boolean; blob?: string }[]; cursor: number; more: boolean }>(
      db, 'GET', `/v1/records?since=${cursor}`);
    for (const r of page.records) {
      const k = `${r.kind}:${r.id}`;
      if (dirty.has(k)) continue;
      if (r.deleted || !r.blob) {
        if (state.hashes[k]) { await writeLocal(db, r.kind, r.id, null); delete state.hashes[k]; received++; }
        continue;
      }
      let json: string;
      try { json = open(key, r.blob); } catch { continue; }
      const h = hashOf(json);
      if (state.hashes[k] !== h) { await writeLocal(db, r.kind, r.id, json); state.hashes[k] = h; received++; }
    }
    cursor = page.cursor;
    more = page.more;
  }

  // 2. Send what changed here, in batches.
  const out = [
    ...changed.map((r) => ({ kind: r.kind, id: r.id, blob: seal(key, r.json, getRandomBytes(24)) })),
    ...deleted.map((r) => ({ kind: r.kind, id: r.id, deleted: true })),
  ];
  for (let i = 0; i < out.length; i += 100) {
    await cloudJson(db, 'POST', '/v1/records', { records: out.slice(i, i + 100) });
  }
  for (const r of changed) state.hashes[`${r.kind}:${r.id}`] = hashOf(r.json);
  for (const r of deleted) delete state.hashes[`${r.kind}:${r.id}`];

  state.cursor = cursor;
  await setKv(db, 'cloudSync', state);
  const at = new Date().toISOString();
  await setKv(db, 'cloudLastSync', at);
  return { sent: out.length, received, at };
}
