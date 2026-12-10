import type { GearItem, Kit } from './gear';
import type { Dive, Sample } from './types';

/** Marks dives added by "Try sample dives", so they can be cleared in one tap. */
export const SAMPLE_TAG = 'sample';
export const SAMPLE_KIT = 'sample-kit';

interface Plan { site: string; area: string; country: string; lat: number; lon: number; daysAgo: number; hour: number; max: number; min: number; temp: number; buddy: string; species: string[]; notes: string; heart?: boolean; nitrox?: number; signedBy?: 'Sam' | 'Ava' }

// Made-up sites and people, so reviewers and new divers can explore every screen.
const PLANS: Plan[] = [
  { site: 'Coral Garden', area: 'Coral Bay', country: 'Sample Coast', lat: -26.91, lon: 33.01, daysAgo: 120, hour: 8, max: 12.4, min: 55, temp: 25, buddy: 'Sam Rivera', species: ['Clownfish', 'Moorish idol'], notes: 'Check-out dive. Easy, calm and clear.', signedBy: 'Sam' },
  { site: 'The Arch', area: 'Coral Bay', country: 'Sample Coast', lat: -26.94, lon: 33.03, daysAgo: 118, hour: 10, max: 18.2, min: 47, temp: 24, buddy: 'Sam Rivera', species: ['Honeycomb moray', 'Lionfish'], notes: 'Swam through the arch twice. Moray in the left wall.', heart: true },
  { site: 'Turtle Ledge', area: 'Coral Bay', country: 'Sample Coast', lat: -26.97, lon: 33.05, daysAgo: 90, hour: 7, max: 15.6, min: 52, temp: 24, buddy: 'Ava Chen', species: ['Green turtle', 'Bluespotted ribbontail ray'], notes: 'Two turtles resting under the ledge.', signedBy: 'Ava' },
  { site: 'Shark Point', area: 'Long Reef', country: 'Sample Coast', lat: -27.12, lon: 32.94, daysAgo: 75, hour: 6, max: 28.9, min: 40, temp: 22, buddy: 'Ava Chen', species: ['Raggedtooth shark', 'Potato bass'], notes: 'Four sharks on the sand at 27 m.', heart: true, nitrox: 32 },
  { site: 'The Wreck', area: 'Long Reef', country: 'Sample Coast', lat: -27.15, lon: 32.97, daysAgo: 60, hour: 9, max: 31.5, min: 36, temp: 21, buddy: 'Sam Rivera', species: ['Giant trevally', 'Batfish'], notes: 'Old cargo ship. Batfish school over the bow.', heart: true, nitrox: 28, signedBy: 'Sam' },
  { site: 'Pinnacle Rock', area: 'Long Reef', country: 'Sample Coast', lat: -27.18, lon: 32.99, daysAgo: 45, hour: 8, max: 24.0, min: 44, temp: 23, buddy: 'Ava Chen', species: ['Bigeye trevally', 'Anthias'], notes: 'Strong current on top, sheltered in the lee.' },
  { site: 'Manta Station', area: 'Blue Point', country: 'Sample Coast', lat: -23.85, lon: 35.56, daysAgo: 30, hour: 9, max: 21.3, min: 50, temp: 25, buddy: 'Ava Chen', species: ['Reef manta ray', 'Cleaner wrasse'], notes: 'Manta circled the cleaning station for ten minutes.', heart: true, signedBy: 'Ava' },
  { site: 'Night Reef', area: 'Blue Point', country: 'Sample Coast', lat: -23.87, lon: 35.55, daysAgo: 29, hour: 19, max: 11.8, min: 48, temp: 24, buddy: 'Sam Rivera', species: ['Spanish dancer', 'Octopus'], notes: 'Night dive. Spanish dancer in the torch light.' },
  { site: 'Sandy Bay', area: 'Blue Point', country: 'Sample Coast', lat: -23.89, lon: 35.53, daysAgo: 12, hour: 11, max: 9.6, min: 62, temp: 26, buddy: 'Sam Rivera', species: ['Seahorse', 'Pipefish'], notes: 'Muck dive. Yellow seahorse on the seagrass.', heart: true },
  { site: 'Drop-off', area: 'Blue Point', country: 'Sample Coast', lat: -23.91, lon: 35.57, daysAgo: 4, hour: 8, max: 26.7, min: 42, temp: 23, buddy: 'Ava Chen', species: ['Whitetip reef shark', 'Napoleon wrasse'], notes: 'Wall dive along the drop-off.', nitrox: 32, signedBy: 'Ava' },
];

const ACTIVITIES = [['Reef'], ['Reef', 'Photo'], ['Reef'], ['Deep'], ['Wreck', 'Deep'], ['Drift'], ['Reef', 'Photo'], ['Night'], ['Muck', 'Photo'], ['Wall']];

const SIGNERS = {
  Sam: { name: 'Sam Rivera', role: 'Divemaster' as const, cert: 'DM #000123 (sample)', path: 'M20 80 C40 20 60 20 70 70 S100 100 120 50 S160 20 170 70 L200 60 C220 50 240 90 270 40' },
  Ava: { name: 'Ava Chen', role: 'Buddy' as const, cert: undefined, path: 'M30 70 C50 30 70 100 90 60 S130 30 150 80 C170 110 190 40 220 60 S260 80 280 50' },
};

/** A believable profile: descent, a multilevel bottom, a slow ascent and a safety stop at 5 m. */
function profile(p: Plan, seed: number): Sample[] {
  const end = p.min * 60, out: Sample[] = [];
  let r = seed;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let t = 0; t <= end; t += 20) {
    const f = t / end;
    let depth: number;
    if (f < 0.08) depth = (f / 0.08) * p.max;
    else if (f < 0.55) depth = p.max * (1 - 0.25 * ((f - 0.08) / 0.47)) + (rnd() - 0.5) * 1.2;
    else if (f < 0.82) depth = p.max * 0.75 * (1 - (f - 0.55) / 0.27) + 5 * ((f - 0.55) / 0.27);
    else if (f < 0.95) depth = 5 + (rnd() - 0.5) * 0.3;
    else depth = 5 * (1 - (f - 0.95) / 0.05);
    depth = Math.max(0, Math.round(depth * 10) / 10);
    const s: Sample = { t, depth, temp: Math.round((p.temp - depth * 0.08) * 10) / 10 };
    if (p.heart) s.heartRate = Math.round(72 + (f < 0.1 ? 30 * (f / 0.1) : 30 - 18 * f) + (rnd() - 0.5) * 6);
    out.push(s);
  }
  return out;
}

/** Ten made-up dives at made-up sites, dated relative to now. */
export function sampleDives(now = new Date()): Dive[] {
  return PLANS.map((p, i) => {
    const start = new Date(now.getTime() - p.daysAgo * 86_400_000);
    start.setUTCHours(p.hour - 2, 0, 0, 0);
    const samples = profile(p, i + 7);
    const avg = samples.reduce((n, s) => n + s.depth, 0) / samples.length;
    const o2 = p.nitrox ?? 21;
    return {
      id: `sample-${i + 1}`,
      number: i + 1,
      start: start.toISOString(),
      durationSec: p.min * 60,
      maxDepth: Math.max(...samples.map((s) => s.depth)),
      avgDepth: Math.round(avg * 10) / 10,
      minTemp: Math.min(...samples.map((s) => s.temp ?? p.temp)),
      maxTemp: p.temp,
      site: p.site,
      lat: p.lat,
      lon: p.lon,
      buddy: p.buddy,
      notes: p.notes,
      species: p.species,
      gases: [{ o2, he: 0 }],
      tanks: [{ sizeL: 12, startBar: 200, endBar: 60 + i * 5, gas: { o2, he: 0 } }],
      source: { kind: 'manual', device: 'Dive computer' },
      samples,
      kitId: SAMPLE_KIT,
      handSignatures: p.signedBy ? [{ id: `sample-sig-${i + 1}`, ...SIGNERS[p.signedBy], at: new Date(start.getTime() + p.min * 60_000 + 1_800_000).toISOString() }] : undefined,
      log: { area: p.area, country: p.country, water: 'Salt', entry: i % 3 === 0 ? 'Shore' : 'Boat', visibilityM: String(12 + (i % 5) * 3), weightKg: 4, operator: 'Sample Dive Centre', activities: ACTIVITIES[i % ACTIVITIES.length] },
    } satisfies Dive;
  });
}

export const isSample = (d: Dive) => d.id.startsWith('sample-') || !!d.tags?.includes(SAMPLE_TAG);

/** Made-up certification cards, in the shape the Certs screen keeps. */
export const SAMPLE_CERTS = [
  { id: 'sample-cert-1', agency: 'Sample Agency', level: 'Open Water Diver', number: 'SAMPLE-0001', date: '2024-03' },
  { id: 'sample-cert-2', agency: 'Sample Agency', level: 'Advanced Open Water', number: 'SAMPLE-0002', date: '2025-01' },
  { id: 'sample-cert-3', agency: 'Sample Agency', level: 'Enriched Air Nitrox', number: 'SAMPLE-0003', date: '2025-06' },
];

/** A small gear locker with service dates, one item due soon, all in one kit. */
export function sampleGear(now = new Date()): { items: GearItem[]; kit: Kit } {
  const ym = (monthsAgo: number) => { const d = new Date(now); d.setMonth(d.getMonth() - monthsAgo); return d.toISOString().slice(0, 10); };
  const items: GearItem[] = [
    { id: 'sample-gear-1', name: 'Dive computer', category: 'instruments', brand: 'Sample', model: 'DC-1', bought: '2024', service: { everyMonths: 24, last: ym(10) } },
    { id: 'sample-gear-2', name: 'Regulator set', category: 'breathing', brand: 'Sample', model: 'R-200', bought: '2024', service: { everyMonths: 12, everyDives: 100, last: ym(11) } },
    { id: 'sample-gear-3', name: 'BCD', category: 'breathing', brand: 'Sample', model: 'Wing 18', bought: '2024', service: { everyMonths: 12, last: ym(5) } },
    { id: 'sample-gear-4', name: '5 mm wetsuit', category: 'exposure', brand: 'Sample', bought: '2025' },
    { id: 'sample-gear-5', name: 'Fins', category: 'fins', brand: 'Sample', bought: '2024' },
    { id: 'sample-gear-6', name: 'SMB and reel', category: 'safety', brand: 'Sample', bought: '2025' },
  ];
  return { items, kit: { id: SAMPLE_KIT, name: 'Sample kit', itemIds: items.map((x) => x.id) } };
}
