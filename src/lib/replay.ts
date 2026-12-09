import type { Sample } from './types';

/** One point of the replay path, metres. x and y are illustrative; z is the logged depth. */
export interface PathPoint { t: number; x: number; y: number; z: number }

function seedOf(id: string | number): number {
  if (typeof id === 'number') return id >>> 0;
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Small seeded random number generator (mulberry32), so a seed always gives the same route. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh random seed, for a new route each time. */
export const newRouteSeed = () => Math.floor(Math.random() * 2 ** 31);

/**
 * Dive computers only record depth, so the horizontal route is made up. Each seed gives a
 * different wandering route: the diver swims a while, turns (gently or sharply) every 20 to 90
 * seconds, changes pace, and on about half the dives turns back to head home, like a real reef
 * dive. It slows down while going up or down and nearly stops at the surface.
 */
export function buildPath(samples: Sample[], seed: string | number): PathPoint[] {
  if (!samples.length) return [];
  const r = rng(seedOf(seed));
  const total = samples[samples.length - 1].t;
  const out: PathPoint[] = [];
  let x = 0, y = 0;
  let heading = r() * Math.PI * 2;
  let target = heading;
  let pace = 0.8 + r() * 0.4;
  let nextTurn = 15 + r() * 60;
  let turnBackAt = r() < 0.5 ? total * (0.4 + r() * 0.2) : Infinity;
  const wobble = r() * 100;
  const steer = 0.05 + r() * 0.04; // radians a second
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (i > 0) {
      const prev = samples[i - 1];
      const dt = Math.max(0, s.t - prev.t);
      if (s.t >= turnBackAt) {
        target = heading + Math.PI * (r() < 0.5 ? 1 : -1) * (0.8 + r() * 0.3);
        turnBackAt = Infinity;
        nextTurn = s.t + 60 + r() * 60;
      } else if (s.t >= nextTurn) {
        const big = r() < 0.2;
        target = heading + (r() - 0.5) * (big ? 3 : 1.4);
        pace = 0.6 + r() * 0.7;
        nextTurn = s.t + 20 + r() * 70;
      }
      const diff = target - heading;
      heading += Math.max(-steer * dt, Math.min(steer * dt, diff));
      const vz = Math.abs(s.depth - prev.depth) / Math.max(dt, 1);
      // About 8 m a minute along the reef, slower while changing depth, nearly still at the surface.
      const speed = (8 / 60) * pace * Math.max(0.15, 1 - vz * 4) * (s.depth < 1 ? 0.2 : 1);
      const h = heading + Math.sin(s.t / 23 + wobble) * 0.18;
      x += Math.cos(h) * speed * dt;
      y += Math.sin(h) * speed * dt;
    }
    out.push({ t: s.t, x, y, z: s.depth });
  }
  // Centre the route so it turns around its middle.
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of out) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  return out.map((p) => ({ ...p, x: p.x - cx, y: p.y - cy }));
}

/** Half the width of the square the route fits in, metres. */
export function extent(path: PathPoint[]): number {
  let m = 1;
  for (const p of path) m = Math.max(m, Math.abs(p.x), Math.abs(p.y));
  return m;
}

/** Position at time t, blending between samples. */
export function pointAt(path: PathPoint[], t: number): PathPoint {
  if (!path.length) return { t, x: 0, y: 0, z: 0 };
  if (t <= path[0].t) return path[0];
  const last = path[path.length - 1];
  if (t >= last.t) return last;
  let lo = 0, hi = path.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (path[mid].t <= t) lo = mid; else hi = mid; }
  const a = path[lo], b = path[hi];
  const f = (t - a.t) / Math.max(b.t - a.t, 1e-6);
  return { t, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f };
}

/** Index of the last sample at or before t. */
export function sampleIndexAt(samples: Sample[], t: number): number {
  let lo = 0, hi = samples.length - 1;
  if (hi < 0) return -1;
  if (t >= samples[hi].t) return hi;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (samples[mid].t <= t) lo = mid; else hi = mid; }
  return lo;
}

/** A simple rotatable 3D view: yaw turns around the vertical, tilt looks down from above. */
export function project(p: { x: number; y: number; z: number }, yaw: number, tilt: number, scale: number, depthScale: number) {
  const rx = p.x * Math.cos(yaw) - p.y * Math.sin(yaw);
  const ry = p.x * Math.sin(yaw) + p.y * Math.cos(yaw);
  return { sx: rx * scale, sy: ry * scale * Math.sin(tilt) + p.z * depthScale * Math.cos(tilt), d: ry };
}
