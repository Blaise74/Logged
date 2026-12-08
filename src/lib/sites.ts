import type { Dive } from './types';
import { plannedKey, type PlannedSite } from './use-planned';

export interface Site {
  key: string;
  name: string;
  lat: number;
  lon: number;
  dives: Dive[]; // newest first
  deepest: number;
  /** Set for a site you've added to dive later. */
  planned?: PlannedSite;
}

const valid = (d: Dive) =>
  Number.isFinite(d.lat) && Number.isFinite(d.lon) && !(d.lat === 0 && d.lon === 0) &&
  Math.abs(d.lat!) <= 90 && Math.abs(d.lon!) <= 180;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/**
 * Groups dives with a position into dive sites. Dives share a site when they
 * have the same site name and lie within about 2 km of each other; unnamed
 * dives group by position alone.
 */
export function groupSites(dives: Dive[]): { sites: Site[]; unplaced: number } {
  const groups = new Map<string, Dive[]>();
  let unplaced = 0;
  for (const d of dives) {
    if (!valid(d)) { unplaced++; continue; }
    const name = d.site?.trim().toLowerCase() ?? '';
    const cell = `${Math.round(d.lat! * 50)},${Math.round(d.lon! * 50)}`;
    const key = name ? `${name}|${cell}` : `@${cell}`;
    const g = groups.get(key);
    if (g) g.push(d); else groups.set(key, [d]);
  }
  const sites = [...groups.entries()].map(([key, ds]) => {
    ds.sort((a, b) => (a.start < b.start ? 1 : -1));
    return {
      key,
      name: ds.find((d) => d.site?.trim())?.site?.trim() ?? 'Unnamed site',
      lat: median(ds.map((d) => d.lat!)),
      lon: median(ds.map((d) => d.lon!)),
      dives: ds,
      deepest: Math.max(...ds.map((d) => d.maxDepth)),
    };
  });
  sites.sort((a, b) => b.dives.length - a.dives.length);
  return { sites, unplaced };
}

/** Planned sites in the same shape as dived ones, for the map and the site picker. */
export function plannedSites(planned: PlannedSite[]): Site[] {
  return planned.map((p) => ({ key: plannedKey(p.id), name: p.name, lat: p.lat, lon: p.lon, dives: [], deepest: p.depth ?? 0, planned: p }));
}
