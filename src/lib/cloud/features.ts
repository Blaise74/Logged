import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import { getAiConsent } from '../ai-consent';
import { decode, encode, findMatch, withSignature } from '../buddy-core';
import { newId, saveDive } from '../db';
import { identity } from '../identity';
import { importFile } from '../import';
import { mediaUri } from '../media';
import type { Dive, ParsedDive } from '../types';
import { cloudFetch, cloudJson } from './client';
import { cloudUrl } from './config';
import { toB64 } from './core';

// ---------- Fish ID ----------

export interface FishGuess { name: string; scientific: string; confidence: 'high' | 'medium' | 'low' }

/** Sends one photo (made smaller first) to be named. The photo isn't kept on the server. */
export async function identifyFish(db: SQLiteDatabase, storedPhoto: string, region?: string): Promise<FishGuess[]> {
  if (!(await getAiConsent(db, 'fish'))) throw new Error('Fish ID isn’t allowed yet');
  const ref = await ImageManipulator.manipulate(mediaUri(storedPhoto)).resize({ width: 1568 }).renderAsync();
  const small = await ref.saveAsync({ compress: 0.8, format: SaveFormat.JPEG, base64: true });
  const out = await cloudJson<{ species: FishGuess[] }>(db, 'POST', '/v1/fish', { image: small.base64, mediaType: 'image/jpeg', region });
  return out.species ?? [];
}

// ---------- Voice notes to text ----------

export async function transcribe(db: SQLiteDatabase, storedAudio: string): Promise<string> {
  if (!(await getAiConsent(db, 'voice'))) throw new Error('Voice to text isn’t allowed yet');
  const audio = await new File(mediaUri(storedAudio)).base64();
  const out = await cloudJson<{ text: string }>(db, 'POST', '/v1/voice', { audio });
  return out.text;
}

// ---------- Live buddy sync ----------

/** Buddies you've swapped dives with in person: their name and key, newest first. */
export function knownBuddies(dives: Dive[]): { name: string; key: string }[] {
  const seen = new Map<string, { name: string; key: string; at: string }>();
  for (const d of dives) for (const s of d.signatures ?? []) {
    const prev = seen.get(s.key);
    if (!prev || s.at > prev.at) seen.set(s.key, { name: s.name, key: s.key, at: s.at });
  }
  return [...seen.values()].sort((a, b) => b.at.localeCompare(a.at)).map(({ name, key }) => ({ name, key }));
}

export async function sendToBuddy(db: SQLiteDatabase, d: Dive, to: string) {
  const me = await identity(db);
  await cloudJson(db, 'POST', '/v1/buddy/send', { to, name: me.name, payload: encode(d, me.name, me.secret, me.key) });
}

/** Takes in dives buddies sent you: signs the matching dive in your log, or adds theirs. */
export async function receiveFromBuddies(db: SQLiteDatabase, dives: Dive[]): Promise<{ added: number; signed: number; names: string[] }> {
  const { dives: inbox } = await cloudJson<{ dives: { id: string; payload: string }[] }>(db, 'GET', '/v1/buddy/inbox');
  let added = 0, signed = 0;
  const names = new Set<string>();
  const log = [...dives];
  for (const m of inbox) {
    const got = decode(m.payload);
    if (!got.ok || !got.verified) continue;
    names.add(got.payload.n);
    const mine = findMatch(log, got.dive.start);
    if (mine) {
      const next = withSignature(mine, got.payload);
      await saveDive(db, next);
      log[log.indexOf(mine)] = next;
      signed++;
    } else {
      const number = log.reduce((mx, d) => Math.max(mx, d.number ?? 0), 0) + 1;
      const d = withSignature({ ...got.dive, id: newId(), number, buddy: undefined }, got.payload);
      await saveDive(db, d);
      log.push(d);
      added++;
    }
  }
  if (inbox.length) await cloudJson(db, 'POST', '/v1/buddy/ack', { ids: inbox.map((m) => m.id) });
  return { added, signed, names: [...names] };
}

// ---------- Garmin ----------

export async function garminConnectUrl(db: SQLiteDatabase): Promise<string> {
  return (await cloudJson<{ url: string }>(db, 'POST', '/v1/garmin/connect')).url;
}

export async function garminStatus(db: SQLiteDatabase) {
  return cloudJson<{ linked: boolean; files: { id: string; name: string }[] }>(db, 'GET', '/v1/garmin/files');
}

/** Downloads dives Garmin has sent and returns them parsed, ready for the usual import. */
export async function garminPull(db: SQLiteDatabase): Promise<ParsedDive[]> {
  const { files } = await garminStatus(db);
  const out: ParsedDive[] = [];
  for (const f of files) {
    const res = await cloudFetch(db, 'GET', `/v1/garmin/file/${f.id}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    try { out.push(...importFile(bytes, `${f.name || 'garmin'}.fit`).dives); } catch { /* not a dive (a run or a swim) */ }
  }
  return out;
}

export const garminDisconnect = (db: SQLiteDatabase) => cloudJson(db, 'POST', '/v1/garmin/disconnect');

// ---------- Shop stamps ----------

export async function shopVerified(key: string): Promise<{ known: boolean; name?: string; place?: string; verified?: boolean }> {
  const base = cloudUrl();
  if (!base) return { known: false };
  try {
    return (await (await fetch(`${base}/v1/shops/${key}`)).json()) as { known: boolean; name?: string; verified?: boolean };
  } catch {
    return { known: false };
  }
}

export { toB64 };
