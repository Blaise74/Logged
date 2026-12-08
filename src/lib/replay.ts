import type { Sample } from './types';

/** One point of the replay path, metres. x and y are illustrative; z is the logged depth. */
export interface PathPoint { t: number; x: number; y: number; z: number }

function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

/**
 * Dive computers only record depth, so the horizontal route is made up: a gentle, repeatable
 * meander (same dive, same route) that slows down on the way up and down, like a real dive.
 */
export function buildPath(samples: Sample[], id: string): PathPoint[] {
  if (!samples.length) return [];
  const seed = seedOf(id) * 1000;
  const out: PathPoint[] = [];
  let x = 0, y = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (i > 0) {
      const prev = samples[i - 1];
      const dt = Math.max(0, s.t - prev.t);
      const vz = Math.abs(s.depth - prev.depth) / Math.max(dt, 1);
      // About 8 m a minute along the reef, slower while changing depth, nearly still at the surface.
      const speed = (8 / 60) * Math.max(0.15, 1 - vz * 4) * (s.depth < 1 ? 0.2 : 1);
      const u = s.t / 600;
      const heading = seed + Math.sin(u * 1.3 + seed) * 1.6 + Math.sin(u * 3.1 + seed * 2) * 0.6 + u * 0.8;
      x += Math.cos(heading) * speed * dt;
      y += Math.sin(heading) * speed * dt;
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
