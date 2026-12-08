import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badges, buddies, buddyNames, challenges, recap, recapLine, trips } from '../insights';
import type { Dive } from '../types';

const dive = (id: string, start: string, extra: Partial<Dive> = {}): Dive =>
  ({ id, start, maxDepth: 12, durationSec: 2400, samples: [], source: { kind: 'manual' }, ...extra });

test('splits buddy fields into names', () => {
  assert.deepEqual(buddyNames('Roxy Shawe, Gary S & Mika'), ['Roxy Shawe', 'Gary S', 'Mika']);
  assert.deepEqual(buddyNames('Ann and Bob'), ['Ann', 'Bob']);
  assert.deepEqual(buddyNames(undefined), []);
});

test('ranks buddies by dives together, case-insensitively', () => {
  const b = buddies([
    dive('a', '2024-01-01T09:00:00', { buddy: 'Mika R', site: 'Reef', species: ['Turtle'] }),
    dive('b', '2024-01-02T09:00:00', { buddy: 'mika r, Sam', site: 'Wreck', species: ['Ray', 'turtle'] }),
    dive('c', '2024-01-03T09:00:00', { buddy: 'Sam' }),
    dive('d', '2024-01-04T09:00:00', { buddy: 'Mika R' }),
  ]);
  assert.equal(b[0].name, 'Mika R');
  assert.equal(b[0].count, 3);
  assert.equal(b[0].initials, 'MR');
  assert.equal(b[0].sharedSpecies, 2);
  assert.equal(b[1].count, 2);
});

test('year recap counts the year and finds highlights', () => {
  const dives = [
    dive('old', '2023-05-01T09:00:00', { durationSec: 9000 }),
    dive('a', '2024-03-01T09:00:00', { maxDepth: 31, site: 'Reef', buddy: 'Ann', species: ['Turtle'] }),
    dive('b', '2024-03-01T19:30:00', { site: 'Reef', buddy: 'Ann', minTemp: 18 }),
    dive('c', '2024-07-01T09:00:00', { site: 'Wreck', minTemp: 9 }),
  ];
  const r = recap(dives, 2024);
  assert.equal(r.dives, 3);
  assert.equal(r.deepest?.id, 'a');
  assert.equal(r.coldest?.id, 'c');
  assert.equal(r.nightDives, 1);
  assert.equal(r.topSite?.name, 'Reef');
  assert.equal(r.topBuddy?.count, 2);
  assert.equal(r.newSpecies, 1);
  assert.equal(r.bestSince, 2023);
  assert.match(recapLine(r), /3 dives at 2 sites/);
});

test('monthly challenges only count this month', () => {
  const now = new Date(2024, 2, 20);
  const c = challenges([
    dive('a', '2024-03-02T09:00:00', { site: 'Reef', species: ['Turtle'] }),
    dive('b', '2024-02-27T09:00:00', { site: 'Wreck' }),
  ], now);
  assert.equal(c.find((x) => x.id === 'dives')?.done, 1);
  assert.equal(c.find((x) => x.id === 'species')?.done, 1);
  assert.equal(c.find((x) => x.id === 'sites')?.done, 1);
});

test('badges carry the date they were earned', () => {
  const dives = Array.from({ length: 30 }, (_, i) => dive(`d${i}`, `2024-01-${String(i + 1).padStart(2, '0')}T09:00:00`, i === 4 ? { maxDepth: 32 } : {}));
  const b = Object.fromEntries(badges(dives).map((x) => [x.id, x.earned]));
  assert.equal(b.first, '2024-01-01T09:00:00');
  assert.equal(b.d25, '2024-01-25T09:00:00');
  assert.equal(b.d50, undefined);
  assert.equal(b.deep30, '2024-01-05T09:00:00');
});

test('groups nearby dives a day or two apart into trips', () => {
  const t = trips([
    dive('a', '2024-06-01T09:00:00', { site: 'Two Mile', lat: -27.5, lon: 32.7 }),
    dive('b', '2024-06-01T13:00:00', { site: 'Two Mile', lat: -27.5, lon: 32.7 }),
    dive('c', '2024-06-03T09:00:00', { site: 'Pinnacles', lat: -26.8, lon: 32.9 }),
    dive('lone', '2024-08-01T09:00:00', { site: 'Lake' }),
    dive('day1', '2024-08-10T09:00:00', { site: 'Quarry' }),
    dive('day2', '2024-08-10T11:00:00', { site: 'Quarry' }),
    dive('d', '2024-09-01T09:00:00', { site: 'Reef', lat: 27.5, lon: 33.9 }),
    dive('e', '2024-09-02T09:00:00', { site: 'Reef', lat: 27.5, lon: 33.9 }),
  ]);
  assert.equal(t.length, 2);
  assert.equal(t[1].dives.length, 3);
  assert.equal(t[1].title, 'Two Mile and more');
  assert.equal(t[0].title, 'Reef');
});
