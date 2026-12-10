/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logbookCsv, parseCsv, planCsvImport } from '../logbook-csv';
import type { Dive } from '../types';

const dive = (id: string, start: string, extra: Partial<Dive> = {}): Dive => ({
  id, start, durationSec: 2700, maxDepth: 18.4, source: { kind: 'divinglog' },
  samples: [{ t: 0, depth: 0 }, { t: 600, depth: 18.4 }, { t: 2700, depth: 0 }], ...extra,
});
let n = 0;
const mk = () => `new-${++n}`;

test('export then import unchanged changes nothing', () => {
  const dives = [dive('a', '2026-01-01T10:00:00+02:00', { site: 'Two Mile, "North"', notes: 'Line 1\nLine 2', species: ['Ray', 'Turtle'], log: { entry: 'Boat', weightKg: 4 } }), dive('b', '2026-01-02T09:00:00Z')];
  const plan = planCsvImport(logbookCsv(dives), dives, mk);
  assert.deepEqual(plan.problems, []);
  assert.equal(plan.updated.length, 0);
  assert.equal(plan.unchanged, 2);
});

test('edited cells update the dive and keep the profile', () => {
  const dives = [dive('a', '2026-01-01T10:00:00+02:00')];
  const rows = parseCsv(logbookCsv(dives));
  const h = rows[0];
  rows[1][h.indexOf('Site')] = 'Aliwal Shoal';
  rows[1][h.indexOf('Buddy')] = 'Sam';
  rows[1][h.indexOf('Max depth (m)')] = '19,2';
  rows[1][h.indexOf('Entry (Shore/Boat)')] = 'shore';
  const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\n');
  const plan = planCsvImport(csv, dives, mk);
  assert.deepEqual(plan.problems, []);
  const d = plan.updated[0];
  assert.equal(d.site, 'Aliwal Shoal');
  assert.equal(d.buddy, 'Sam');
  assert.equal(d.maxDepth, 19.2);
  assert.equal(d.log?.entry, 'Shore');
  assert.equal(d.samples.length, 3);
  assert.equal(dives[0].site, undefined, 'original untouched until saved');
});

test('bad cells are reported and kept; QR-signed fields stay', () => {
  const dives = [dive('a', '2026-01-01T10:00:00Z', { site: 'Reef', signatures: [{ name: 'Sam', key: 'k', sig: 's', at: '2026-01-01T12:00:00Z' }] })];
  const rows = parseCsv(logbookCsv(dives));
  const h = rows[0];
  rows[1][h.indexOf('Site')] = 'Other reef';
  rows[1][h.indexOf('Weight (kg)')] = 'heavy';
  rows[1][h.indexOf('Notes')] = 'Fixed later';
  const plan = planCsvImport(rows.map((r) => r.join(',')).join('\n'), dives, mk);
  assert.equal(plan.updated[0].site, 'Reef');
  assert.equal(plan.updated[0].notes, 'Fixed later');
  assert.equal(plan.keptSigned, 1);
  assert.match(plan.problems[0], /Weight/);
});

test('day-first dates from a spreadsheet are not flagged, rows without an ID add dives', () => {
  const dives = [dive('a', '2026-08-12T06:00:00+02:00')];
  const rows = parseCsv(logbookCsv(dives));
  const h = rows[0];
  rows[1][h.indexOf('Date and time')] = '12/08/2026 06:00';
  const extra = h.map(() => '');
  extra[h.indexOf('Date and time')] = '2026-09-01 08:30';
  extra[h.indexOf('Duration (min)')] = '40';
  extra[h.indexOf('Max depth (m)')] = '12';
  extra[h.indexOf('Site')] = 'Quarry';
  const plan = planCsvImport([...rows, extra].map((r) => r.join(',')).join('\n'), dives, mk);
  assert.deepEqual(plan.problems, []);
  assert.equal(plan.updated.length, 0);
  assert.equal(plan.added.length, 1);
  assert.equal(plan.added[0].durationSec, 2400);
  assert.equal(plan.added[0].site, 'Quarry');
});
