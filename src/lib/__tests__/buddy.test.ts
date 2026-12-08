import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decode, encode, findMatch, newSecret, withSignature } from '../buddy-core';
import type { Dive } from '../types';

const dive: Dive = {
  id: 'a', start: '2026-11-02T08:30:00+02:00', durationSec: 2820, maxDepth: 18.4, avgDepth: 11.2, minTemp: 22,
  site: 'Aliwal Shoal', buddy: 'Roxy', source: { kind: 'fit' },
  samples: Array.from({ length: 300 }, (_, i) => ({ t: i * 10, depth: Math.sin((i / 299) * Math.PI) * 18 })),
};
const me = newSecret(new Uint8Array(32).fill(7));

test('a code round-trips and verifies', () => {
  const code = encode(dive, 'Blaise', me.secret, me.key);
  assert.ok(code.length < 1200, `code is ${code.length} chars`);
  const r = decode(code);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.verified, true);
  assert.equal(r.dive.site, 'Aliwal Shoal');
  assert.equal(r.dive.buddy, 'Blaise');
  assert.ok(r.dive.samples.length > 40);
});

test('a changed dive fails verification', () => {
  const code = encode(dive, 'Blaise', me.secret, me.key).replace('"md":18.4', '"md":40');
  const r = decode(code);
  assert.ok(r.ok && !r.verified);
});

test('rejects other codes', () => {
  assert.equal(decode('https://example.com').ok, false);
  assert.equal(decode('LOGGED1:{oops').ok, false);
});

test('matches the same dive and adds a signature once', () => {
  const mine: Dive = { ...dive, id: 'b', start: '2026-11-02T06:36:00Z', buddy: 'Roxy' };
  assert.equal(findMatch([mine], dive.start)?.id, 'b');
  assert.equal(findMatch([mine], '2026-11-02T09:30:00+02:00'), undefined);
  const r = decode(encode(dive, 'Blaise', me.secret, me.key));
  if (!r.ok) throw new Error('decode');
  const once = withSignature(mine, r.payload);
  const twice = withSignature(once, r.payload);
  assert.equal(twice.signatures?.length, 1);
  assert.equal(twice.buddy, 'Roxy, Blaise');
});

test('names with accents survive as ASCII', () => {
  const code = encode({ ...dive, site: 'Récif' }, 'Cédric', me.secret, me.key);
  assert.ok(/^[\x20-\x7e]+$/.test(code));
  const r = decode(code);
  assert.ok(r.ok && r.verified && r.payload.n === 'Cédric' && r.dive.site === 'Récif');
});
