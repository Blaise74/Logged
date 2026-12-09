import { getRandomBytes } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { getKv, setKv } from '../db';
import { identity, restoreIdentity } from '../identity';
import { proLogIn } from '../pro';
import { syncNow } from './backup';
import { CloudError, cloudFetch, cloudJson } from './client';
import { cloudUrl } from './config';
import { publicKeyOf } from './core';
import { lockVault, newLinkRequest, openLink, sealForLink, unlockVault } from './vault';

/** How a diver proves who they are. */
export type Proof = { apple: string } | { google: string } | { email: string; code: string };

export interface Opened { label: string; provider: 'apple' | 'google' | 'email'; exists: boolean; key?: string; vault?: string; ticket: string }

/** What this phone remembers about the account it's signed in to. */
export interface AccountInfo { label: string; provider: string; at: string }

export const getAccount = (db: SQLiteDatabase) => getKv<AccountInfo | null>(db, 'account', null);

async function open(path: string, body: unknown): Promise<Response> {
  const base = cloudUrl();
  if (!base) throw new CloudError(404, 'not set up');
  const r = await fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new CloudError(r.status, (await r.text().catch(() => '')) || r.statusText);
  return r;
}

/** Friendly words for a sign-in problem. */
export function accountProblem(e: unknown): string {
  if (e instanceof CloudError) {
    if (e.message.includes('wrong code')) return 'That code isn’t right. Check the email and try again.';
    if (e.message.includes('code expired')) return 'That code has expired. Ask for a new one.';
    if (e.status === 429) return 'Too many tries. Wait a minute and try again.';
    if (e.status === 403) return 'Sign-in didn’t work. Please try again.';
    if (e.status === 404) return 'Signing in isn’t switched on yet.';
  }
  return 'Couldn’t reach Logged cloud. Check your connection and try again.';
}

export const sendEmailCode = (email: string) => open('/v1/account/email', { email }).then(() => undefined);

export const openAccount = async (proof: Proof) => (await (await open('/v1/account/open', proof)).json()) as Opened;

/**
 * First sign-in on this account: lock this phone's key with the backup password
 * and keep it in the account. `replace` swaps out another phone's key (asked first).
 */
export async function saveToAccount(db: SQLiteDatabase, opened: Opened, password: string, replace = false) {
  const me = await identity(db);
  const vault = await lockVault(me.secret, password, getRandomBytes);
  await cloudJson(db, 'POST', '/v1/account/save', { ticket: opened.ticket, vault, replace });
  await setKv(db, 'account', { label: opened.label, provider: opened.provider, at: new Date().toISOString() } satisfies AccountInfo);
}

/** Moves this phone onto another phone's key, then pulls the backup. Returns how many items came in. */
export async function adoptKey(db: SQLiteDatabase, secret: string): Promise<number> {
  const key = publicKeyOf(secret);
  await restoreIdentity(db, secret, key);
  await proLogIn(key);
  try {
    return (await syncNow(db)).received;
  } catch (e) {
    // Linked, but the backup needs Pro or the network: the next sync brings it.
    if (e instanceof CloudError && (e.status === 402 || e.status === 404)) return 0;
    throw e;
  }
}

/** A new phone signing in to an account that already has a logbook. Null means the password is wrong. */
export async function restoreFromAccount(db: SQLiteDatabase, opened: Opened, password: string): Promise<number | null> {
  if (!opened.vault) return null;
  const secret = await unlockVault(opened.vault, password);
  if (!secret) return null;
  const n = await adoptKey(db, secret);
  await setKv(db, 'account', { label: opened.label, provider: opened.provider, at: new Date().toISOString() } satisfies AccountInfo);
  return n;
}

/** Signs out on this phone only. The account and the backup stay. */
export const signOut = (db: SQLiteDatabase) => setKv(db, 'account', null);

/** Deletes the account (the locked key) from Logged cloud. The backup itself stays until "Delete all my data". */
export async function deleteAccount(db: SQLiteDatabase) {
  await cloudJson(db, 'POST', '/v1/account/delete');
  await setKv(db, 'account', null);
}

// ---------- Link a phone by QR ----------

/** New phone: makes the QR code to show, and a way to wait for the old phone's answer. */
export function startLink() {
  const req = newLinkRequest(getRandomBytes);
  const poll = async (): Promise<{ secret: string; check: string } | 'waiting' | 'bad'> => {
    const base = cloudUrl();
    if (!base) throw new CloudError(404, 'not set up');
    const r = await fetch(`${base}/v1/link/${req.id}`);
    if (r.status === 204) return 'waiting';
    if (!r.ok) throw new CloudError(r.status, r.statusText);
    const b = (await r.json()) as { from: string; box: string };
    return openLink(req.priv, b.from, b.box) ?? 'bad';
  };
  return { qr: req.qr, poll };
}

/** Old phone, after scanning the new phone's QR: sends its key across. Returns the six-digit check to compare. */
export async function sendLink(db: SQLiteDatabase, link: { id: string; pub: string }): Promise<string> {
  // Back up first, so the new phone gets everything up to now.
  try { await syncNow(db); } catch { /* No Pro or offline: the key still goes across. */ }
  const me = await identity(db);
  const sealed = sealForLink(me.secret, link.pub, getRandomBytes);
  await cloudFetch(db, 'POST', '/v1/link', { id: link.id, from: sealed.from, box: sealed.box });
  return sealed.check;
}
