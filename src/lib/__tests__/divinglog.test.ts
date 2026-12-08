import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeLog, parseDivingLog, parseProfile } from '../import/divinglog';

const row = {
  ID: 1, Number: 1, Divedate: '2012-09-15', Entrytime: '11:34', Country: 'South Africa', City: 'Brits', Place: 'Miracle Waters',
  Divetime: 20, Depth: 5, DepthAvg: 5, Buddy: 'Roxy Shawe', Comments: 'Instructor: Gary\n\nOpen water training', Water: 2, Entry: 1,
  Divetype: '19,1', Tanktype: 2, Tanksize: 12, PresS: 200, PresE: 140, O2: 21, Weather: 'Cloudy', UWCurrent: 'No Current',
  Surface: 'No Waves', Visibility: 3, VisHor: '2', Airtemp: 30, Watertemp: 17, Weight: 8, Deco: 0, Rep: 1, Altitude: 'EL - 3',
  Divesuit: '1-Piece Wetsuit', Computer: 'Mares Nemo Excel', UsedEquip: '3', ShopID: 1, TripID: '', Divemaster: 'Leon', Boat: '',
};

test('Diving Log rows become logbook pages', () => {
  const [d] = parseDivingLog({
    logbook: [row], divetype: [{ ID: 1, Typename: 'Fun' }, { ID: 19, Typename: 'Training' }],
    equipment: [{ ID: 3, Object: 'Nemo Excel', Manufacturer: 'Mares' }], shop: [{ ID: 1, ShopName: 'Scubaversity' }],
  }, 'x.sql');
  assert.equal(d.start, '2012-09-15T11:34:00');
  assert.equal(d.durationSec, 1200);
  assert.equal(d.source.device, 'Mares Nemo Excel');
  assert.deepEqual(d.tanks?.[0], { sizeL: 12, startBar: 200, endBar: 140, gas: { o2: 21, he: 0 } });
  assert.deepEqual(d.log, {
    country: 'South Africa', area: 'Brits', repetitive: true, altitude: 'EL - 3', tankMaterial: 'Steel', weather: 'Cloudy',
    current: 'No Current', surface: 'No Waves', visibility: 'Poor', visibilityM: '2', airTemp: 30, water: 'Fresh', entry: 'Shore',
    weightKg: 8, suit: '1-Piece Wetsuit', activities: ['Training', 'Fun'], equipment: ['Mares Nemo Excel'], operator: 'Scubaversity',
    divemaster: 'Leon', instructor: 'Gary',
  });
});

test('profile records are depth in centimetres', () => {
  const s = parseProfile('00202000000000219000000000', 15);
  assert.deepEqual(s.map((x) => x.depth), [0, 2.02, 2.19, 0]);
  assert.deepEqual(s.map((x) => x.t), [0, 15, 30, 45]);
});

test('merging keeps what is there and replaces notes that had fields packed in', () => {
  const [extra] = parseDivingLog({ logbook: [row] }, 'x.sql');
  const base = { ...extra, notes: `${extra.notes}\n\nPlace: Brits\nDivemaster: Leon`, buddy: 'Someone', log: { weather: 'Sunny' } as import('../types').LogDetails };
  const m = mergeLog(base, extra);
  assert.equal(m.notes, extra.notes);
  assert.equal(m.buddy, 'Someone');
  assert.equal(m.log?.weather, 'Sunny');
  assert.equal(m.log?.divemaster, 'Leon');
});
