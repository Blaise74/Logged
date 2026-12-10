/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSample, sampleDives } from '../sample-dives';

test('sample dives look like real dives', () => {
  const dives = sampleDives(new Date('2026-12-10T12:00:00Z'));
  assert.equal(dives.length, 10);
  assert.ok(dives.filter((d) => d.handSignatures?.length).length >= 3, 'some are signed');
  for (const d of dives) {
    assert.ok(isSample(d));
    assert.ok(d.samples.length > 50);
    assert.equal(d.samples[0].depth, 0);
    assert.ok(Math.max(...d.samples.map((s) => s.depth)) <= d.maxDepth + 1);
    assert.ok(d.samples.some((s) => Math.abs(s.depth - 5) < 0.5), 'has a safety stop');
  }
  assert.ok(dives.some((d) => d.samples.some((s) => s.heartRate)), 'some carry heart rate');
});
