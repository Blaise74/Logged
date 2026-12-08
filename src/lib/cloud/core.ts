import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { ed25519 } from '@noble/curves/ed25519.js';
import { bytesToHex, hexToBytes } from '@noble/curves/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';

/**
 * The parts of Logged cloud that don't touch the phone: request signing and
 * backup encryption. Kept free of React Native so tests can run them.
 * Keep `canonical` in step with cloud/src/auth.ts.
 */
const enc = new TextEncoder();
const dec = new TextDecoder();

export function canonical(method: string, pathAndQuery: string, time: string, body: Uint8Array): string {
  return `logged-req/1|${method.toUpperCase()}|${pathAndQuery}|${time}|${bytesToHex(sha256(body))}`;
}

export function signRequest(method: string, pathAndQuery: string, body: Uint8Array, secretHex: string, now = Date.now()) {
  const time = String(now);
  const sig = bytesToHex(ed25519.sign(enc.encode(canonical(method, pathAndQuery, time, body)), hexToBytes(secretHex)));
  return { time, sig };
}

/** The backup key comes from the phone's signing secret, so only phones with the recovery code can read a backup. */
export const backupKey = (secretHex: string) => sha256(enc.encode(`logged-backup/1|${secretHex}`));

export function toB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Encrypts one record. The server stores only this: a random nonce and the ciphertext. */
export function seal(key: Uint8Array, text: string, nonce: Uint8Array): string {
  const box = xchacha20poly1305(key, nonce).encrypt(enc.encode(text));
  const out = new Uint8Array(nonce.length + box.length);
  out.set(nonce);
  out.set(box, nonce.length);
  return toB64(out);
}

export function open(key: Uint8Array, blob: string): string {
  const raw = fromB64(blob);
  return dec.decode(xchacha20poly1305(key, raw.subarray(0, 24)).decrypt(raw.subarray(24)));
}

export const hashOf = (text: string) => bytesToHex(sha256(enc.encode(text))).slice(0, 24);

/** The recovery code: the phone's 64-character secret in groups of four, easy to write down. */
export const recoveryCode = (secretHex: string) => secretHex.toUpperCase().match(/.{4}/g)!.join('-');
export function parseRecoveryCode(code: string): string | null {
  const hex = code.replace(/[^0-9a-f]/gi, '').toLowerCase();
  return hex.length === 64 ? hex : null;
}
export const publicKeyOf = (secretHex: string) => bytesToHex(ed25519.getPublicKey(hexToBytes(secretHex)));

export interface LocalRecord { kind: 'dive' | 'gear' | 'kit' | 'pack' | 'kv'; id: string; json: string }
export interface SyncState { cursor: number; hashes: Record<string, string> }

/**
 * Works out what to send: records that changed since the last sync, and
 * tombstones for ones deleted on this phone.
 */
export function plan(local: LocalRecord[], state: SyncState) {
  const changed: LocalRecord[] = [];
  const seen = new Set<string>();
  for (const r of local) {
    const k = `${r.kind}:${r.id}`;
    seen.add(k);
    if (state.hashes[k] !== hashOf(r.json)) changed.push(r);
  }
  const deleted = Object.keys(state.hashes).filter((k) => !seen.has(k)).map((k) => {
    const i = k.indexOf(':');
    return { kind: k.slice(0, i) as LocalRecord['kind'], id: k.slice(i + 1) };
  });
  return { changed, deleted, dirty: new Set([...changed.map((r) => `${r.kind}:${r.id}`), ...deleted.map((r) => `${r.kind}:${r.id}`)]) };
}
