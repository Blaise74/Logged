/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFitDive, FitError } from '../import/fit';
import { FitWriter, FIT_EPOCH } from './fitWriter';

const U8 = 0x02, S8 = 0x01, U16 = 0x84, S32 = 0x85, U32 = 0x86, STR = 0x07, ENUM = 0x00;
const start = Date.UTC(2026, 11, 7, 13, 12, 0) / 1000 - FIT_EPOCH; // 15:12 in Maputo (UTC+2)

function sampleDive(bigEndian = false) {
  const w = new FitWriter();
  if (bigEndian) w.bigEndian();
  w.def(0, 0, [{ num: 1, size: 2, bt: U16 }, { num: 4, size: 4, bt: U32 }, { num: 8, size: 20, bt: STR }])
    .data(0, [{ num: 1, size: 2, bt: U16, value: 1 }, { num: 4, size: 4, bt: U32, value: start }, { num: 8, size: 20, bt: STR, value: 'Descent Mk3' }]);
  // records with depth (mm), temperature, heart rate; one has developer data
  w.def(1, 20, [{ num: 253, size: 4, bt: U32 }, { num: 92, size: 4, bt: U32 }, { num: 13, size: 1, bt: S8 }, { num: 3, size: 1, bt: U8 }], [{ size: 2 }]);
  const prof = [[0, 0], [60, 8000], [120, 18000], [300, 28400], [1500, 20000], [2400, 14000], [2460, 5000], [2640, 5000], [2820, 5000], [3120, 0]];
  for (const [t, mm] of prof) {
    w.data(1, [{ num: 253, size: 4, bt: U32, value: start + t }, { num: 92, size: 4, bt: U32, value: mm }, { num: 13, size: 1, bt: S8, value: mm > 20000 ? 26 : 27 }, { num: 3, size: 1, bt: U8, value: 0xff }], 2);
  }
  // compressed-timestamp record (local 2): 2 s after last
  w.def(2, 20, [{ num: 92, size: 4, bt: U32 }]);
  w.data(2, [{ num: 92, size: 4, bt: U32, value: 0 }], 0, (start + 3122) & 0x1f);
  // tank updates
  w.def(3, 319, [{ num: 253, size: 4, bt: U32 }, { num: 0, size: 4, bt: U32 }, { num: 1, size: 2, bt: U16 }]);
  w.data(3, [{ num: 253, size: 4, bt: U32, value: start }, { num: 0, size: 4, bt: U32, value: 1 }, { num: 1, size: 2, bt: U16, value: 20000 }]);
  w.data(3, [{ num: 253, size: 4, bt: U32, value: start + 3000 }, { num: 0, size: 4, bt: U32, value: 1 }, { num: 1, size: 2, bt: U16, value: 7000 }]);
  // dive gas: EAN32 enabled, a disabled one
  w.def(4, 259, [{ num: 0, size: 1, bt: U8 }, { num: 1, size: 1, bt: U8 }, { num: 2, size: 1, bt: ENUM }]);
  w.data(4, [{ num: 0, size: 1, bt: U8, value: 0 }, { num: 1, size: 1, bt: U8, value: 32 }, { num: 2, size: 1, bt: ENUM, value: 1 }]);
  w.data(4, [{ num: 0, size: 1, bt: U8, value: 0 }, { num: 1, size: 1, bt: U8, value: 50 }, { num: 2, size: 1, bt: ENUM, value: 0 }]);
  // session with start, elapsed, position (semicircles)
  const semi = (deg: number) => Math.round((deg * 2 ** 31) / 180);
  w.def(5, 18, [{ num: 2, size: 4, bt: U32 }, { num: 7, size: 4, bt: U32 }, { num: 3, size: 4, bt: S32 }, { num: 4, size: 4, bt: S32 }]);
  w.data(5, [{ num: 2, size: 4, bt: U32, value: start }, { num: 7, size: 4, bt: U32, value: 3122000 }, { num: 3, size: 4, bt: S32, value: semi(7.135) }, { num: 4, size: 4, bt: S32, value: semi(134.221) }]);
  // dive summary for the session
  w.def(6, 268, [{ num: 0, size: 2, bt: U16 }, { num: 2, size: 4, bt: U32 }, { num: 3, size: 4, bt: U32 }, { num: 4, size: 4, bt: U32 }, { num: 10, size: 4, bt: U32 }, { num: 11, size: 4, bt: U32 }]);
  w.data(6, [{ num: 0, size: 2, bt: U16, value: 18 }, { num: 2, size: 4, bt: U32, value: 19200 }, { num: 3, size: 4, bt: U32, value: 28400 }, { num: 4, size: 4, bt: U32, value: 7200 }, { num: 10, size: 4, bt: U32, value: 214 }, { num: 11, size: 4, bt: U32, value: 3120000 }]);
  // activity: local timestamp 2 h ahead
  w.def(7, 34, [{ num: 253, size: 4, bt: U32 }, { num: 5, size: 4, bt: U32 }]);
  w.data(7, [{ num: 253, size: 4, bt: U32, value: start + 3122 }, { num: 5, size: 4, bt: U32, value: start + 3122 + 7200 }]);
  return w.build();
}

for (const be of [false, true]) {
  test(`parses a Garmin dive (${be ? 'big' : 'little'} endian)`, () => {
    const d = parseFitDive(sampleDive(be), 'dive.fit');
    assert.equal(d.number, 214);
    assert.equal(d.start, '2026-12-07T15:12:00+02:00');
    assert.equal(d.maxDepth, 28.4);
    assert.equal(d.avgDepth, 19.2);
    assert.equal(d.durationSec, 3120);
    assert.equal(d.surfaceIntervalSec, 7200);
    assert.equal(d.source.device, 'Descent Mk3');
    assert.deepEqual(d.gases, [{ o2: 32, he: 0 }]);
    assert.equal(d.samples.length, 11);
    assert.equal(d.samples[3].depth, 28.4);
    assert.equal(d.samples[3].temp, 26);
    assert.equal(d.samples[3].heartRate, undefined);
    assert.equal(d.samples[0].pressure, 200);
    assert.equal(d.samples[9].pressure, 70);
    assert.equal(d.samples[10].t, 3122); // compressed timestamp
    assert.equal(d.minTemp, 26);
    assert.ok(Math.abs((d.lat ?? 0) - 7.135) < 1e-4);
    assert.ok(Math.abs((d.lon ?? 0) - 134.221) < 1e-4);
  });
}

test('rejects files that are not FIT', () => {
  assert.throws(() => parseFitDive(new TextEncoder().encode('hello world, not a fit file')), FitError);
});

test('rejects FIT files with no dive', () => {
  const w = new FitWriter();
  w.def(0, 0, [{ num: 4, size: 4, bt: U32 }]).data(0, [{ num: 4, size: 4, bt: U32, value: start }]);
  assert.throws(() => parseFitDive(w.build()), /no dive/);
});
