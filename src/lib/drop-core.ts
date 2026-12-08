import { gcm } from '@noble/ciphers/aes.js';
import { bytesToHex, hexToBytes } from '@noble/curves/utils.js';
import { gunzipSync, gzipSync } from 'fflate';
import { readPack } from './import/pack';
import type { ParsedDive } from './types';

/**
 * Sending dives from a computer to the phone. The browser gzips and encrypts a
 * dive pack with a fresh key, leaves it with Logged cloud for up to an hour, and
 * shows a QR code holding where it is and the key. The phone scans it, collects
 * it and decrypts it. Logged cloud never sees the key.
 */
export const DROP_PREFIX = 'LOGGEDDROP1:';

export const dropCode = (base: string, id: string, key: Uint8Array) => `${DROP_PREFIX}${base}|${id}|${bytesToHex(key)}`;

export function readDropCode(code: string): { base: string; id: string; key: Uint8Array } | null {
  if (!code.startsWith(DROP_PREFIX)) return null;
  const [base, id, key] = code.slice(DROP_PREFIX.length).split('|');
  if (!/^https:\/\/[^\s|]+$/.test(base ?? '') || !/^[0-9a-f]{24}$/.test(id ?? '') || !/^[0-9a-f]{32}$/.test(key ?? '')) return null;
  return { base, id, key: hexToBytes(key) };
}

/** iv (12 bytes) + AES-GCM ciphertext of the gzipped pack. Matches what WebCrypto makes in the browser. */
export function sealDrop(packJson: string, key: Uint8Array, iv: Uint8Array): Uint8Array {
  const ct = gcm(key, iv).encrypt(gzipSync(new TextEncoder().encode(packJson)));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return out;
}

export function openDrop(data: Uint8Array, key: Uint8Array): ParsedDive[] {
  const plain = gcm(key, data.subarray(0, 12)).decrypt(data.subarray(12));
  return readPack(new TextDecoder().decode(gunzipSync(plain)));
}
