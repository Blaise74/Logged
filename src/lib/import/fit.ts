/**
 * Minimal FIT decoder for dive activities (Garmin Descent and other FIT dive computers).
 * Reads only the messages a dive log needs. Spec: Garmin FIT SDK, Protocol 2.0.
 */
import type { Gas, ParsedDive, Sample, Tank } from '../types';

const FIT_EPOCH = 631065600; // 1989-12-31T00:00:00Z in Unix seconds

const MSG = {
  fileId: 0,
  session: 18,
  lap: 19,
  record: 20,
  deviceInfo: 23,
  activity: 34,
  diveGas: 259,
  diveSummary: 268,
  tankUpdate: 319,
  tankSummary: 323,
} as const;

type Value = number | string | number[] | undefined;
type Fields = Record<number, Value>;
interface Message {
  num: number;
  fields: Fields;
}

interface FieldDef {
  num: number;
  size: number;
  baseType: number;
}
interface Definition {
  global: number;
  littleEndian: boolean;
  fields: FieldDef[];
  devSize: number;
}

const BASE_SIZE: Record<number, number> = {
  0: 1, 1: 1, 2: 1, 3: 2, 4: 2, 5: 4, 6: 4, 7: 1, 8: 4, 9: 8, 10: 1, 11: 2, 12: 4, 13: 1, 14: 8, 15: 8, 16: 8,
};

export class FitError extends Error {}

function readOne(view: DataView, off: number, bt: number, le: boolean): number | undefined {
  switch (bt) {
    case 0: case 2: case 13: { const v = view.getUint8(off); return v === 0xff ? undefined : v; }
    case 10: { const v = view.getUint8(off); return v === 0 ? undefined : v; }
    case 1: { const v = view.getInt8(off); return v === 0x7f ? undefined : v; }
    case 3: { const v = view.getInt16(off, le); return v === 0x7fff ? undefined : v; }
    case 4: { const v = view.getUint16(off, le); return v === 0xffff ? undefined : v; }
    case 11: { const v = view.getUint16(off, le); return v === 0 ? undefined : v; }
    case 5: { const v = view.getInt32(off, le); return v === 0x7fffffff ? undefined : v; }
    case 6: { const v = view.getUint32(off, le); return v === 0xffffffff ? undefined : v; }
    case 12: { const v = view.getUint32(off, le); return v === 0 ? undefined : v; }
    case 8: { if (view.getUint32(off, le) === 0xffffffff) return undefined; return view.getFloat32(off, le); }
    case 9: { const v = view.getFloat64(off, le); return Number.isNaN(v) ? undefined : v; }
    case 14: case 15: case 16: {
      const big = bt === 14 ? view.getBigInt64(off, le) : view.getBigUint64(off, le);
      const n = Number(big);
      if (bt === 14 && big === 0x7fffffffffffffffn) return undefined;
      if (bt === 15 && big === 0xffffffffffffffffn) return undefined;
      if (bt === 16 && big === 0n) return undefined;
      return n;
    }
    default: return undefined;
  }
}

function readField(view: DataView, off: number, f: FieldDef, le: boolean): Value {
  const bt = f.baseType & 0x1f;
  if (bt === 7) {
    let s = '';
    for (let i = 0; i < f.size; i++) {
      const c = view.getUint8(off + i);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    try { return s ? decodeURIComponent(escape(s)) : undefined; } catch { return s || undefined; }
  }
  const bs = BASE_SIZE[bt];
  if (!bs || f.size < bs) return undefined;
  const count = Math.floor(f.size / bs);
  if (count === 1) return readOne(view, off, bt, le);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const v = readOne(view, off + i * bs, bt, le);
    if (v !== undefined) out.push(v);
  }
  return out.length ? out : undefined;
}

/** Decode every message of interest in a FIT file (handles chained FIT files). */
export function decodeFit(buf: ArrayBuffer | Uint8Array): Message[] {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const wanted = new Set<number>(Object.values(MSG));
  const out: Message[] = [];
  let pos = 0;
  let sawHeader = false;

  while (pos + 12 <= bytes.length) {
    const headerSize = view.getUint8(pos);
    if ((headerSize !== 12 && headerSize !== 14) || pos + headerSize > bytes.length) break;
    const sig = String.fromCharCode(...bytes.subarray(pos + 8, pos + 12));
    if (sig !== '.FIT') break;
    sawHeader = true;
    const dataSize = view.getUint32(pos + 4, true);
    let off = pos + headerSize;
    const end = Math.min(off + dataSize, bytes.length);
    const defs = new Map<number, Definition>();
    let lastTs = 0;

    while (off < end) {
      const h = view.getUint8(off++);
      if (h & 0x80) {
        // compressed timestamp data message
        const local = (h >> 5) & 0x03;
        const tOff = h & 0x1f;
        let ts = (lastTs & ~0x1f) + tOff;
        if (tOff < (lastTs & 0x1f)) ts += 0x20;
        lastTs = ts;
        const def = defs.get(local);
        if (!def) throw new FitError('Data before definition');
        const fields = readData(view, off, def);
        off += dataLen(def);
        fields[253] = ts;
        if (wanted.has(def.global)) out.push({ num: def.global, fields });
      } else if (h & 0x40) {
        const local = h & 0x0f;
        const hasDev = (h & 0x20) !== 0;
        const le = view.getUint8(off + 1) === 0;
        const global = view.getUint16(off + 2, le);
        const n = view.getUint8(off + 4);
        off += 5;
        const fields: FieldDef[] = [];
        for (let i = 0; i < n; i++) {
          fields.push({ num: view.getUint8(off), size: view.getUint8(off + 1), baseType: view.getUint8(off + 2) });
          off += 3;
        }
        let devSize = 0;
        if (hasDev) {
          const nd = view.getUint8(off++);
          for (let i = 0; i < nd; i++) { devSize += view.getUint8(off + 1); off += 3; }
        }
        defs.set(local, { global, littleEndian: le, fields, devSize });
      } else {
        const def = defs.get(h & 0x0f);
        if (!def) throw new FitError('Data before definition');
        const fields = readData(view, off, def);
        off += dataLen(def);
        const ts = fields[253];
        if (typeof ts === 'number') lastTs = ts;
        if (wanted.has(def.global)) out.push({ num: def.global, fields });
      }
    }
    pos = pos + headerSize + dataSize + 2; // skip file CRC
  }
  if (!sawHeader) throw new FitError('Not a FIT file');
  return out;
}

function dataLen(def: Definition) {
  return def.fields.reduce((a, f) => a + f.size, 0) + def.devSize;
}

function readData(view: DataView, off: number, def: Definition): Fields {
  const fields: Fields = {};
  for (const f of def.fields) {
    if (off + f.size > view.byteLength) throw new FitError('Truncated FIT file');
    fields[f.num] = readField(view, off, f, def.littleEndian);
    off += f.size;
  }
  return fields;
}

const num = (v: Value): number | undefined => (typeof v === 'number' ? v : Array.isArray(v) ? v[0] : undefined);
const semi = (v: Value) => { const n = num(v); return n === undefined ? undefined : (n * 180) / 2 ** 31; };
const fitTime = (v: Value) => { const n = num(v); return n === undefined ? undefined : n + FIT_EPOCH; };

function isoWithOffset(unix: number, offsetSec: number | undefined): string {
  if (offsetSec === undefined || Math.abs(offsetSec) > 14 * 3600) return new Date(unix * 1000).toISOString();
  const local = new Date((unix + offsetSec) * 1000).toISOString().slice(0, 19);
  const sign = offsetSec < 0 ? '-' : '+';
  const a = Math.abs(Math.round(offsetSec / 60));
  return `${local}${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

const MANUFACTURERS: Record<number, string> = { 1: 'Garmin', 23: 'Suunto', 99: 'Shearwater' } as const;

/** Turn a FIT file into a dive. Throws FitError if the file holds no dive. */
export function parseFitDive(buf: ArrayBuffer | Uint8Array, fileName?: string): ParsedDive {
  const msgs = decodeFit(buf);
  const by = (n: number) => msgs.filter((m) => m.num === n).map((m) => m.fields);

  const records = by(MSG.record).filter((r) => typeof num(r[92]) === 'number' && typeof num(r[253]) === 'number');
  const session = by(MSG.session)[0];
  const summaries = by(MSG.diveSummary);
  const summary = summaries.find((s) => num(s[0]) === MSG.session) ?? summaries[summaries.length - 1];
  if (!records.length && !summary) throw new FitError('This FIT file has no dive in it');

  const startUnix =
    fitTime(session?.[2]) ?? fitTime(records[0]?.[253]) ?? fitTime(by(MSG.fileId)[0]?.[4]);
  if (startUnix === undefined) throw new FitError('No start time in FIT file');

  const activity = by(MSG.activity)[0];
  const utcTs = num(activity?.[253]);
  const localTs = num(activity?.[5]);
  const offset = utcTs !== undefined && localTs !== undefined ? localTs - utcTs : undefined;

  const tankUpdates = by(MSG.tankUpdate)
    .map((u) => ({ t: (fitTime(u[253]) ?? 0) - startUnix, bar: (num(u[1]) ?? NaN) / 100 }))
    .filter((u) => Number.isFinite(u.bar))
    .sort((a, b) => a.t - b.t);

  let ti = 0;
  const samples: Sample[] = records.map((r) => {
    const t = (fitTime(r[253]) as number) - startUnix;
    const s: Sample = { t, depth: (num(r[92]) as number) / 1000 };
    const temp = num(r[13]);
    if (temp !== undefined) s.temp = temp;
    const hr = num(r[3]);
    if (hr !== undefined) s.heartRate = hr;
    const ndl = num(r[96]);
    if (ndl !== undefined) s.ndl = ndl;
    while (ti + 1 < tankUpdates.length && tankUpdates[ti + 1].t <= t) ti++;
    if (tankUpdates.length && tankUpdates[ti].t <= t + 30) s.pressure = tankUpdates[ti].bar;
    return s;
  });

  const maxFromSamples = samples.reduce((m, s) => Math.max(m, s.depth), 0);
  const temps = samples.map((s) => s.temp).filter((v): v is number => v !== undefined);
  const elapsed = num(session?.[7]);
  const durationSec = Math.round(
    num(summary?.[11]) !== undefined ? (num(summary?.[11]) as number) / 1000
      : elapsed !== undefined ? elapsed / 1000
        : samples.length ? samples[samples.length - 1].t : 0,
  );

  const gases: Gas[] = by(MSG.diveGas)
    .filter((g) => num(g[2]) !== 0)
    .map((g) => ({ o2: num(g[1]) ?? 21, he: num(g[0]) ?? 0 }));

  const tanks: Tank[] = by(MSG.tankSummary).map((t) => ({
    startBar: num(t[1]) !== undefined ? (num(t[1]) as number) / 100 : undefined,
    endBar: num(t[2]) !== undefined ? (num(t[2]) as number) / 100 : undefined,
  }));

  const lap = by(MSG.lap)[0];
  const lat = semi(session?.[3]) ?? semi(lap?.[3]) ?? semi(records.find((r) => num(r[0]) !== undefined)?.[0]);
  const lon = semi(session?.[4]) ?? semi(lap?.[4]) ?? semi(records.find((r) => num(r[1]) !== undefined)?.[1]);

  const fileId = by(MSG.fileId)[0];
  const device = (typeof fileId?.[8] === 'string' ? fileId[8] : undefined)
    ?? (MANUFACTURERS[num(fileId?.[1]) ?? -1] ? `${MANUFACTURERS[num(fileId?.[1]) as number]} dive computer` : undefined);

  const avg = num(summary?.[2]);
  const max = num(summary?.[3]);
  const si = num(summary?.[4]);
  const diveNo = num(summary?.[10]);

  return {
    number: diveNo,
    start: isoWithOffset(startUnix, offset),
    durationSec,
    maxDepth: round1(max !== undefined ? max / 1000 : maxFromSamples),
    avgDepth: avg !== undefined ? round1(avg / 1000) : avgDepthOf(samples),
    minTemp: temps.length ? Math.min(...temps) : num(session?.[150]),
    maxTemp: temps.length ? Math.max(...temps) : num(session?.[58]),
    lat: lat !== undefined ? round5(lat) : undefined,
    lon: lon !== undefined ? round5(lon) : undefined,
    gases: gases.length ? gases : undefined,
    tanks: tanks.length ? tanks : undefined,
    surfaceIntervalSec: si,
    source: { kind: 'fit', device, file: fileName },
    samples,
  };
}

export function avgDepthOf(samples: Sample[]): number | undefined {
  if (samples.length < 2) return undefined;
  let area = 0;
  for (let i = 1; i < samples.length; i++) {
    const dt = samples[i].t - samples[i - 1].t;
    area += ((samples[i].depth + samples[i - 1].depth) / 2) * dt;
  }
  const span = samples[samples.length - 1].t - samples[0].t;
  return span > 0 ? round1(area / span) : undefined;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round5 = (n: number) => Math.round(n * 1e5) / 1e5;
