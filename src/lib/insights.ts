import { safetyStopSec, sac, startDate } from './dive-math';
import { lifeList } from './species';
import type { Dive } from './types';

/** Local hour the dive started, as the dive computer wrote it. */
const hourOf = (d: Dive) => Number(d.start.slice(11, 13));
export const isNight = (d: Dive) => { const h = hourOf(d); return h >= 18 || h < 5; };
const yearOf = (d: Dive) => Number(d.start.slice(0, 4));
const monthKey = (d: Dive) => d.start.slice(0, 7);
const byStart = (a: Dive, b: Dive) => startDate(a).getTime() - startDate(b).getTime();

// ---------- Buddies ----------

/** Splits a buddy field such as "Roxy Shawe, Gary S & Mika" into names. */
export function buddyNames(field?: string): string[] {
  if (!field) return [];
  return field.split(/\s*(?:,|;|\/|&|\band\b|\n)\s*/i).map((x) => x.trim()).filter((x) => x.length > 1);
}

export interface Buddy {
  name: string;
  initials: string;
  count: number;
  first: string;
  last: string;
  lastSite?: string;
  /** Species you both logged on dives together. */
  sharedSpecies: number;
  diveIds: string[];
}

export const initialsOf = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

export function buddies(dives: Dive[]): Buddy[] {
  const map = new Map<string, Buddy & { species: Set<string> }>();
  for (const d of [...dives].sort(byStart)) {
    for (const name of buddyNames(d.buddy)) {
      const key = name.toLowerCase();
      let b = map.get(key);
      if (!b) {
        b = { name, initials: initialsOf(name), count: 0, first: d.start, last: d.start, sharedSpecies: 0, diveIds: [], species: new Set() };
        map.set(key, b);
      }
      b.count++;
      b.last = d.start;
      b.lastSite = d.site ?? b.lastSite;
      b.diveIds.push(d.id);
      for (const s of d.species ?? []) b.species.add(s.toLowerCase());
    }
  }
  return [...map.values()]
    .map(({ species, ...b }) => ({ ...b, sharedSpecies: species.size }))
    .sort((a, b) => b.count - a.count || b.last.localeCompare(a.last));
}

// ---------- Year in review ----------

export interface Recap {
  year: number;
  dives: number;
  hours: number;
  newSpecies: number;
  deepest?: Dive;
  longest?: Dive;
  coldest?: Dive;
  nightDives: number;
  sites: number;
  buddies: number;
  topBuddy?: { name: string; count: number };
  topSite?: { name: string; count: number };
  firstSighting?: string;
  /** Average air use this year and the year before, L/min. */
  sacNow?: number;
  sacBefore?: number;
  /** Most underwater time of any year so far, or the last year that beat it. */
  bestSince?: number | 'ever';
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);

export function years(dives: Dive[]): number[] {
  return [...new Set(dives.map(yearOf))].filter((y) => y > 1900).sort((a, b) => b - a);
}

export function recap(dives: Dive[], year: number): Recap {
  const these = dives.filter((d) => yearOf(d) === year).sort(byStart);
  const max = <K extends keyof Dive>(k: K, sign = 1) =>
    these.filter((d) => typeof d[k] === 'number').sort((a, b) => sign * ((b[k] as number) - (a[k] as number)))[0];
  const count = (xs: string[]) => {
    const m = new Map<string, { name: string; count: number }>();
    for (const x of xs) { const k = x.toLowerCase(); const e = m.get(k) ?? { name: x, count: 0 }; e.count++; m.set(k, e); }
    return [...m.values()].sort((a, b) => b.count - a.count);
  };
  const sites = count(these.map((d) => d.site).filter((x): x is string => !!x));
  const pals = count(these.flatMap((d) => buddyNames(d.buddy)));
  const life = lifeList(dives).filter((e) => yearOf({ start: e.first } as Dive) === year);
  const firstSighting = life.sort((a, b) => a.first.localeCompare(b.first))[0]?.name;
  const totals = new Map<number, number>();
  for (const d of dives) totals.set(yearOf(d), (totals.get(yearOf(d)) ?? 0) + d.durationSec);
  const mine = totals.get(year) ?? 0;
  const beaten = [...totals].filter(([y, t]) => y < year && t >= mine).map(([y]) => y).sort((a, b) => b - a)[0];
  const earlier = [...totals.keys()].some((y) => y < year);
  const sacOf = (y: number) => avg(dives.filter((d) => yearOf(d) === y).map(sac).filter((x): x is number => x !== undefined));
  const sacNow = sacOf(year), sacBefore = sacOf(year - 1);
  return {
    year,
    dives: these.length,
    hours: Math.round(these.reduce((a, d) => a + d.durationSec, 0) / 3600),
    newSpecies: life.length,
    deepest: max('maxDepth'),
    longest: max('durationSec'),
    coldest: max('minTemp', -1),
    nightDives: these.filter(isNight).length,
    sites: sites.length,
    buddies: pals.length,
    topBuddy: pals[0],
    topSite: sites[0],
    firstSighting,
    sacNow: sacNow === undefined ? undefined : Math.round(sacNow * 10) / 10,
    sacBefore: sacBefore === undefined ? undefined : Math.round(sacBefore * 10) / 10,
    bestSince: !earlier || mine === 0 ? undefined : beaten === undefined ? 'ever' : beaten,
  };
}

/** One plain sentence about the year, for the top of the recap. */
export function recapLine(r: Recap): string {
  const parts: string[] = [];
  if (r.bestSince === 'ever') parts.push('Your most time underwater of any year');
  else if (typeof r.bestSince === 'number' && r.year - r.bestSince > 1) parts.push(`Your most time underwater since ${r.bestSince}`);
  if (r.sacNow !== undefined && r.sacBefore !== undefined && r.sacBefore > 0) {
    const change = (r.sacNow - r.sacBefore) / r.sacBefore;
    if (change <= -0.05) parts.push(`air use down ${Math.round(-change * 100)}%`);
    else if (change >= 0.05) parts.push(`air use up ${Math.round(change * 100)}%`);
  }
  if (!parts.length) return r.dives ? `${r.dives} dives at ${r.sites} ${r.sites === 1 ? 'site' : 'sites'}.` : 'No dives logged this year yet.';
  const s = parts.join(', and ');
  return s[0]!.toUpperCase() + s.slice(1) + '.';
}

// ---------- Challenges and badges ----------

export interface Challenge { id: string; title: string; detail: string; done: number; goal: number }

/** Monthly challenges worked out from the log; they reset on the 1st. */
export function challenges(dives: Dive[], now = new Date()): Challenge[] {
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const month = dives.filter((d) => monthKey(d) === key).sort(byStart);
  const species = [...new Set(month.flatMap((d) => d.species ?? []).map((s) => s.toLowerCase()))];

  // Safety stops in a row, counting back from the latest dive with a profile.
  let streak = 0;
  for (const d of [...dives].sort(byStart).reverse()) {
    if (d.samples.length < 10) continue;
    if (safetyStopSec(d.samples) >= 180) streak++; else break;
  }
  const sites = new Set(month.map((d) => d.site?.toLowerCase()).filter(Boolean));
  const mins = Math.round(month.reduce((a, d) => a + d.durationSec, 0) / 60);
  return [
    { id: 'dives', title: '10 dives this month', detail: month.length ? `${month.length} logged since the 1st` : 'Nothing logged yet this month', done: Math.min(month.length, 10), goal: 10 },
    { id: 'species', title: 'Spot 5 species', detail: species.length ? species.slice(0, 3).join(', ') + (species.length > 3 ? '…' : '') : 'Add what you saw after each dive', done: Math.min(species.length, 5), goal: 5 },
    { id: 'stop', title: 'Safety stop, 5 dives in a row', detail: 'A full 3 minutes between 3 and 6 m, from your profile', done: Math.min(streak, 5), goal: 5 },
    { id: 'time', title: '5 hours underwater', detail: `${mins} min this month`, done: Math.min(mins, 300), goal: 300 },
    { id: 'sites', title: 'Dive 3 different sites', detail: sites.size ? `${sites.size} so far` : 'Explore somewhere new', done: Math.min(sites.size, 3), goal: 3 },
  ];
}

export interface Badge { id: string; title: string; detail: string; earned?: string }

/** Milestones, each with the date of the dive that earned it. */
export function badges(dives: Dive[]): Badge[] {
  const all = [...dives].sort(byStart);
  const nth = (n: number) => all[n - 1]?.start;
  const firstWhere = (f: (d: Dive) => boolean) => all.find(f)?.start;
  let hours = 0, hundredHours: string | undefined;
  for (const d of all) { hours += d.durationSec / 3600; if (!hundredHours && hours >= 100) hundredHours = d.start; }
  const life = lifeList(dives).sort((a, b) => a.first.localeCompare(b.first));
  return [
    { id: 'first', title: 'First dive', detail: 'Your logbook begins', earned: nth(1) },
    { id: 'd25', title: '25 dives', detail: 'Finding your fins', earned: nth(25) },
    { id: 'd50', title: '50 dives', detail: 'Half a century', earned: nth(50) },
    { id: 'd100', title: '100 dives', detail: 'Centurion', earned: nth(100) },
    { id: 'd250', title: '250 dives', detail: 'Old salt', earned: nth(250) },
    { id: 'd500', title: '500 dives', detail: 'More fish than human', earned: nth(500) },
    { id: 'h100', title: '100 hours under', detail: 'Four days underwater', earned: hundredHours },
    { id: 'deep30', title: 'Past 30 m', detail: 'Deep diver territory', earned: firstWhere((d) => d.maxDepth >= 30) },
    { id: 'deep40', title: 'Past 40 m', detail: 'The recreational limit', earned: firstWhere((d) => d.maxDepth >= 40) },
    { id: 'long60', title: 'An hour-long dive', detail: '60 minutes or more', earned: firstWhere((d) => d.durationSec >= 3600) },
    { id: 'night', title: 'Night diver', detail: 'A dive after dark', earned: firstWhere(isNight) },
    { id: 'cold', title: 'Cold water', detail: 'Water at 10° or colder', earned: firstWhere((d) => d.minTemp !== undefined && d.minTemp <= 10) },
    { id: 'warm', title: 'Bathwater', detail: 'Water at 28° or warmer', earned: firstWhere((d) => (d.maxTemp ?? d.minTemp ?? 0) >= 28) },
    { id: 'nitrox', title: 'Nitrox', detail: 'A dive on enriched air', earned: firstWhere((d) => (d.gases ?? d.tanks?.map((t) => t.gas) ?? []).some((g) => g && g.o2 > 21)) },
    { id: 'sp10', title: '10 species', detail: 'Your life list grows', earned: life[9]?.first },
    { id: 'sp50', title: '50 species', detail: 'Fish nerd', earned: life[49]?.first },
    { id: 'sites10', title: '10 sites', detail: 'Explorer', earned: (() => { const s = new Set<string>(); for (const d of all) { if (d.site) s.add(d.site.toLowerCase()); if (s.size >= 10) return d.start; } return undefined; })() },
  ];
}

// ---------- Trips ----------

export interface Trip {
  id: string;
  title: string;
  from: string;
  to: string;
  dives: Dive[];
  sites: string[];
  hours: number;
  deepest: number;
  species: string[];
  buddies: string[];
}

const km = (a: Dive, b: Dive) => {
  if (a.lat === undefined || a.lon === undefined || b.lat === undefined || b.lon === undefined) return 0;
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};

/**
 * Groups dives into trips: dives no more than 2 days apart and within about
 * 300 km of each other. A trip needs three dives, or dives on two
 * different days, so a single day at the local quarry isn't one.
 */
export function trips(dives: Dive[]): Trip[] {
  const all = [...dives].sort(byStart);
  const groups: Dive[][] = [];
  for (const d of all) {
    const g = groups[groups.length - 1];
    const prev = g?.[g.length - 1];
    if (g && prev && startDate(d).getTime() - startDate(prev).getTime() <= 2.5 * 86400e3 && km(prev, d) < 300) g.push(d);
    else groups.push([d]);
  }
  return groups
    .filter((g) => g.length >= 3 || (g.length >= 2 && g[0]!.start.slice(0, 10) !== g[g.length - 1]!.start.slice(0, 10)))
    .map((g) => {
      const counts = new Map<string, number>();
      for (const d of g) if (d.site) counts.set(d.site, (counts.get(d.site) ?? 0) + 1);
      const sites = [...counts.keys()];
      const main = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Dive trip';
      return {
        id: g[0]!.id,
        title: sites.length > 1 ? `${main} and more` : main,
        from: g[0]!.start,
        to: g[g.length - 1]!.start,
        dives: g,
        sites,
        hours: Math.round((g.reduce((a, d) => a + d.durationSec, 0) / 3600) * 10) / 10,
        deepest: Math.max(...g.map((d) => d.maxDepth)),
        species: [...new Map(g.flatMap((d) => d.species ?? []).map((s) => [s.toLowerCase(), s])).values()],
        buddies: [...new Map(g.flatMap((d) => buddyNames(d.buddy)).map((s) => [s.toLowerCase(), s])).values()],
      };
    })
    .reverse();
}
