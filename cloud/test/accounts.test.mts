import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalEmail, validEmail, verifyIdToken } from '../src/accounts';

const b64url = (b: Uint8Array | string) => Buffer.from(b).toString('base64url');

async function makeToken(claims: Record<string, unknown>, kid = 'k1') {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const jwk = { ...((await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey), kid };
  const h = b64url(JSON.stringify({ alg: 'RS256', kid })), p = b64url(JSON.stringify(claims));
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${h}.${p}`)));
  return { token: `${h}.${p}.${b64url(sig)}`, keyFor: async (_: string, k: string) => (k === kid ? jwk : undefined) };
}

const rules = { jwksUrl: 'x', issuers: ['https://appleid.apple.com'], audiences: ['app.logged.divelog'] };
const good = () => ({ iss: 'https://appleid.apple.com', aud: 'app.logged.divelog', sub: 'abc', exp: Math.floor(Date.now() / 1000) + 600, email: 'a@b.co' });

test('a valid Apple-style token passes', async () => {
  const { token, keyFor } = await makeToken(good());
  const c = await verifyIdToken(token, rules, keyFor);
  assert.equal(c?.sub, 'abc');
});

test('wrong audience, issuer, expiry or tampering fail', async () => {
  for (const bad of [{ aud: 'other.app' }, { iss: 'https://evil' }, { exp: 1000 }, { sub: '' }]) {
    const { token, keyFor } = await makeToken({ ...good(), ...bad });
    assert.equal(await verifyIdToken(token, rules, keyFor), null, JSON.stringify(bad));
  }
  const { token, keyFor } = await makeToken(good());
  const [h, , s] = token.split('.');
  const forged = `${h}.${b64url(JSON.stringify({ ...good(), sub: 'someone-else' }))}.${s}`;
  assert.equal(await verifyIdToken(forged, rules, keyFor), null);
  assert.equal(await verifyIdToken('nonsense', rules, keyFor), null);
});

test('a token signed by another key fails', async () => {
  const a = await makeToken(good());
  const b = await makeToken(good());
  assert.equal(await verifyIdToken(a.token, rules, b.keyFor), null);
});

test('emails', () => {
  assert.equal(normalEmail('  Blaise@Example.COM '), 'blaise@example.com');
  assert.ok(validEmail('a@b.co'));
  assert.ok(!validEmail('a@b'));
  assert.ok(!validEmail('a b@c.de'));
});
