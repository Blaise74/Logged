import type { Dive, Sample } from './types';

/** Wall-clock start as a Date. Starts without an offset are read as device-local time. */
export function startDate(d: Pick<Dive, 'start'>): Date {
  return new Date(d.start.length === 19 ? d.start : d.start);
}

export function endDate(d: Pick<Dive, 'start' | 'durationSec'>): Date {
  return new Date(startDate(d).getTime() + d.durationSec * 1000);
}

/** Keep the shape of a profile with at most `max` points (keeps the deepest point of each bucket). */
export function downsample(samples: Sample[], max = 400): Sample[] {
  if (samples.length <= max) return samples;
  const out: Sample[] = [samples[0]];
  const bucket = (samples.length - 2) / (max - 2);
  for (let i = 0; i < max - 2; i++) {
    const from = 1 + Math.floor(i * bucket);
    const to = Math.min(samples.length - 1, 1 + Math.floor((i + 1) * bucket));
    let best = samples[from];
    for (let j = from; j < to; j++) if (samples[j].depth > best.depth) best = samples[j];
    out.push(best);
  }
  out.push(samples[samples.length - 1]);
  return out;
}

export interface AscentWarning { fromT: number; toT: number; rate: number }

/** Stretches where the diver rose faster than `limit` m/min, averaged over at least 20 s. */
export function fastAscents(samples: Sample[], limit = 10): AscentWarning[] {
  const out: AscentWarning[] = [];
  let i = 0;
  for (let j = 1; j < samples.length; j++) {
    while (i < j && samples[j].t - samples[i].t > 60) i++;
    const dt = samples[j].t - samples[i].t;
    if (dt < 20) continue;
    const rate = ((samples[i].depth - samples[j].depth) / dt) * 60;
    if (rate > limit) {
      const last = out[out.length - 1];
      if (last && samples[i].t <= last.toT) { last.toT = samples[j].t; last.rate = Math.max(last.rate, rate); }
      else out.push({ fromT: samples[i].t, toT: samples[j].t, rate });
    }
  }
  return out.map((w) => ({ ...w, rate: Math.round(w.rate * 10) / 10 }));
}

/** Longest stay between 3 and 6 m in the last part of the dive, in seconds. */
export function safetyStopSec(samples: Sample[]): number {
  let best = 0, runStart: number | undefined;
  const half = samples.length ? samples[samples.length - 1].t / 2 : 0;
  for (const s of samples) {
    if (s.t >= half && s.depth >= 2.5 && s.depth <= 6.5) { runStart ??= s.t; best = Math.max(best, s.t - runStart); }
    else runStart = undefined;
  }
  return best;
}

/** Surface air consumption in litres per minute at the surface, or undefined if the log lacks tank data. */
export function sac(d: Dive): number | undefined {
  const t = d.tanks?.find((x) => x.sizeL && x.startBar !== undefined && x.endBar !== undefined);
  const avg = d.avgDepth;
  if (!t || avg === undefined || d.durationSec < 60) return undefined;
  const used = ((t.startBar as number) - (t.endBar as number)) * (t.sizeL as number);
  if (used <= 0) return undefined;
  return Math.round((used / (d.durationSec / 60) / (avg / 10 + 1)) * 10) / 10;
}

export function hadDeco(d: Dive): boolean {
  return d.samples.some((s) => s.ndl === 0 && s.depth > 3);
}

export interface NoFly { clearAt: Date; hours: 12 | 18 | 24; reason: string }

/**
 * DAN guideline: wait at least 12 h after a single no-stop dive, 18 h after repetitive dives or
 * multiple days of diving, and well over 18 h (we use 24 h) after a decompression dive.
 */
export function noFly(dives: Dive[], now = new Date()): NoFly | undefined {
  if (!dives.length) return undefined;
  const sorted = [...dives].sort((a, b) => endDate(a).getTime() - endDate(b).getTime());
  const last = sorted[sorted.length - 1];
  const lastEnd = endDate(last);
  const recent = sorted.filter((d) => lastEnd.getTime() - endDate(d).getTime() < 48 * 3600 * 1000);
  let hours: 12 | 18 | 24 = 12;
  let reason = 'after a single no-stop dive';
  if (recent.some(hadDeco)) { hours = 24; reason = 'after a decompression dive'; }
  else if (recent.length > 1) { hours = 18; reason = 'after repeat dives'; }
  const clearAt = new Date(lastEnd.getTime() + hours * 3600 * 1000);
  return clearAt > now ? { clearAt, hours, reason } : undefined;
}

export interface Stats {
  count: number; totalSec: number; deepest?: Dive; longest?: Dive; coldest?: Dive;
  byMonth: { key: string; count: number }[]; sites: number; avgSac?: number;
}

export function stats(dives: Dive[], months = 12, now = new Date()): Stats {
  const by = (f: (d: Dive) => number | undefined, dir: 1 | -1) =>
    dives.filter((d) => f(d) !== undefined).sort((a, b) => dir * ((f(b) as number) - (f(a) as number)))[0];
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  }
  const counts = new Map(keys.map((k) => [k, 0]));
  for (const d of dives) { const k = d.start.slice(0, 7); if (counts.has(k)) counts.set(k, (counts.get(k) as number) + 1); }
  const sacs = dives.map(sac).filter((v): v is number => v !== undefined);
  return {
    count: dives.length,
    totalSec: dives.reduce((a, d) => a + d.durationSec, 0),
    deepest: by((d) => d.maxDepth, 1),
    longest: by((d) => d.durationSec, 1),
    coldest: by((d) => d.minTemp, -1),
    byMonth: keys.map((key) => ({ key, count: counts.get(key) as number })),
    sites: new Set(dives.map((d) => d.site?.trim().toLowerCase()).filter(Boolean)).size,
    avgSac: sacs.length ? Math.round((sacs.reduce((a, b) => a + b, 0) / sacs.length) * 10) / 10 : undefined,
  };
}

export const fmtDuration = (sec: number) => {
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
};
