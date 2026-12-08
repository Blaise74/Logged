import { endDate, startDate } from './dive-math';
import type { Dive } from './types';

/**
 * Bühlmann ZHL-16C, nitrogen only, with a high gradient factor. This is a
 * planning estimate from the logged profiles, not a dive computer: the
 * computer on the diver's wrist always has the final say.
 */
const HALF = [5, 8, 12.5, 18.5, 27, 38.3, 54.3, 77, 109, 146, 187, 239, 305, 390, 498, 635];
const A = [1.1696, 1.0, 0.8618, 0.7562, 0.62, 0.5043, 0.441, 0.4, 0.375, 0.35, 0.3295, 0.3065, 0.2835, 0.261, 0.248, 0.2327];
const B = [0.5578, 0.6514, 0.7222, 0.7825, 0.8126, 0.8434, 0.8693, 0.891, 0.9092, 0.9222, 0.9319, 0.9403, 0.9477, 0.9544, 0.9602, 0.9653];
const SURFACE = 1.01325;
const WATER_VAPOUR = 0.0627;
const AIR_N2 = 0.7902;
export const GF_HIGH = 0.85;

export type Tissues = number[];

const ambient = (depth: number) => SURFACE + Math.max(depth, 0) / 10;

export const freshTissues = (): Tissues => HALF.map(() => AIR_N2 * (SURFACE - WATER_VAPOUR));

/** Loads tissues for `minutes` at a constant depth breathing a gas with this nitrogen fraction. */
export function load(t: Tissues, depth: number, minutes: number, fN2 = AIR_N2): Tissues {
  if (minutes <= 0) return t;
  const pi = (ambient(depth) - WATER_VAPOUR) * fN2;
  return t.map((p, i) => p + (pi - p) * (1 - Math.pow(2, -minutes / HALF[i])));
}

/** True when every compartment can surface directly within the gradient factor. */
export function canSurface(t: Tissues, gf = GF_HIGH): boolean {
  return t.every((p, i) => {
    const tolerated = (p - A[i] * gf) / (gf / B[i] - gf + 1);
    return tolerated <= SURFACE;
  });
}

/** No-stop time in whole minutes at a depth, capped at `cap`. */
export function ndl(t: Tissues, depth: number, fN2 = AIR_N2, cap = 120): number {
  let cur = t;
  for (let m = 0; m < cap; m++) {
    cur = load(cur, depth, 1, fN2);
    if (!canSurface(cur)) return m;
  }
  return cap;
}

const n2Of = (d: Dive) => {
  const g = d.gases?.[0];
  return g ? Math.max(0, 1 - g.o2 / 100 - g.he / 100) : AIR_N2;
};

/** Loads the tissues through one logged dive. Dives without a profile use a square profile at average depth. */
export function loadDive(t: Tissues, d: Dive): Tissues {
  const fN2 = n2Of(d);
  const s = d.samples;
  if (s.length < 2) return load(t, d.avgDepth ?? d.maxDepth * 0.6, d.durationSec / 60, fN2);
  let cur = t;
  for (let i = 1; i < s.length; i++) {
    const dt = (s[i].t - s[i - 1].t) / 60;
    if (dt > 0) cur = load(cur, (s[i].depth + s[i - 1].depth) / 2, dt, fN2);
  }
  return cur;
}

/** Tissue state now, from every dive that ended in the last 48 hours. */
export function tissuesNow(dives: Dive[], now = new Date()): { tissues: Tissues; last?: Dive } {
  const since = now.getTime() - 48 * 3600e3;
  const recent = dives.filter((d) => endDate(d).getTime() > since && startDate(d).getTime() <= now.getTime())
    .sort((a, b) => startDate(a).getTime() - startDate(b).getTime());
  let t = freshTissues();
  let clock = recent.length ? startDate(recent[0]).getTime() : now.getTime();
  for (const d of recent) {
    t = load(t, 0, (startDate(d).getTime() - clock) / 60e3);
    t = loadDive(t, d);
    clock = endDate(d).getTime();
  }
  t = load(t, 0, (now.getTime() - clock) / 60e3);
  return { tissues: t, last: recent[recent.length - 1] };
}

export interface IntervalAdvice {
  ndlNow: number;
  /** Minutes more to wait before `wantMin` fits without stops, when it doesn't fit now. */
  waitMin?: number;
}

/** How long a planned dive can be now, and how long to wait for a wanted bottom time. */
export function intervalAdvice(t: Tissues, depth: number, wantMin: number, fN2 = AIR_N2): IntervalAdvice {
  const ndlNow = ndl(t, depth, fN2);
  if (ndlNow >= wantMin) return { ndlNow };
  for (let w = 10; w <= 24 * 60; w += 10) {
    if (ndl(load(t, 0, w), depth, fN2) >= wantMin) return { ndlNow, waitMin: w };
  }
  return { ndlNow };
}

export const fN2For = (o2Percent: number) => 1 - o2Percent / 100;
