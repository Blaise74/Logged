/**
 * Diving Log (divinglog.de) keeps its logbook in an SQLite file. This turns its
 * Logbook rows, with the lookup tables they point to, into Logged dives.
 * Reading the file itself is done by the caller (expo-sqlite in the app,
 * sqlite3 in tests), so this stays plain and testable.
 */
import type { LogDetails, ParsedDive, Sample } from '../types';

export type Row = Record<string, string | number | null | undefined>;
export interface DivingLogTables {
  logbook: Row[];
  divetype?: Row[];
  equipment?: Row[];
  shop?: Row[];
  trip?: Row[];
}

const str = (v: unknown) => { const t = v === null || v === undefined ? '' : String(v).trim(); return t || undefined; };
const num = (v: unknown) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '')); return Number.isFinite(n) ? n : undefined; };
const ids = (v: unknown) => (str(v) ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const byId = (rows: Row[] | undefined, name: (r: Row) => string | undefined) =>
  new Map((rows ?? []).map((r) => [String(r.ID), name(r)] as const));

/** "00202000000000219..." – 12-character records whose first five digits are depth in centimetres. */
export function parseProfile(profile: unknown, intervalSec: number): Sample[] {
  const p = str(profile);
  if (!p || !/^\d+$/.test(p) || intervalSec <= 0) return [];
  const out: Sample[] = [{ t: 0, depth: 0 }];
  for (let i = 0; i + 12 <= p.length; i += 12) {
    out.push({ t: (out.length) * intervalSec, depth: parseInt(p.slice(i, i + 5), 10) / 100 });
  }
  out.push({ t: out.length * intervalSec, depth: 0 });
  return out;
}

const VIS: Record<string, LogDetails['visibility']> = { '1': 'Good', '2': 'Average', '3': 'Poor' };

/** Pulls "Instructor: Gary" out of free-text comments. */
function instructorFrom(comments?: string) {
  const m = comments?.match(/^\s*Instructor:\s*(.+)$/im);
  return m ? m[1].trim() : undefined;
}

export function parseDivingLog(t: DivingLogTables, fileName: string): ParsedDive[] {
  const types = byId(t.divetype, (r) => str(r.Typename));
  const gear = byId(t.equipment, (r) => [str(r.Manufacturer), str(r.Object)].filter(Boolean).join(' ') || undefined);
  const shops = byId(t.shop, (r) => str(r.ShopName));
  const trips = byId(t.trip, (r) => str(r.TripName));

  return t.logbook.flatMap((r): ParsedDive[] => {
    const date = str(r.Divedate);
    if (!date) return [];
    const time = (str(r.Entrytime) ?? '00:00').padStart(5, '0');
    const minutes = num(r.Divetime) ?? 0;
    const maxDepth = num(r.Depth) ?? 0;
    const samples = parseProfile(r.Profile, num(r.ProfileInt) ?? 0);
    const comments = str(r.Comments);
    const log: LogDetails = {
      country: str(r.Country),
      area: str(r.City),
      repetitive: num(r.Rep) === 1,
      deco: num(r.Deco) === 1,
      altitude: str(r.Altitude),
      tankMaterial: num(r.Tanktype) === 2 ? 'Steel' : num(r.Tanktype) === 1 ? 'Aluminium' : undefined,
      weather: str(r.Weather),
      current: str(r.UWCurrent),
      surface: str(r.Surface),
      visibility: VIS[String(r.Visibility ?? '')],
      visibilityM: str(r.VisHor),
      airTemp: num(r.Airtemp),
      water: num(r.Water) === 1 ? 'Salt' : num(r.Water) === 2 ? 'Fresh' : undefined,
      entry: num(r.Entry) === 1 ? 'Shore' : num(r.Entry) === 2 ? 'Boat' : undefined,
      weightKg: num(r.Weight),
      suit: str(r.Divesuit),
      activities: ids(r.Divetype).map((i) => types.get(i)).filter((x): x is string => !!x),
      equipment: ids(r.UsedEquip).map((i) => gear.get(i)).filter((x): x is string => !!x),
      operator: shops.get(String(r.ShopID ?? '')),
      trip: trips.get(String(r.TripID ?? '')),
      divemaster: str(r.Divemaster),
      boat: str(r.Boat),
      instructor: instructorFrom(comments),
    };
    // Drop empty values so the page only shows what was logged.
    for (const k of Object.keys(log) as (keyof LogDetails)[]) {
      const v = log[k];
      if (v === undefined || v === false || (Array.isArray(v) && !v.length)) delete log[k];
    }
    const o2 = num(r.O2);
    const gas = o2 ? { o2, he: num(r.He) ?? 0 } : undefined;
    const temp = num(r.Watertemp);
    return [{
      number: num(r.Number),
      start: `${date}T${time}:00`,
      durationSec: Math.round(minutes * 60),
      maxDepth,
      avgDepth: num(r.DepthAvg),
      minTemp: temp,
      maxTemp: temp,
      site: str(r.Place),
      buddy: str(r.Buddy),
      notes: comments,
      gases: gas ? [gas] : undefined,
      tanks: [{ sizeL: num(r.Tanksize), startBar: num(r.PresS), endBar: num(r.PresE), gas }],
      rating: num(r.Rating) || undefined,
      source: { kind: 'divinglog', device: str(r.Computer), file: fileName },
      samples,
      log,
    }];
  });
}

/** Fills in logbook details from another copy of the same dive, keeping what's already there. */
export function mergeLog<T extends ParsedDive>(base: T, extra: ParsedDive): T {
  return {
    ...base,
    site: base.site ?? extra.site,
    buddy: base.buddy ?? extra.buddy,
    // An earlier import may have packed "Place:", "Divemaster:" lines into the notes; those now have their own fields.
    notes: base.notes && extra.notes && base.notes.startsWith(extra.notes) ? extra.notes : (base.notes ?? extra.notes),
    avgDepth: base.avgDepth ?? extra.avgDepth,
    minTemp: base.minTemp ?? extra.minTemp,
    tanks: base.tanks?.length ? base.tanks : extra.tanks,
    gases: base.gases?.length ? base.gases : extra.gases,
    rating: base.rating ?? extra.rating,
    samples: base.samples.length > 1 ? base.samples : extra.samples,
    source: { ...base.source, device: base.source.device ?? extra.source.device },
    log: { ...extra.log, ...base.log },
  };
}
