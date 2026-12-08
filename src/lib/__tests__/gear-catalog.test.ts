import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryOf, lookUp, nameOf, serviceOf } from '../gear-catalog';

test('finds gear from a few letters across brand, model and type', () => {
  const p = lookUp('perd');
  assert.equal(nameOf(p[0]), 'Shearwater Perdix 2');
  assert.equal(categoryOf(p[0]), 'instruments');
  const r = lookUp('apeks xtx');
  assert.ok(r.length >= 2 && r.every((e) => e.brand === 'Apeks'));
  assert.deepEqual(serviceOf(r[0]), { everyMonths: 12, everyDives: 100 });
  assert.ok(lookUp('scubapro fins').every((e) => e.kind === 'Fins'));
  assert.equal(nameOf(lookUp('12 l steel')[0]), '12 L steel');
  assert.deepEqual(lookUp('x'), []);
});

test("the diver's own gear comes first", () => {
  const mine = [{ brand: 'Scubapro', model: 'MK25 custom', category: 'breathing' as const }];
  assert.equal(lookUp('mk25', mine)[0].model, 'MK25 custom');
});
