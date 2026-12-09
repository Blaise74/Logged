import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { bytesToHex, hexToBytes } from '@noble/curves/utils.js';
import { scryptAsync } from '@noble/hashes/scrypt.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { fromB64, publicKeyOf, toB64 } from './core';

/**
 * The "vault" an account keeps: this phone's secret key, locked with the
 * diver's backup password before it leaves the phone. And the "link a phone"
 * handover, encrypted to the new phone's one-time QR key.
 * Kept free of React Native so tests can run them.
 */
const enc = new TextEncoder();
const dec = new TextDecoder();

export const MIN_PASSWORD = 8;
/** scrypt cost. 2^15 takes a second or two on a phone, and makes guessing a password from a stolen vault slow. */
export const VAULT_N = 2 ** 15;

export interface Vault { v: 1; kdf: 'scrypt'; N: number; r: number; p: number; salt: string; nonce: string; box: string; key: string }

export async function lockVault(secretHex: string, password: string, random: (n: number) => Uint8Array, N = VAULT_N): Promise<string> {
  const salt = random(16), nonce = random(24);
  const k = await scryptAsync(enc.encode(password.normalize('NFKC')), salt, { N, r: 8, p: 1, dkLen: 32 });
  const box = xchacha20poly1305(k, nonce).encrypt(enc.encode(secretHex));
  const v: Vault = { v: 1, kdf: 'scrypt', N, r: 8, p: 1, salt: toB64(salt), nonce: toB64(nonce), box: toB64(box), key: publicKeyOf(secretHex) };
  return JSON.stringify(v);
}

/** Returns the secret, or null if the password is wrong (or the vault is damaged). */
export async function unlockVault(vault: string, password: string): Promise<string | null> {
  try {
    const v = JSON.parse(vault) as Vault;
    if (v.v !== 1 || v.kdf !== 'scrypt' || v.N > 2 ** 20 || v.r > 16 || v.p > 4) return null;
    const k = await scryptAsync(enc.encode(password.normalize('NFKC')), fromB64(v.salt), { N: v.N, r: v.r, p: v.p, dkLen: 32 });
    const secret = dec.decode(xchacha20poly1305(k, fromB64(v.nonce)).decrypt(fromB64(v.box)));
    return /^[0-9a-f]{64}$/.test(secret) && publicKeyOf(secret) === v.key ? secret : null;
  } catch {
    return null;
  }
}

// ---------- Link a phone by QR ----------

const LINK_PREFIX = 'LOGGED-LINK1:';

/** The new phone makes a one-time key and shows this as a QR code. */
export function newLinkRequest(random: (n: number) => Uint8Array) {
  const priv = random(32);
  const id = bytesToHex(random(16));
  const pub = bytesToHex(x25519.getPublicKey(priv));
  return { id, priv: bytesToHex(priv), qr: `${LINK_PREFIX}${id}:${pub}` };
}

export function parseLinkQr(text: string): { id: string; pub: string } | null {
  if (!text.startsWith(LINK_PREFIX)) return null;
  const [id, pub] = text.slice(LINK_PREFIX.length).split(':');
  return /^[0-9a-f]{32}$/.test(id ?? '') && /^[0-9a-f]{64}$/.test(pub ?? '') ? { id, pub } : null;
}

function shared(privHex: string, pubHex: string) {
  const s = x25519.getSharedSecret(hexToBytes(privHex), hexToBytes(pubHex));
  return {
    key: sha256(enc.encode(`logged-link/1|${bytesToHex(s)}`)),
    /** Six digits both phones show, so the diver can check nobody sat in the middle. */
    check: String(new DataView(sha256(enc.encode(`logged-link-check/1|${bytesToHex(s)}`)).buffer).getUint32(0) % 1_000_000).padStart(6, '0'),
  };
}

/** The old phone, after scanning: encrypts its secret to the new phone's QR key. */
export function sealForLink(secretHex: string, newPhonePub: string, random: (n: number) => Uint8Array) {
  const priv = random(32);
  const from = bytesToHex(x25519.getPublicKey(priv));
  const { key, check } = shared(bytesToHex(priv), newPhonePub);
  const nonce = random(24);
  const box = xchacha20poly1305(key, nonce).encrypt(enc.encode(secretHex));
  const out = new Uint8Array(24 + box.length);
  out.set(nonce);
  out.set(box, 24);
  return { from, box: toB64(out), check };
}

/** The new phone: opens what the old phone left. Null if it doesn't open. */
export function openLink(privHex: string, from: string, box: string): { secret: string; check: string } | null {
  try {
    const { key, check } = shared(privHex, from);
    const raw = fromB64(box);
    const secret = dec.decode(xchacha20poly1305(key, raw.subarray(0, 24)).decrypt(raw.subarray(24)));
    return /^[0-9a-f]{64}$/.test(secret) ? { secret, check } : null;
  } catch {
    return null;
  }
}
