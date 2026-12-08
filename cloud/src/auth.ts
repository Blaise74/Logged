import { ed25519 } from '@noble/curves/ed25519.js';
import { hexToBytes } from '@noble/curves/utils.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

/**
 * Every request from the app is signed with the diver's phone key, the same
 * ed25519 key Logged already uses to sign buddy dives. There are no accounts or
 * passwords: the public key is the account.
 *
 * Keep in step with src/lib/cloud/client.ts in the app.
 */
export const MAX_SKEW_MS = 5 * 60 * 1000;

export function canonical(method: string, pathAndQuery: string, time: string, body: Uint8Array): string {
  return `logged-req/1|${method.toUpperCase()}|${pathAndQuery}|${time}|${bytesToHex(sha256(body))}`;
}

export function verifySig(text: string, sigHex: string, keyHex: string): boolean {
  try {
    return ed25519.verify(hexToBytes(sigHex), new TextEncoder().encode(text), hexToBytes(keyHex));
  } catch {
    return false;
  }
}

export const isKey = (k: string | null | undefined): k is string => !!k && /^[0-9a-f]{64}$/.test(k);

export type Authed = { key: string; body: Uint8Array };

/** Checks the signature headers. Returns the caller's key, or a reason it failed. */
export async function authenticate(req: Request, now: number, seen: (sig: string) => Promise<boolean>): Promise<Authed | string> {
  const key = req.headers.get('x-logged-key');
  const time = req.headers.get('x-logged-time') ?? '';
  const sig = req.headers.get('x-logged-sig') ?? '';
  if (!isKey(key)) return 'missing key';
  const t = Number(time);
  if (!Number.isFinite(t) || Math.abs(now - t) > MAX_SKEW_MS) return 'clock skew';
  const body = new Uint8Array(await req.arrayBuffer());
  const url = new URL(req.url);
  if (!verifySig(canonical(req.method, url.pathname + url.search, time, body), sig, key)) return 'bad signature';
  if (await seen(sig)) return 'replayed';
  return { key, body };
}
