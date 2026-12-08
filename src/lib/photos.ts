import type { Dive, Sample } from './types';

type Exif = Record<string, unknown> | null | undefined;

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/** The zone of an ISO time ("+02:00" or "Z"), so camera times without one can borrow the dive's. */
const zoneOf = (iso: string) => iso.match(/([+-]\d\d:\d\d|Z)$/)?.[1] ?? 'Z';

/**
 * When the camera says a photo was taken, as ISO 8601. iOS nests EXIF under
 * "{Exif}"; Android gives flat keys. Cameras store local time without a zone
 * unless OffsetTimeOriginal is set, so we use the dive's zone then.
 */
export function exifTakenAt(exif: Exif, diveStart: string): string | undefined {
  if (!exif) return undefined;
  const nested = (exif['{Exif}'] ?? {}) as Record<string, unknown>;
  const raw = str(nested.DateTimeOriginal) ?? str(exif.DateTimeOriginal) ?? str(exif.DateTime) ?? str((exif['{TIFF}'] as Record<string, unknown> | undefined)?.DateTime);
  const m = raw?.match(/^(\d{4}):(\d\d):(\d\d)[ T](\d\d):(\d\d):(\d\d)/);
  if (!m) return undefined;
  const zone = str(nested.OffsetTimeOriginal) ?? str(exif.OffsetTimeOriginal) ?? zoneOf(diveStart);
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${zone}`;
  return Number.isNaN(Date.parse(iso)) ? undefined : iso;
}

/** Seconds into the dive a photo was taken, after shifting the camera clock; undefined when it's outside the dive. */
export function secondsIntoDive(takenAt: string | undefined, d: Pick<Dive, 'start' | 'durationSec'>, shiftMin = 0): number | undefined {
  if (!takenAt) return undefined;
  const t = (Date.parse(takenAt) + shiftMin * 60e3 - Date.parse(d.start)) / 1000;
  return t >= -60 && t <= d.durationSec + 60 ? Math.min(Math.max(t, 0), d.durationSec) : undefined;
}

/** Depth at a time in the dive, interpolated between samples. */
export function depthAt(samples: Sample[], t: number): number | undefined {
  if (!samples.length) return undefined;
  if (t <= samples[0].t) return samples[0].depth;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    if (t <= b.t) return b.t === a.t ? b.depth : a.depth + ((b.depth - a.depth) * (t - a.t)) / (b.t - a.t);
  }
  return samples[samples.length - 1].depth;
}

/**
 * The clock shift, in whole minutes, that best lines photos up with a dive:
 * we try shifts in 15-minute steps (time zones and summer time) up to ±14 h
 * and keep the smallest one that puts the most photos inside the dive.
 */
export function bestShift(takenAts: string[], d: Pick<Dive, 'start' | 'durationSec'>): number {
  let best = 0, bestCount = -1;
  const shifts = [0];
  for (let m = 15; m <= 14 * 60; m += 15) shifts.push(m, -m);
  for (const s of shifts) {
    const n = takenAts.filter((x) => secondsIntoDive(x, d, s) !== undefined).length;
    if (n > bestCount) { best = s; bestCount = n; }
  }
  return bestCount > 0 ? best : 0;
}
