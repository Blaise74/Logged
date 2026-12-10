import type { Dive, LogDetails } from './types';

/**
 * The logbook as a spreadsheet: export every dive to CSV, fix or fill in details in Excel,
 * Numbers or Google Sheets, then import it back. Rows match dives by the "Logged ID" column.
 * Depth recordings, photos, voice notes and signatures are never in the CSV, so they are kept.
 */

type Col = {
  head: string;
  get: (d: Dive) => string;
  /** Writes the cell into the dive. Missing set = read-only. Returns false when the value is not valid. */
  set?: (d: Dive, v: string) => boolean;
  /** Part of what buddies sign with a QR code: left alone on dives that carry such a signature. */
  signed?: boolean;
};

const num = (n: number | undefined, dp = 1) => (n === undefined || n === null || Number.isNaN(n) ? '' : String(Math.round(n * 10 ** dp) / 10 ** dp));
const list = (a?: string[]) => (a ?? []).join('; ');
const toList = (v: string) => v.split(/[;|]/).map((x) => x.trim()).filter(Boolean);
/** Accepts "18.5" and "18,5" (Excel in a comma-decimal locale). Empty is undefined; junk is NaN. */
export const parseNum = (v: string): number | undefined => {
  const t = v.trim().replace(/\s/g, '');
  if (!t) return undefined;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

const logStr = (key: keyof LogDetails, head: string): Col => ({
  head,
  get: (d) => String(d.log?.[key] ?? ''),
  set: (d, v) => { setLog(d, key, v.trim() || undefined); return true; },
});
const logNum = (key: keyof LogDetails, head: string): Col => ({
  head,
  get: (d) => num(d.log?.[key] as number | undefined),
  set: (d, v) => { const n = parseNum(v); if (Number.isNaN(n)) return false; setLog(d, key, n); return true; },
});
const logPick = <T extends string>(key: keyof LogDetails, head: string, options: T[]): Col => ({
  head,
  get: (d) => String(d.log?.[key] ?? ''),
  set: (d, v) => {
    const t = v.trim();
    if (!t) { setLog(d, key, undefined); return true; }
    const hit = options.find((o) => o.toLowerCase() === t.toLowerCase());
    if (!hit) return false;
    setLog(d, key, hit);
    return true;
  },
});
function setLog(d: Dive, key: keyof LogDetails, v: unknown) {
  const log = { ...(d.log ?? {}) } as Record<string, unknown>;
  if (v === undefined || v === '') delete log[key]; else log[key] = v;
  d.log = Object.keys(log).length ? (log as LogDetails) : undefined;
}
const optStr = (key: 'site' | 'buddy' | 'notes', head: string, signed = false): Col => ({
  head, signed,
  get: (d) => d[key] ?? '',
  set: (d, v) => { const t = key === 'notes' ? v.replace(/\r\n/g, '\n').trim() : v.trim(); if (t) d[key] = t; else delete d[key]; return true; },
});
const optNum = (key: 'avgDepth' | 'minTemp' | 'maxTemp' | 'lat' | 'lon' | 'rating', head: string, dp = 1): Col => ({
  head,
  get: (d) => num(d[key], dp),
  set: (d, v) => { const n = parseNum(v); if (Number.isNaN(n)) return false; if (n === undefined) delete d[key]; else d[key] = n; return true; },
});
const tank = (key: 'sizeL' | 'startBar' | 'endBar', head: string): Col => ({
  head,
  get: (d) => num(d.tanks?.[0]?.[key]),
  set: (d, v) => {
    const n = parseNum(v);
    if (Number.isNaN(n)) return false;
    const tanks = [...(d.tanks ?? [])];
    const t0 = { ...(tanks[0] ?? {}) };
    if (n === undefined) delete t0[key]; else t0[key] = n;
    tanks[0] = t0;
    d.tanks = tanks.filter((t, i) => i > 0 || Object.keys(t).length);
    if (!d.tanks.length) delete d.tanks;
    return true;
  },
});

/** "2026-08-12 06:00" in the dive's own local time, keeping its UTC offset. */
export function localStamp(iso: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
  return m ? `${m[1]} ${m[2]}` : iso;
}
/** Reads "2026-08-12 06:00" (or with a T, or "2026/08/12 6:00") back, keeping the original offset. */
export function fromStamp(v: string, original: string): string | null {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(v.trim());
  if (!m) return null;
  const p = (s: string | undefined, n = 2) => (s ?? '0').padStart(n, '0');
  const offset = /([+-]\d{2}:\d{2}|Z)$/.exec(original)?.[1] ?? 'Z';
  const iso = `${m[1]}-${p(m[2])}-${p(m[3])}T${p(m[4])}:${p(m[5])}:${p(m[6])}${offset}`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

/** Spreadsheets may rewrite dates as 12/08/2026 06:00. Accept that when it is the same moment, so an untouched date isn't flagged. */
function sameDayOtherOrder(v: string, original: string): boolean {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T](\d{1,2}):(\d{2}))?/.exec(v.trim());
  if (!m) return false;
  const p = (x: string | undefined) => (x ?? '0').padStart(2, '0');
  const time = `${p(m[4])}:${p(m[5])}`;
  return [`${m[3]}-${p(m[2])}-${p(m[1])} ${time}`, `${m[3]}-${p(m[1])}-${p(m[2])} ${time}`].includes(localStamp(original));
}

export const COLUMNS: Col[] = [
  { head: 'Logged ID', get: (d) => d.id },
  { head: 'Dive number', get: (d) => (d.number ? String(d.number) : ''), set: (d, v) => { const n = parseNum(v); if (Number.isNaN(n) || (n !== undefined && (n < 1 || !Number.isInteger(n)))) return false; if (n === undefined) delete d.number; else d.number = n; return true; } },
  { head: 'Date and time', signed: true, get: (d) => localStamp(d.start), set: (d, v) => { const iso = fromStamp(v, d.start); if (!iso) return sameDayOtherOrder(v, d.start); if (localStamp(iso) !== localStamp(d.start)) d.start = iso; return true; } },
  { head: 'Duration (min)', signed: true, get: (d) => num(d.durationSec / 60), set: (d, v) => { const n = parseNum(v); if (!n || Number.isNaN(n) || n <= 0) return false; if (Math.abs(n * 60 - d.durationSec) >= 6) d.durationSec = Math.round(n * 60); return true; } },
  { head: 'Max depth (m)', signed: true, get: (d) => num(d.maxDepth), set: (d, v) => { const n = parseNum(v); if (!n || Number.isNaN(n) || n <= 0) return false; if (num(n) !== num(d.maxDepth)) d.maxDepth = n; return true; } },
  optNum('avgDepth', 'Average depth (m)'),
  optNum('minTemp', 'Water temp min (°C)'),
  optNum('maxTemp', 'Water temp max (°C)'),
  optStr('site', 'Site', true),
  logStr('area', 'Area'),
  logStr('country', 'Country'),
  optNum('lat', 'Latitude', 6),
  optNum('lon', 'Longitude', 6),
  optStr('buddy', 'Buddy'),
  logStr('divemaster', 'Divemaster'),
  logStr('instructor', 'Instructor'),
  logStr('operator', 'Dive centre'),
  logStr('boat', 'Boat'),
  logStr('trip', 'Trip'),
  logPick('entry', 'Entry (Shore/Boat)', ['Shore', 'Boat']),
  logPick('water', 'Water (Salt/Fresh)', ['Salt', 'Fresh']),
  logStr('visibilityM', 'Visibility (m)'),
  logNum('airTemp', 'Air temp (°C)'),
  logStr('weather', 'Weather'),
  logStr('current', 'Current'),
  logStr('surface', 'Surface'),
  logStr('suit', 'Suit'),
  logNum('weightKg', 'Weight (kg)'),
  tank('sizeL', 'Tank size (L)'),
  tank('startBar', 'Start pressure (bar)'),
  tank('endBar', 'End pressure (bar)'),
  {
    head: 'Oxygen (%)',
    get: (d) => num(d.tanks?.[0]?.gas?.o2 ?? d.gases?.[0]?.o2, 0),
    set: (d, v) => {
      const n = parseNum(v);
      if (Number.isNaN(n) || (n !== undefined && (n < 5 || n > 100))) return false;
      if (n === undefined) return true; // leave the gas alone rather than guess
      const tanks = [...(d.tanks ?? [{}])];
      tanks[0] = { ...tanks[0], gas: { o2: n, he: tanks[0]?.gas?.he ?? 0 } };
      d.tanks = tanks;
      return true;
    },
  },
  { head: 'Activities', get: (d) => list(d.log?.activities), set: (d, v) => { setLog(d, 'activities', toList(v).length ? toList(v) : undefined); return true; } },
  { head: 'Species seen', get: (d) => list(d.species), set: (d, v) => { const l = toList(v); if (l.length) d.species = l; else delete d.species; return true; } },
  { head: 'Tags', get: (d) => list(d.tags), set: (d, v) => { const l = toList(v); if (l.length) d.tags = l; else delete d.tags; return true; } },
  optNum('rating', 'Rating (1-5)', 0),
  optStr('notes', 'Notes'),
];

const cell = (v: string) => (/[",\r\n;]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** The whole logbook as CSV, oldest dive first. Starts with a BOM so Excel reads accents and ° correctly. */
export function logbookCsv(dives: Dive[]): string {
  const rows = [...dives].sort((a, b) => a.start.localeCompare(b.start)).map((d) => COLUMNS.map((c) => cell(c.get(d))).join(','));
  return '﻿' + [COLUMNS.map((c) => cell(c.head)).join(','), ...rows].join('\r\n') + '\r\n';
}

/** Splits CSV text into rows. Handles quotes, doubled quotes, line breaks in quotes, a BOM, and ; as the separator. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, '');
  const firstLine = t.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch;
    } else if (ch === '"' && f === '') q = true;
    else if (ch === sep) { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      row.push(f); f = '';
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
    } else f += ch;
  }
  row.push(f);
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}

export interface CsvChange { id: string; label: string; fields: string[] }
export interface CsvPlan {
  /** Dives with their new values, ready to save. */
  updated: Dive[];
  added: Dive[];
  changes: CsvChange[];
  /** Cells that couldn't be read, e.g. "Row 12, Max depth (m): “deep”". */
  problems: string[];
  /** Signed fields left alone because a buddy's QR signature covers them. */
  keptSigned: number;
  unchanged: number;
}

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Works out what an edited CSV would change, without saving anything.
 * A row with a Logged ID updates that dive. A row with no ID but a date, duration and depth adds a new dive.
 * A column that isn't in the file is left alone; an emptied cell clears that detail.
 */
export function planCsvImport(text: string, existing: Dive[], makeId: () => string): CsvPlan {
  const rows = parseCsv(text);
  const plan: CsvPlan = { updated: [], added: [], changes: [], problems: [], keptSigned: 0, unchanged: 0 };
  if (!rows.length) { plan.problems.push('The file is empty.'); return plan; }
  const byHead = new Map(COLUMNS.map((c) => [norm(c.head), c]));
  const cols = rows[0].map((h) => byHead.get(norm(h)));
  const idAt = cols.findIndex((c) => c?.head === 'Logged ID');
  if (!cols.some((c) => c?.set)) { plan.problems.push('No Logged columns found. Export a CSV from Logged first and edit that.'); return plan; }
  const byId = new Map(existing.map((d) => [d.id, d]));
  const seen = new Set<string>();
  rows.slice(1).forEach((r, k) => {
    const rowNo = k + 2;
    const id = idAt >= 0 ? (r[idAt] ?? '').trim() : '';
    const old = id ? byId.get(id) : undefined;
    if (id && !old) { plan.problems.push(`Row ${rowNo}: no dive with Logged ID ${id}, skipped.`); return; }
    if (id && seen.has(id)) { plan.problems.push(`Row ${rowNo}: Logged ID ${id} appears twice, skipped.`); return; }
    if (id) seen.add(id);
    const base: Dive = old ? structuredClone(old) : { id: makeId(), start: '', durationSec: 0, maxDepth: 0, source: { kind: 'manual' }, samples: [] };
    const d = structuredClone(base);
    const locked = !!old?.signatures?.length;
    const fields: string[] = [];
    let skippedSigned = false;
    cols.forEach((c, i) => {
      if (!c?.set || i >= r.length) return;
      const v = r[i] ?? '';
      if (c.get(d) === v.trim() || (c.head === 'Notes' && c.get(d) === v.replace(/\r\n/g, '\n').trim())) return;
      if (old && locked && c.signed) { skippedSigned = true; return; }
      if (!old && c.head === 'Date and time') {
        const iso = fromStamp(v, 'Z');
        if (!iso) { plan.problems.push(`Row ${rowNo}, ${c.head}: “${v}” isn’t a date like 2026-08-12 09:30.`); return; }
        d.start = iso;
        fields.push(c.head);
        return;
      }
      const before = c.get(d);
      if (!c.set(d, v)) { plan.problems.push(`Row ${rowNo}, ${c.head}: “${v}” couldn’t be read, kept as it was.`); return; }
      if (c.get(d) !== before) fields.push(c.head);
    });
    if (skippedSigned) plan.keptSigned++;
    const label = `${d.number ? `#${d.number} ` : ''}${d.site ?? localStamp(d.start)}`;
    if (old) {
      if (fields.length) { plan.updated.push(d); plan.changes.push({ id: d.id, label, fields }); } else plan.unchanged++;
    } else {
      if (!d.start || !(d.durationSec > 0) || !(d.maxDepth > 0)) {
        if (r.some((x) => x.trim())) plan.problems.push(`Row ${rowNo}: a new dive needs a date and time, duration and max depth, skipped.`);
        return;
      }
      plan.added.push(d);
      plan.changes.push({ id: d.id, label, fields: ['New dive'] });
    }
  });
  return plan;
}
