import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diveCount, divesSinceService, matches, packProgress, serviceState, type GearItem, type Kit, type PackList } from '../gear';

const reg: GearItem = { id: 'r', name: 'Regulator set', category: 'breathing', priorDives: 50, weightKg: 1.4 };
const suit: GearItem = { id: 's', name: '3 mm suit', category: 'exposure', weightKg: 2 };
const kits: Kit[] = [{ id: 'trop', name: 'Tropical', itemIds: ['r', 's'] }, { id: 'cold', name: 'Cold', itemIds: ['r'] }];

test('dive count adds prior dives and dives logged with a kit holding the item', () => {
  const dives = [{ kitId: 'trop', start: '2026-01-02T09:00' }, { kitId: 'cold', start: '2026-07-01T09:00' }, { kitId: undefined, start: '2026-07-02T09:00' }, { kitId: 'gone', start: '2026-07-03T09:00' }];
  assert.equal(diveCount(reg, kits, dives), 52);
  assert.equal(diveCount(suit, kits, dives), 1);
  assert.equal(divesSinceService({ ...reg, service: { last: '2026-06-15' } }, kits, dives), 1);
  assert.equal(divesSinceService(reg, kits, dives), 52);
});

test('service by dives counts from the last service', () => {
  const item = { ...reg, service: { everyDives: 100 } };
  assert.deepEqual(serviceState(item, 88, '2026-12-08'), { label: 'Due in 12 dives', level: 'ok' });
  assert.deepEqual(serviceState(item, 95, '2026-12-08'), { label: 'Due in 5 dives', level: 'soon' });
  assert.deepEqual(serviceState(item, 103, '2026-12-08'), { label: 'Overdue by 3 dives', level: 'due' });
});

test('service by months and the sooner limit wins', () => {
  const item = { ...reg, service: { everyMonths: 12, last: '2026-06-15' } };
  assert.deepEqual(serviceState(item, 10, '2026-12-08'), { label: 'Due Jun 2027', level: 'ok' });
  assert.deepEqual(serviceState(item, 10, '2027-07-01'), { label: 'Overdue since Jun 2027', level: 'due' });
  const both = { ...reg, service: { everyMonths: 12, last: '2026-06-15', everyDives: 20 } };
  assert.equal(serviceState(both, 25, '2026-12-08')?.level, 'due');
  assert.equal(serviceState(reg, 10, '2026-12-08'), null);
});

test('packing progress and bag weight', () => {
  const p: PackList = { id: 'p', name: 'Trip', itemIds: ['r', 's', 'deleted'], packedIds: ['r'], extras: [{ text: 'Defog', packed: false }], limitKg: 23 };
  const r = packProgress(p, [reg, suit]);
  assert.equal(r.total, 3);
  assert.equal(r.done, 1);
  assert.equal(r.weightKg, 1.4);
  assert.deepEqual(r.left, ['3 mm suit', 'Defog']);
});

test('search looks at serial numbers too', () => {
  assert.ok(matches({ ...reg, serial: 'AB123' }, 'ab12'));
  assert.ok(!matches(reg, 'fins'));
});
