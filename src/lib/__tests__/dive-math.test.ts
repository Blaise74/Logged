/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { downsample, fastAscents, safetyStopSec, sac, noFly, stats } from '../dive-math';
import type { Dive } from '../types';

const prof = [[0, 0], [120, 18], [300, 28.4], [2400, 14], [2440, 5], [2620, 5], [2800, 5], [3120, 0]].map(([t, depth]) => ({ t, depth }));
const dive = (start: string, extra: Partial<Dive> = {}): Dive => ({
  id: start, start, durationSec: 3120, maxDepth: 28.4, avgDepth: 19.2, source: { kind: 'manual' }, samples: prof, ...extra,
});

test('downsample keeps ends and the deepest point', () => {
  const many = Array.from({ length: 5000 }, (_, i) => ({ t: i, depth: i === 2345 ? 40 : 10 }));
  const out = downsample(many, 400);
  assert.equal(out.length, 400);
  assert.equal(out[0].t, 0);
  assert.equal(out[399].t, 4999);
  assert.ok(out.some((s) => s.depth === 40));
});

test('fast ascent from 14 m to 5 m in 40 s is flagged', () => {
  const w = fastAscents(prof);
  assert.equal(w.length, 1);
  assert.ok(w[0].rate > 10);
});

test('safety stop length', () => {
  assert.equal(safetyStopSec(prof), 360);
});

test('SAC', () => {
  const d = dive('2026-12-07T15:12:00+02:00', { tanks: [{ sizeL: 12, startBar: 200, endBar: 70 }] });
  // 1560 L over 52 min at 2.92 ATA = 10.3 L/min
  assert.equal(sac(d), 10.3);
});

test('no-fly: 12 h single, 18 h repeat, 24 h deco, none when clear', () => {
  const now = new Date('2026-12-07T14:30:00Z');
  const one = noFly([dive('2026-12-07T13:12:00Z')], now)!;
  assert.equal(one.hours, 12);
  assert.equal(one.clearAt.toISOString(), '2026-12-08T02:04:00.000Z');
  assert.equal(noFly([dive('2026-12-07T08:00:00Z'), dive('2026-12-07T13:12:00Z')], now)!.hours, 18);
  const deco = dive('2026-12-07T13:12:00Z', { samples: [...prof.slice(0, 3), { t: 900, depth: 30, ndl: 0 }, ...prof.slice(3)] });
  assert.equal(noFly([deco], now)!.hours, 24);
  assert.equal(noFly([dive('2026-12-01T08:00:00Z')], now), undefined);
});

test('stats', () => {
  const s = stats([dive('2026-12-07T13:12:00Z', { minTemp: 26, site: 'Blue Corner' }), dive('2026-11-02T10:00:00Z', { maxDepth: 33.8, minTemp: 7, site: 'blue corner ' })], 12, new Date('2026-12-07T20:00:00Z'));
  assert.equal(s.count, 2);
  assert.equal(s.deepest?.maxDepth, 33.8);
  assert.equal(s.coldest?.minTemp, 7);
  assert.equal(s.sites, 1);
  assert.equal(s.byMonth.at(-1)?.count, 1);
  assert.equal(s.byMonth.at(-2)?.count, 1);
});
