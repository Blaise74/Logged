import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canSurface, freshTissues, fN2For, intervalAdvice, load, ndl, tissuesNow } from '../deco';
import { averageSac, gasLimitMin, gasPlan, weightStart } from '../plan';
import { compass, parseConditions, verdict } from '../forecast';
import type { Dive } from '../types';

test('no-stop times from fresh tissues are in the usual range', () => {
  const t = freshTissues();
  assert.ok(canSurface(t));
  const at18 = ndl(t, 18);
  const at30 = ndl(t, 30);
  assert.ok(at18 >= 35 && at18 <= 60, `18 m: ${at18}`);
  assert.ok(at30 >= 10 && at30 <= 20, `30 m: ${at30}`);
  assert.ok(ndl(t, 18, fN2For(32)) > at18, 'nitrox gives more time');
  assert.equal(ndl(t, 6), 120);
});

test('a recent dive shortens the next one, and waiting gives time back', () => {
  const t = load(freshTissues(), 25, 35);
  const fresh = ndl(freshTissues(), 18);
  const now = ndl(load(t, 0, 30), 18);
  assert.ok(now < fresh);
  const a = intervalAdvice(load(t, 0, 30), 18, fresh - 2);
  assert.ok(a.waitMin && a.waitMin > 0);
  assert.ok(ndl(load(load(t, 0, 30), 0, a.waitMin!), 18) >= fresh - 2);
});

test('tissues come only from dives in the last 48 hours', () => {
  const now = new Date('2026-06-01T12:00:00Z');
  const d = (start: string): Dive => ({ id: start, start, durationSec: 2400, maxDepth: 25, avgDepth: 18, samples: [], source: { kind: 'manual' } });
  assert.equal(tissuesNow([d('2026-05-20T09:00:00Z')], now).last, undefined);
  const r = tissuesNow([d('2026-06-01T10:00:00Z')], now);
  assert.equal(r.last?.id, '2026-06-01T10:00:00Z');
  assert.ok(ndl(r.tissues, 18) < ndl(freshTissues(), 18));
});

test('gas plan and limit', () => {
  const g = gasPlan({ sacLpm: 15, tankL: 12, startBar: 200, depth: 18, minutes: 45 });
  assert.equal(g.usedBar, 158);
  assert.equal(g.endBar, 42);
  assert.equal(g.turnBar, 121);
  assert.equal(g.short, true);
  assert.equal(gasLimitMin({ sacLpm: 15, tankL: 12, startBar: 200, depth: 18 }), 42);
});

test('average SAC uses dives with tank data', () => {
  const d = (start: string, endBar?: number): Dive => ({
    id: start, start, durationSec: 3000, maxDepth: 20, avgDepth: 10, samples: [], source: { kind: 'manual' },
    tanks: endBar === undefined ? [] : [{ sizeL: 12, startBar: 200, endBar }],
  });
  const r = averageSac([d('2024-01-01T00:00:00Z', 50), d('2024-01-02T00:00:00Z'), d('2024-01-03T00:00:00Z', 75)]);
  assert.equal(r.count, 2);
  assert.equal(r.lpm, 16.5);
});

test('weight starting point', () => {
  assert.equal(weightStart({ suit: '3 mm', tank: 'Aluminium', water: 'Salt', bodyKg: 80 }), 6);
  assert.equal(weightStart({ suit: 'None', tank: 'Steel', water: 'Fresh' }), 0);
});

test('conditions pick the hour in the site zone and read plainly', () => {
  const weather = { utc_offset_seconds: 7200, hourly: { time: ['2026-06-01T09:00', '2026-06-01T10:00'], wind_speed_10m: [6, 14], wind_direction_10m: [90, 180], precipitation_probability: [0, 40], temperature_2m: [24, 25] } };
  const marine = { utc_offset_seconds: 7200, hourly: { time: ['2026-06-01T09:00', '2026-06-01T10:00'], wave_height: [0.4, 0.9], swell_wave_height: [0.3, 0.5], sea_surface_temperature: [26, 26.2], ocean_current_velocity: [0.9, 1.9] } };
  const c = parseConditions(weather, marine, new Date('2026-06-01T08:15:00Z'))!;
  assert.equal(c.time, '2026-06-01T10:00');
  assert.equal(c.windKn, 14);
  assert.equal(c.windDir, 'S');
  assert.equal(c.currentKn, 1);
  assert.equal(verdict(c).level, 'fair');
  assert.equal(verdict({ ...c, waveM: 0.3, windKn: 5, currentKn: 0.2 }).level, 'good');
  assert.equal(compass(350), 'N');
  assert.match(verdict({ time: '', windKn: 5 }).text, /No sea forecast/);
  assert.equal(parseConditions(null, null, new Date()), null);
});
