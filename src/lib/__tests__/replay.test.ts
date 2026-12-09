import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPath, extent, pointAt, sampleIndexAt } from '../replay';

const samples = Array.from({ length: 61 }, (_, i) => ({ t: i * 30, depth: i < 5 ? i * 4 : i > 55 ? (60 - i) * 3 : 18 }));

test('path keeps the logged depth and is repeatable', () => {
  const a = buildPath(samples, 'dive-1');
  const b = buildPath(samples, 'dive-1');
  assert.equal(a.length, samples.length);
  assert.deepEqual(a, b);
  assert.equal(a[10].z, 18);
  assert.ok(extent(a) > 5, 'the route should cover some ground');
});

test('different seeds take different routes', () => {
  assert.notDeepEqual(buildPath(samples, 'a').at(-1), buildPath(samples, 'b').at(-1));
  assert.notDeepEqual(buildPath(samples, 1).at(-1), buildPath(samples, 2).at(-1));
  assert.deepEqual(buildPath(samples, 7), buildPath(samples, 7));
});

test('random routes stay a sensible size', () => {
  for (let k = 0; k < 50; k++) {
    const e = extent(buildPath(samples, k));
    assert.ok(e > 3 && e < 120, `route ${k} spans ${e.toFixed(1)} m`);
  }
});

test('pointAt blends between samples', () => {
  const p = buildPath(samples, 'x');
  const mid = pointAt(p, 15);
  assert.equal(mid.z, 2);
  assert.equal(pointAt(p, -5).z, 0);
  assert.equal(sampleIndexAt(samples, 95), 3);
});
