import { ed25519 } from '@noble/curves/ed25519.js';
import { bytesToHex, hexToBytes } from '@noble/curves/utils.js';

/**
 * Dive shop stamps. A dive centre runs Logged in shop mode and shows today's
 * stamp code; divers scan it after a dive. The stamp is signed with the shop's
 * key, and Logged cloud says whether that key belongs to a verified dive centre.
 */
export const STAMP_PREFIX = 'LOGGEDSTAMP1:';

export interface Stamp { shop: string; key: string; date: string; sig: string; place?: string; verified?: boolean; at: string }

const text = (key: string, date: string, shop: string) => `logged-stamp/1|${key}|${date}|${shop.trim()}`;

export function stampCode(shop: string, place: string, date: string, secretHex: string, keyHex: string): string {
  const s = bytesToHex(ed25519.sign(new TextEncoder().encode(text(keyHex, date, shop)), hexToBytes(secretHex)));
  return STAMP_PREFIX + JSON.stringify({ n: shop.trim(), p: place.trim() || undefined, k: keyHex, d: date, s })
    .replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

export type ReadStamp = { ok: true; stamp: Omit<Stamp, 'at' | 'verified'>; signed: boolean } | { ok: false; reason: string };

export function readStamp(code: string): ReadStamp {
  if (!code.startsWith(STAMP_PREFIX)) return { ok: false, reason: 'That isn’t a dive shop stamp.' };
  try {
    const j = JSON.parse(code.slice(STAMP_PREFIX.length)) as { n: string; p?: string; k: string; d: string; s: string };
    if (!j.n || !/^[0-9a-f]{64}$/.test(j.k) || !/^\d{4}-\d{2}-\d{2}$/.test(j.d)) return { ok: false, reason: 'This stamp is damaged.' };
    let signed = false;
    try { signed = ed25519.verify(hexToBytes(j.s), new TextEncoder().encode(text(j.k, j.d, j.n)), hexToBytes(j.k)); } catch { signed = false; }
    return { ok: true, stamp: { shop: j.n, place: j.p, key: j.k, date: j.d, sig: j.s }, signed };
  } catch {
    return { ok: false, reason: 'This stamp is damaged.' };
  }
}

/** A stamp is only good on the day it was made, or the day after (late logging on the boat). */
export function stampFresh(date: string, now = new Date()): boolean {
  const d = new Date(`${date}T00:00:00`);
  const days = (now.getTime() - d.getTime()) / 86_400_000;
  return days > -1 && days < 2;
}

export const today = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
