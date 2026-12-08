import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonical as serverCanonical, verifySig } from '../../../cloud/src/auth';
import { backupKey, canonical, hashOf, open, parseRecoveryCode, plan, publicKeyOf, recoveryCode, seal, signRequest } from '../cloud/core';
import { readStamp, stampCode, stampFresh } from '../stamps-core';

const secret = '11'.repeat(32);
const key = publicKeyOf(secret);

test('the app signs requests the way the server checks them', () => {
  const body = new TextEncoder().encode('{"a":1}');
  const { time, sig } = signRequest('POST', '/v1/records?x=1', body, secret, 1_700_000_000_000);
  assert.equal(canonical('POST', '/v1/records?x=1', time, body), serverCanonical('POST', '/v1/records?x=1', time, body));
  assert.ok(verifySig(serverCanonical('POST', '/v1/records?x=1', time, body), sig, key));
  assert.ok(!verifySig(serverCanonical('POST', '/v1/records?x=2', time, body), sig, key));
});

test('backups only open with the same recovery code', () => {
  const k = backupKey(secret);
  const blob = seal(k, '{"dive":1}', new Uint8Array(24).fill(7));
  assert.equal(open(k, blob), '{"dive":1}');
  assert.throws(() => open(backupKey('22'.repeat(32)), blob));
});

test('recovery codes round-trip, with or without dashes and in any case', () => {
  const code = recoveryCode(secret);
  assert.equal(parseRecoveryCode(code), secret);
  assert.equal(parseRecoveryCode(code.toLowerCase().replace(/-/g, ' ')), secret);
  assert.equal(parseRecoveryCode('ABCD'), null);
});

test('sync sends only what changed, and deletions', () => {
  const state = { cursor: 0, hashes: { 'dive:a': hashOf('{"a":1}'), 'dive:b': hashOf('{"b":1}') } };
  const p = plan([{ kind: 'dive', id: 'a', json: '{"a":1}' }, { kind: 'dive', id: 'c', json: '{"c":1}' }], state);
  assert.deepEqual(p.changed.map((r) => r.id), ['c']);
  assert.deepEqual(p.deleted, [{ kind: 'dive', id: 'b' }]);
  assert.ok(p.dirty.has('dive:b') && p.dirty.has('dive:c') && !p.dirty.has('dive:a'));
});

test('shop stamps are signed, and only good on the day', () => {
  const code = stampCode('Blue Water Divers', 'Sodwana', '2026-12-08', secret, key);
  const r = readStamp(code);
  assert.ok(r.ok && r.signed && r.stamp.shop === 'Blue Water Divers');
  const forged = readStamp(code.replace('Blue Water', 'Red Water'));
  assert.ok(forged.ok && !forged.signed);
  assert.ok(stampFresh('2026-12-08', new Date('2026-12-08T15:00:00')));
  assert.ok(!stampFresh('2026-12-01', new Date('2026-12-08T15:00:00')));
});
