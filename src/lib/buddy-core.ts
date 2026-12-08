import { ed25519 } from '@noble/curves/ed25519.js';
import { bytesToHex, hexToBytes } from '@noble/curves/utils.js';
import type { Dive, Signature } from './types';

/**
 * Buddy sync without a server. One buddy shows a QR code holding a summary of
 * their dive, signed with a key that never leaves their phone. The other scans
 * it: the dive is added to their log, or matched with the same dive already
 * there, and the signature is kept as "signed by". Then they swap roles.
 */
export const PREFIX = 'LOGGED1:';
/** Dives that start this close together are the same dive. */
export const MATCH_MIN = 20;

export interface Payload {
  /** Signer's name, public key (hex) and signature (hex) over `summary(d)`. */
  n: string; k: string; s: string;
  d: {
    st: string; du: number; md: number; ad?: number; tp?: number; si?: string; la?: number; lo?: number;
    sp?: string[]; b?: string;
    /** Depth every `pi` seconds, in decimetres. */
    p?: number[]; pi?: number;
  };
}

/** The exact text a buddy signs: when, how long, how deep, and where. */
export function summary(d: { start: string; durationSec: number; maxDepth: number; site?: string }): string {
  return `logged-dive/1|${new Date(d.start).toISOString().slice(0, 16)}|${Math.round(d.durationSec / 60)}|${d.maxDepth.toFixed(1)}|${(d.site ?? '').trim().toLowerCase()}`;
}

const enc = (s: string) => new TextEncoder().encode(s);

export function newSecret(random: Uint8Array): { secret: string; key: string } {
  return { secret: bytesToHex(random), key: bytesToHex(ed25519.getPublicKey(random)) };
}

export function signSummary(text: string, secretHex: string): string {
  return bytesToHex(ed25519.sign(enc(text), hexToBytes(secretHex)));
}

export function verify(text: string, sigHex: string, keyHex: string): boolean {
  try {
    return ed25519.verify(hexToBytes(sigHex), enc(text), hexToBytes(keyHex));
  } catch {
    return false;
  }
}

const POINTS = 48;

/** A compact, signed code for one dive: about 600 characters, which fits a QR code a phone reads easily. */
export function encode(d: Dive, name: string, secretHex: string, keyHex: string): string {
  const samples = d.samples;
  let p: number[] | undefined, pi: number | undefined;
  if (samples.length > 1) {
    const end = samples[samples.length - 1].t;
    pi = Math.max(1, Math.round(end / (POINTS - 1)));
    p = [];
    let j = 0;
    for (let t = 0; t <= end; t += pi) {
      while (j < samples.length - 1 && samples[j + 1].t <= t) j++;
      p.push(Math.round(samples[j].depth * 10));
    }
  }
  const payload: Payload = {
    n: name, k: keyHex, s: signSummary(summary(d), secretHex),
    d: {
      st: d.start, du: d.durationSec, md: Math.round(d.maxDepth * 10) / 10,
      ad: d.avgDepth !== undefined ? Math.round(d.avgDepth * 10) / 10 : undefined,
      tp: d.minTemp, si: d.site, la: d.lat, lo: d.lon,
      sp: d.species?.length ? d.species : undefined, b: d.buddy, p, pi,
    },
  };
  // ASCII only, so every scanner reads names like Cédric the same way.
  return PREFIX + JSON.stringify(payload).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

export type Decoded = { ok: true; payload: Payload; dive: Omit<Dive, 'id'>; verified: boolean } | { ok: false; reason: string };

export function decode(text: string): Decoded {
  if (!text.startsWith(PREFIX)) return { ok: false, reason: "That isn't a Logged dive code." };
  let payload: Payload;
  try {
    payload = JSON.parse(text.slice(PREFIX.length));
  } catch {
    return { ok: false, reason: 'The code was damaged. Try scanning again.' };
  }
  const x = payload.d;
  if (!x || typeof x.st !== 'string' || typeof x.du !== 'number' || typeof x.md !== 'number' || !payload.n) {
    return { ok: false, reason: 'The code is missing dive details.' };
  }
  const dive: Omit<Dive, 'id'> = {
    start: x.st, durationSec: x.du, maxDepth: x.md, avgDepth: x.ad, minTemp: x.tp, site: x.si, lat: x.la, lon: x.lo,
    species: x.sp, buddy: payload.n,
    source: { kind: 'buddy', device: `From ${payload.n}` },
    samples: x.p && x.pi ? x.p.map((dm, i) => ({ t: i * (x.pi as number), depth: dm / 10 })) : [],
  };
  return { ok: true, payload, dive, verified: verify(summary(dive), payload.s, payload.k) };
}

/** The dive in my log that's the same dive as theirs, if any. */
export function findMatch(dives: Dive[], start: string): Dive | undefined {
  const t = new Date(start).getTime();
  return dives
    .map((d) => ({ d, gap: Math.abs(new Date(d.start).getTime() - t) }))
    .filter((x) => x.gap <= MATCH_MIN * 60_000)
    .sort((a, b) => a.gap - b.gap)[0]?.d;
}

/** Adds their signature to my dive (once per key), and names them as a buddy if they're not already. */
export function withSignature(d: Dive, p: Payload, at = new Date()): Dive {
  const sig: Signature = { name: p.n, key: p.k, sig: p.s, at: at.toISOString() };
  const others = (d.signatures ?? []).filter((s) => s.key !== p.k);
  const names = (d.buddy ?? '').split(/,|&| and /i).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const buddy = names.includes(p.n.trim().toLowerCase()) ? d.buddy : [d.buddy, p.n].filter(Boolean).join(', ');
  return { ...d, buddy, signatures: [...others, sig] };
}
