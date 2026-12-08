import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestShift, depthAt, exifTakenAt, secondsIntoDive } from '../photos';

const dive = { start: '2024-03-02T10:00:00+02:00', durationSec: 3000 };

test('reads iOS and Android EXIF times', () => {
  assert.equal(exifTakenAt({ '{Exif}': { DateTimeOriginal: '2024:03:02 10:20:00' } }, dive.start), '2024-03-02T10:20:00+02:00');
  assert.equal(exifTakenAt({ DateTimeOriginal: '2024:03:02 10:20:00', OffsetTimeOriginal: '+03:00' }, dive.start), '2024-03-02T10:20:00+03:00');
  assert.equal(exifTakenAt({}, dive.start), undefined);
  assert.equal(exifTakenAt(null, dive.start), undefined);
});

test('places photos in the dive and finds a camera clock shift', () => {
  assert.equal(secondsIntoDive('2024-03-02T10:20:00+02:00', dive), 1200);
  assert.equal(secondsIntoDive('2024-03-02T12:20:00+02:00', dive), undefined);
  // Camera left on home time, one hour behind.
  const shots = ['2024-03-02T09:10:00+02:00', '2024-03-02T09:25:00+02:00', '2024-03-02T09:40:00+02:00'];
  assert.equal(bestShift(shots, dive), 60);
  assert.equal(bestShift(['2024-03-02T10:05:00+02:00'], dive), 0);
});

test('depth between samples', () => {
  const s = [{ t: 0, depth: 0 }, { t: 100, depth: 10 }, { t: 200, depth: 20 }];
  assert.equal(depthAt(s, 150), 15);
  assert.equal(depthAt(s, 500), 20);
  assert.equal(depthAt([], 5), undefined);
});
