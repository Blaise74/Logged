/** UDDF (Universal Dive Data Format) import: Shearwater Cloud, Suunto, Mares and many desktop loggers. */
import type { Gas, ParsedDive, Sample, Tank } from '../types';
import { avgDepthOf } from './fit';
import { arr, num, parseXml, text } from './xml';

const kelvinToC = (k?: number) => (k === undefined ? undefined : k > 150 ? round1(k - 273.15) : k);
const paToBar = (p?: number) => (p === undefined ? undefined : p > 2000 ? round1(p / 1e5) : p);
const m3ToL = (v?: number) => (v === undefined ? undefined : v < 1 ? round1(v * 1000) : v);
const round1 = (n: number) => Math.round(n * 10) / 10;

export function parseUddf(xml: string, fileName?: string): ParsedDive[] {
  const doc = parseXml(xml);
  const root = doc.uddf;
  if (!root) throw new Error('Not a UDDF file');

  const byId = new Map<string, any>();
  const index = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(index); return; }
    if (node['@_id']) byId.set(String(node['@_id']), node);
    for (const k of Object.keys(node)) if (!k.startsWith('@_')) index(node[k]);
  };
  index(root);

  const generator = text(root.generator?.name);
  const computer = (() => {
    const dc = arr(root.diver?.owner?.equipment?.divecomputer)[0];
    return dc ? [text(dc.name), text(dc.model)].filter(Boolean).join(' ') || undefined : undefined;
  })();

  const dives: ParsedDive[] = [];
  for (const group of arr(root.profiledata?.repetitiongroup)) {
    for (const d of arr(group.dive)) {
      const before = d.informationbeforedive ?? {};
      const after = d.informationafterdive ?? {};
      const links = arr(before.link).map((l: any) => byId.get(String(l['@_ref'])));
      const site = links.find((n) => n && (n.geography || n.name) && !n.personal);
      const buddies = links.filter((n) => n && n.personal).map((b) => {
        const p = b.personal;
        return [text(p.firstname), text(p.lastname)].filter(Boolean).join(' ');
      }).filter(Boolean);

      const samples: Sample[] = arr(d.samples?.waypoint).map((w: any) => {
        const s: Sample = { t: num(w.divetime) ?? 0, depth: num(w.depth) ?? 0 };
        const temp = kelvinToC(num(w.temperature));
        if (temp !== undefined) s.temp = temp;
        const p = paToBar(num(w.tankpressure));
        if (p !== undefined) s.pressure = p;
        return s;
      }).sort((a, b) => a.t - b.t);

      const tanks: Tank[] = arr(d.tankdata).map((t: any) => {
        const mix = byId.get(String(arr(t.link)[0]?.['@_ref']));
        const gas: Gas | undefined = mix ? mixToGas(mix) : undefined;
        return {
          sizeL: m3ToL(num(t.tankvolume)),
          startBar: paToBar(num(t.tankpressurebegin)),
          endBar: paToBar(num(t.tankpressureend)),
          gas,
        };
      });

      const start = text(before.datetime);
      if (!start) continue;
      const temps = samples.map((s) => s.temp).filter((v): v is number => v !== undefined);
      const maxDepth = num(after.greatestdepth) ?? samples.reduce((m, s) => Math.max(m, s.depth), 0);
      const notes = arr(after.notes?.para).map(text).filter(Boolean).join('\n') || text(after.notes);
      const geo = site?.geography;

      dives.push({
        number: num(before.divenumber),
        start,
        durationSec: Math.round(num(after.diveduration) ?? (samples.length ? samples[samples.length - 1].t : 0)),
        maxDepth: round1(maxDepth),
        avgDepth: num(after.averagedepth) ?? avgDepthOf(samples),
        minTemp: kelvinToC(num(after.lowesttemperature)) ?? (temps.length ? Math.min(...temps) : undefined),
        maxTemp: temps.length ? Math.max(...temps) : undefined,
        site: text(site?.name) ?? text(geo?.location),
        lat: num(geo?.latitude),
        lon: num(geo?.longitude),
        buddy: buddies.length ? buddies.join(', ') : undefined,
        notes: notes || undefined,
        tanks: tanks.length ? tanks : undefined,
        gases: tanks.map((t) => t.gas).filter((g): g is Gas => !!g),
        surfaceIntervalSec: num(before.surfaceintervalbeforedive?.passedtime),
        rating: num(after.rating?.ratingvalue),
        source: { kind: 'uddf', device: computer ?? generator, file: fileName },
        samples,
      });
    }
  }
  return dives;
}

function mixToGas(mix: any): Gas {
  const f = (v?: number) => (v === undefined ? undefined : v <= 1 ? Math.round(v * 100) : v);
  return { o2: f(num(mix.o2)) ?? 21, he: f(num(mix.he)) ?? 0 };
}
