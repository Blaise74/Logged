import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupSites } from '../sites';
import type { Dive } from '../types';

const dive = (id: string, start: string, site: string | undefined, lat?: number, lon?: number, maxDepth = 10): Dive =>
  ({ id, start, site, lat, lon, maxDepth, durationSec: 1800, samples: [], source: { kind: 'manual' } });

test('groups dives by site name and nearby position', () => {
  const { sites, unplaced } = groupSites([
    dive('a', '2024-01-01T10:00:00Z', 'Blue Hole', -21.1, 55.2, 18),
    dive('b', '2024-02-01T10:00:00Z', 'blue hole ', -21.1001, 55.2002, 25),
    dive('c', '2024-03-01T10:00:00Z', 'Reef', -21.3, 55.4),
    dive('d', '2024-03-02T10:00:00Z', 'No GPS'),
    dive('e', '2024-03-03T10:00:00Z', 'Null island', 0, 0),
  ]);
  assert.equal(unplaced, 2);
  assert.equal(sites.length, 2);
  assert.equal(sites[0].dives.length, 2);
  assert.equal(sites[0].deepest, 25);
  assert.equal(sites[0].dives[0].id, 'b');
});

test('the same name far apart makes two sites', () => {
  const { sites } = groupSites([
    dive('a', '2024-01-01T10:00:00Z', 'Coral Garden', 27.9, 34.3),
    dive('b', '2024-01-02T10:00:00Z', 'Coral Garden', -8.3, 115.6),
  ]);
  assert.equal(sites.length, 2);
});
