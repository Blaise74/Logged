import type { SQLiteDatabase } from 'expo-sqlite';
import { identity } from '../identity';
import { cloudUrl, type CloudFeature } from './config';
import { signRequest } from './core';

export class CloudError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** A friendly sentence for a failed cloud request. */
export function cloudProblem(e: unknown): string {
  if (e instanceof CloudError) {
    if (e.status === 402) return 'This needs Logged Pro.';
    if (e.status === 404) return 'This isn’t switched on yet.';
    if (e.status === 401) return 'Your phone’s clock looks wrong. Check the date and time, then try again.';
    if (e.status === 413) return 'That’s too big to send.';
    return 'Logged cloud had a problem. Please try again in a moment.';
  }
  return 'Couldn’t reach Logged cloud. Check your connection and try again.';
}

/** A request signed with this phone's key. */
export async function cloudFetch(db: SQLiteDatabase, method: 'GET' | 'POST', path: string, body?: unknown): Promise<Response> {
  const base = cloudUrl();
  if (!base) throw new CloudError(404, 'not set up');
  const me = await identity(db);
  const bytes = body === undefined ? new Uint8Array() : new TextEncoder().encode(JSON.stringify(body));
  const { time, sig } = signRequest(method, path, bytes, me.secret);
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', 'x-logged-key': me.key, 'x-logged-time': time, 'x-logged-sig': sig },
    body: body === undefined ? undefined : bytes,
  });
  if (!res.ok) throw new CloudError(res.status, (await res.text().catch(() => '')) || res.statusText);
  return res;
}

export async function cloudJson<T>(db: SQLiteDatabase, method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  return (await cloudFetch(db, method, path, body)).json() as Promise<T>;
}

let statusCache: { at: number; features: Record<CloudFeature, boolean> } | null = null;

/** Which cloud features the server has switched on. All off when there's no server yet. */
export async function cloudFeatures(): Promise<Record<CloudFeature, boolean>> {
  const none = { backup: false, buddy: false, fish: false, voice: false, garmin: false, stamps: false, huawei: false, account: false, google: false, email: false };
  const base = cloudUrl();
  if (!base) return none;
  if (statusCache && Date.now() - statusCache.at < 10 * 60_000) return statusCache.features;
  try {
    const r = await fetch(`${base}/v1/status`);
    const j = (await r.json()) as { features: Record<CloudFeature, boolean> };
    statusCache = { at: Date.now(), features: { ...none, ...j.features } };
    return statusCache.features;
  } catch {
    return none;
  }
}
