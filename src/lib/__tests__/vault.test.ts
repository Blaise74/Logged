/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { publicKeyOf } from '../cloud/core';
import { lockVault, newLinkRequest, openLink, parseLinkQr, sealForLink, unlockVault } from '../cloud/vault';

const rnd = (n: number) => new Uint8Array(randomBytes(n));
const secret = 'ab'.repeat(32);

test('vault opens only with the right password', async () => {
  const v = await lockVault(secret, 'correct horse', rnd, 2 ** 10);
  assert.equal(await unlockVault(v, 'correct horse'), secret);
  assert.equal(await unlockVault(v, 'wrong horse'), null);
  assert.equal(JSON.parse(v).key, publicKeyOf(secret));
  assert.ok(!v.includes(secret), 'the secret is never stored in the clear');
});

test('a damaged or swapped vault is refused', async () => {
  const v = JSON.parse(await lockVault(secret, 'password1', rnd, 2 ** 10));
  assert.equal(await unlockVault(JSON.stringify({ ...v, key: publicKeyOf('cd'.repeat(32)) }), 'password1'), null);
  assert.equal(await unlockVault(JSON.stringify({ ...v, N: 2 ** 30 }), 'password1'), null);
  assert.equal(await unlockVault('not json', 'password1'), null);
});

test('link a phone: the secret only opens on the phone that showed the QR, and both show the same check', () => {
  const req = newLinkRequest(rnd);
  const qr = parseLinkQr(req.qr)!;
  assert.equal(qr.id, req.id);
  const sealed = sealForLink(secret, qr.pub, rnd);
  const opened = openLink(req.priv, sealed.from, sealed.box)!;
  assert.equal(opened.secret, secret);
  assert.equal(opened.check, sealed.check);
  assert.match(opened.check, /^\d{6}$/);
  const other = newLinkRequest(rnd);
  assert.equal(openLink(other.priv, sealed.from, sealed.box), null);
  assert.equal(parseLinkQr('LOGGED1:something'), null);
});
