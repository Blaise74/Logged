/** Subsurface XML (.ssrf / .xml) import. Subsurface downloads from almost every dive computer. */
import type { Gas, ParsedDive, Sample, Tank } from '../types';
import { avgDepthOf } from './fit';
import { arr, parseXml, text } from './xml';

const unit = (v: any): number | undefined => {
  const t = text(v);
  if (!t) return undefined;
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : undefined;
};

/** "52:30 min", "1:02:03", "45 min" -> seconds */
export function durationToSec(v: any): number | undefined {
  const t = text(v);
  if (!t) return undefined;
  const parts = t.replace(/\s*min.*$/, '').trim().split(':').map((p) => parseFloat(p));
  if (parts.some((p) => !Number.isFinite(p))) return undefined;
  if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
  if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
  return Math.round(parts[0] * 60);
}

function gps(v: any): { lat?: number; lon?: number } {
  const t = text(v);
  if (!t) return {};
  const [lat, lon] = t.split(/[\s,]+/).map(parseFloat);
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : {};
}

export function parseSubsurface(xml: string, fileName?: string): ParsedDive[] {
  const doc = parseXml(xml);
  const root = doc.divelog;
  if (!root) throw new Error('Not a Subsurface file');

  const sites = new Map<string, any>();
  for (const block of arr(root.divesites)) for (const s of arr(block.site)) sites.set(String(s['@_uuid']).trim(), s);

  const all: any[] = [];
  for (const block of arr(root.dives)) {
    all.push(...arr(block.dive));
    for (const trip of arr(block.trip)) all.push(...arr(trip.dive).map((d) => ({ ...d, __trip: trip['@_location'] })));
  }

  return all.map((d): ParsedDive => {
    const dc = arr(d.divecomputer)[0] ?? {};
    let carriedTemp: number | undefined;
    let carriedPressure: number | undefined;
    const samples: Sample[] = arr(dc.sample).map((s: any) => {
      const temp = unit(s['@_temp']);
      if (temp !== undefined) carriedTemp = temp;
      const p = unit(s['@_pressure']);
      if (p !== undefined) carriedPressure = p;
      const out: Sample = { t: durationToSec(s['@_time']) ?? 0, depth: unit(s['@_depth']) ?? 0 };
      if (carriedTemp !== undefined) out.temp = carriedTemp;
      if (carriedPressure !== undefined) out.pressure = carriedPressure;
      const hr = unit(s['@_heartbeat']);
      if (hr !== undefined) out.heartRate = hr;
      const ndl = durationToSec(s['@_ndl']);
      if (ndl !== undefined) out.ndl = ndl;
      return out;
    });

    const site = sites.get(String(d['@_divesiteid'] ?? '').trim());
    const loc = d.location;
    const pos = gps(site?.['@_gps'] ?? loc?.['@_gps'] ?? d['@_gps']);

    const tanks: Tank[] = arr(d.cylinder).map((c: any) => {
      const o2 = unit(c['@_o2']);
      const he = unit(c['@_he']);
      return {
        sizeL: unit(c['@_size']),
        startBar: unit(c['@_start']),
        endBar: unit(c['@_end']),
        gas: { o2: o2 ?? 21, he: he ?? 0 },
      };
    });

    const date = text(d['@_date']);
    const time = text(d['@_time']) ?? '00:00:00';
    const temps = samples.map((s) => s.temp).filter((v): v is number => v !== undefined);
    const maxDepth = unit(dc.depth?.['@_max']) ?? samples.reduce((m, s) => Math.max(m, s.depth), 0);
    const tags = text(d['@_tags'])?.split(',').map((s) => s.trim()).filter(Boolean);

    return {
      number: unit(d['@_number']),
      start: `${date}T${time.length === 5 ? time + ':00' : time}`,
      durationSec: durationToSec(d['@_duration']) ?? (samples.length ? samples[samples.length - 1].t : 0),
      maxDepth: Math.round(maxDepth * 10) / 10,
      avgDepth: unit(dc.depth?.['@_mean']) ?? avgDepthOf(samples),
      minTemp: unit(dc.temperature?.['@_water']) ?? (temps.length ? Math.min(...temps) : undefined),
      maxTemp: temps.length ? Math.max(...temps) : undefined,
      site: text(site?.['@_name']) ?? text(loc),
      lat: pos.lat,
      lon: pos.lon,
      buddy: arr(d.buddy).map(text).filter(Boolean).join(', ') || undefined,
      notes: text(d.notes),
      tanks: tanks.length ? tanks : undefined,
      gases: tanks.map((t) => t.gas).filter((g): g is Gas => !!g),
      rating: unit(d['@_rating']),
      tags: d.__trip ? [...(tags ?? []), d.__trip] : tags,
      source: { kind: 'subsurface', device: text(dc['@_model']), file: fileName },
      samples,
    };
  }).filter((d) => d.start && !d.start.startsWith('undefined')).sort((x, y) => x.start.localeCompare(y.start));
}
