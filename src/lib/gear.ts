/** Gear locker: items, kits, packing lists and the service maths that runs off the log. */
import type { Dive } from './types';

export type GearCategory = 'instruments' | 'breathing' | 'exposure' | 'fins' | 'safety' | 'camera' | 'other';

export const CATEGORIES: { key: GearCategory; label: string }[] = [
  { key: 'instruments', label: 'Computers and instruments' },
  { key: 'breathing', label: 'Breathing' },
  { key: 'exposure', label: 'Exposure' },
  { key: 'fins', label: 'Fins and mask' },
  { key: 'safety', label: 'Safety' },
  { key: 'camera', label: 'Camera and lights' },
  { key: 'other', label: 'Other' },
];

export interface Service {
  everyDives?: number;
  everyMonths?: number;
  /** Date of the last service, YYYY-MM-DD. */
  last?: string;
}

export interface GearItem {
  id: string;
  name: string;
  category: GearCategory;
  brand?: string;
  model?: string;
  serial?: string;
  /** YYYY or YYYY-MM */
  bought?: string;
  photo?: string;
  notes?: string;
  weightKg?: number;
  /** Dives done with this item before it was in Logged. */
  priorDives?: number;
  service?: Service;
}

export interface Kit {
  id: string;
  name: string;
  itemIds: string[];
}

export interface PackList {
  id: string;
  name: string;
  itemIds: string[];
  packedIds: string[];
  /** Things to bring that aren't gear in the locker, e.g. "defog". */
  extras: { text: string; packed: boolean }[];
  limitKg?: number;
}

type DiveRef = Pick<Dive, 'kitId' | 'start'>;

/** Dives this item has done: dives before Logged plus every logged dive whose kit holds it. */
export function diveCount(item: GearItem, kits: Kit[], dives: DiveRef[]): number {
  return (item.priorDives ?? 0) + loggedWith(item, kits, dives).length;
}

function loggedWith(item: GearItem, kits: Kit[], dives: DiveRef[]) {
  const kitIds = new Set(kits.filter((k) => k.itemIds.includes(item.id)).map((k) => k.id));
  return dives.filter((d) => d.kitId && kitIds.has(d.kitId));
}

/** Dives since the last service (logged dives on or after that date), or all dives if never serviced. */
export function divesSinceService(item: GearItem, kits: Kit[], dives: DiveRef[]): number {
  const last = item.service?.last;
  if (!last) return diveCount(item, kits, dives);
  return loggedWith(item, kits, dives).filter((d) => d.start.slice(0, 10) >= last).length;
}

export type ServiceState = { label: string; level: 'ok' | 'soon' | 'due' } | null;

const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthYear = (iso: string) => `${MONTH[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

function addMonths(iso: string, n: number): string {
  const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)) - 1 + n;
  const d = Math.min(Number(iso.slice(8, 10)) || 1, 28);
  return `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Service status from whichever limit, dives or months, comes first. Null when no interval is set. */
export function serviceState(item: GearItem, since: number, today: string): ServiceState {
  const s = item.service;
  if (!s || (!s.everyDives && !s.everyMonths)) return null;
  const out: { label: string; level: 'ok' | 'soon' | 'due'; rank: number }[] = [];
  if (s.everyDives) {
    const left = s.everyDives - since;
    if (left <= 0) out.push({ label: left === 0 ? 'Service due now' : `Overdue by ${-left} ${-left === 1 ? 'dive' : 'dives'}`, level: 'due', rank: 0 });
    else out.push({ label: `Due in ${left} ${left === 1 ? 'dive' : 'dives'}`, level: left <= 10 ? 'soon' : 'ok', rank: left <= 10 ? 1 : 2 });
  }
  if (s.everyMonths && s.last) {
    const due = addMonths(s.last, s.everyMonths);
    const soon = addMonths(today, 2);
    if (due <= today) out.push({ label: `Overdue since ${monthYear(due)}`, level: 'due', rank: 0 });
    else out.push({ label: `Due ${monthYear(due)}`, level: due <= soon ? 'soon' : 'ok', rank: due <= soon ? 1 : 2 });
  }
  if (!out.length) return { label: 'Add the last service date', level: 'soon' };
  out.sort((a, b) => a.rank - b.rank);
  return { label: out[0].label, level: out[0].level };
}

export const weightOf = (ids: string[], items: GearItem[]) =>
  Math.round(items.filter((i) => ids.includes(i.id)).reduce((t, i) => t + (i.weightKg ?? 0), 0) * 10) / 10;

export function packProgress(p: PackList, items: GearItem[]) {
  const live = p.itemIds.filter((id) => items.some((i) => i.id === id));
  const packed = live.filter((id) => p.packedIds.includes(id));
  const total = live.length + p.extras.length;
  const done = packed.length + p.extras.filter((e) => e.packed).length;
  const left = [
    ...items.filter((i) => live.includes(i.id) && !p.packedIds.includes(i.id)).map((i) => i.name),
    ...p.extras.filter((e) => !e.packed).map((e) => e.text),
  ];
  return { total, done, weightKg: weightOf(packed, items), left };
}

/** Case-insensitive search over name, brand, model, serial and notes. */
export function matches(item: GearItem, q: string) {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  return [item.name, item.brand, item.model, item.serial, item.notes].some((v) => v?.toLowerCase().includes(t));
}

export const subtitle = (i: GearItem) => [i.brand, i.model].filter(Boolean).join(' ') || i.notes?.split('\n')[0] || '';
