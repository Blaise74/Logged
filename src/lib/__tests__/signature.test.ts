/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strokesToPath } from '../signature';

test('strokes become SVG path data', () => {
  assert.equal(strokesToPath([[[1, 2], [3.25, 4]], [[10, 10]]]), 'M1.0 2.0L3.3 4.0M10.0 10.0l0.1 0');
  assert.equal(strokesToPath([[], []]), '');
});
