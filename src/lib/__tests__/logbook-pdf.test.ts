/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heartText, logbookHtml, numbered, profileSvg } from '../logbook-pdf';
import type { Dive } from '../types';

const dive = (id: string, start: string, extra: Partial<Dive> = {}): Dive => ({
  id, start, durationSec: 2700, maxDepth: 18.4, source: { kind: 'manual' },
  samples: [{ t: 0, depth: 0 }, { t: 600, depth: 18.4 }, { t: 2700, depth: 0 }], ...extra,
});

test('dives are numbered oldest first', () => {
  const n = numbered([dive('b', '2026-02-01T10:00:00Z'), dive('a', '2026-01-01T10:00:00Z')]);
  assert.deepEqual(n.map((x) => [x.dive.id, x.no]), [['a', 1], ['b', 2]]);
});

test('logbook page escapes text and shows signatures and totals', () => {
  const html = logbookHtml([
    dive('a', '2026-01-01T10:00:00Z', { site: 'Two Mile <Reef>', notes: 'Saw a "whale" & a ray', tanks: [{ sizeL: 12, startBar: 200, endBar: 60, gas: { o2: 32, he: 0 } }],
      handSignatures: [{ id: 's', name: 'Sam', role: 'Divemaster', path: 'M0 0 L10 10', at: '2026-01-01T12:00:00Z' }] }),
  ], { name: 'Blaise' });
  assert.match(html, /Two Mile &lt;Reef&gt;/);
  assert.match(html, /&quot;whale&quot; &amp; a ray/);
  assert.match(html, /EAN32/);
  assert.match(html, /200 → 60 bar/);
  assert.match(html, /Sam · Divemaster/);
  assert.match(html, /<b>1<\/b>dives/);
});

test('square profile when the dive has no depth recording', () => {
  const svg = profileSvg(dive('a', '2026-01-01T10:00:00Z', { samples: [] }));
  assert.match(svg, /square profile/);
  assert.match(svg, /18.4 m/);
  assert.match(svg, /45 min/);
  assert.equal(profileSvg(dive('b', '2026-01-01T10:00:00Z', { samples: [], maxDepth: 0 })), '');
});

test('heart rate shows only when recorded', () => {
  assert.equal(heartText(dive('a', '2026-01-01T10:00:00Z')), '');
  const d = dive('b', '2026-01-01T10:00:00Z', { samples: [{ t: 0, depth: 0, heartRate: 80 }, { t: 60, depth: 5, heartRate: 100 }, { t: 120, depth: 0 }] });
  assert.equal(heartText(d), 'avg 90 · max 100 bpm');
});

test('one dive per page layout gives each dive its own page with running totals', () => {
  const html = logbookHtml([dive('a', '2026-01-01T10:00:00Z'), dive('b', '2026-01-02T10:00:00Z')], {}, new Date('2026-02-01T00:00:00Z'), 'page');
  assert.equal(html.match(/class="dive page"/g)?.length, 2);
  assert.match(html, /Dives to date: <b>2<\/b>/);
  assert.match(html, /Verified by/);
  const compact = logbookHtml([dive('a', '2026-01-01T10:00:00Z')]);
  assert.doesNotMatch(compact, /class="dive page"/);
});
