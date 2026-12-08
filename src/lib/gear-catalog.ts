import type { GearCategory, Service } from './gear';

/**
 * A built-in list of common dive gear, so typing a few letters finds the item
 * and fills in its brand, model and type. It works offline. Anything not here
 * can still be typed in by hand.
 */
/** `kind` for catalogue entries; the diver's own items carry their `category` instead. */
export interface CatalogEntry { brand: string; model: string; kind?: Kind; category?: GearCategory }

export type Kind =
  | 'Dive computer' | 'Transmitter' | 'Compass' | 'Regulator' | 'Octopus' | 'BCD' | 'Wing' | 'Tank'
  | 'Wetsuit' | 'Drysuit' | 'Fins' | 'Mask' | 'Safety' | 'Camera' | 'Housing' | 'Light' | 'Strobe';

const KIND: Record<Kind, { category: GearCategory; service?: Service }> = {
  'Dive computer': { category: 'instruments' },
  Transmitter: { category: 'instruments' },
  Compass: { category: 'instruments' },
  Regulator: { category: 'breathing', service: { everyMonths: 12, everyDives: 100 } },
  Octopus: { category: 'breathing', service: { everyMonths: 12, everyDives: 100 } },
  BCD: { category: 'breathing', service: { everyMonths: 12 } },
  Wing: { category: 'breathing', service: { everyMonths: 12 } },
  Tank: { category: 'breathing', service: { everyMonths: 12 } },
  Wetsuit: { category: 'exposure' },
  Drysuit: { category: 'exposure', service: { everyMonths: 12 } },
  Fins: { category: 'fins' },
  Mask: { category: 'fins' },
  Safety: { category: 'safety' },
  Camera: { category: 'camera' },
  Housing: { category: 'camera', service: { everyMonths: 12 } },
  Light: { category: 'camera' },
  Strobe: { category: 'camera' },
};

const RAW: Record<Kind, string[]> = {
  'Dive computer': [
    'Shearwater|Peregrine', 'Shearwater|Peregrine TX', 'Shearwater|Perdix 2', 'Shearwater|Teric', 'Shearwater|Tern', 'Shearwater|Petrel 3',
    'Garmin|Descent Mk2i', 'Garmin|Descent Mk2S', 'Garmin|Descent Mk3', 'Garmin|Descent Mk3i', 'Garmin|Descent G1', 'Garmin|Descent G1 Solar', 'Garmin|Descent G2',
    'Suunto|Zoop Novo', 'Suunto|D5', 'Suunto|Eon Core', 'Suunto|Eon Steel', 'Suunto|Ocean', 'Suunto|D4i Novo',
    'Mares|Puck Pro', 'Mares|Puck 4', 'Mares|Quad', 'Mares|Quad Air', 'Mares|Genius', 'Mares|Sirius', 'Mares|Smart',
    'Scubapro|Aladin Sport Matrix', 'Scubapro|Aladin A1', 'Scubapro|Aladin A2', 'Scubapro|G2', 'Scubapro|G2 TEK', 'Scubapro|Luna 2.0',
    'Cressi|Leonardo', 'Cressi|Giotto', 'Cressi|Cartesio', 'Cressi|Goa', 'Cressi|Donatello', 'Cressi|Neon',
    'Oceanic|Geo 4.0', 'Oceanic|Veo 4.0', 'Oceanic|Pro Plus 4.0', 'Aqualung|i330R', 'Aqualung|i200C', 'Aqualung|i470TC', 'Aqualung|i770R',
    'Ratio|iX3M 2', 'Deepblu|Cosmiq 5',
  ],
  Transmitter: ['Shearwater|Swift', 'Garmin|Descent T2', 'Garmin|Descent T1', 'Scubapro|Smart+ transmitter', 'Suunto|Tank POD', 'Mares|Smart LED transmitter'],
  Compass: ['Suunto|SK-8', 'Scubapro|FS-2', 'Mares|Mission'],
  Regulator: [
    'Scubapro|MK25 EVO / S600', 'Scubapro|MK25 EVO / G260', 'Scubapro|MK17 EVO2 / S620 Ti', 'Scubapro|MK11 EVO / C370', 'Scubapro|MK2 EVO / R195',
    'Apeks|XTX50', 'Apeks|XTX200', 'Apeks|MTX-RC', 'Apeks|XL4', 'Apeks|XL4+', 'Apeks|DS4 / XTX50',
    'Aqualung|Legend', 'Aqualung|Leg3nd', 'Aqualung|Core', 'Aqualung|Helix', 'Aqualung|Mikron',
    'Mares|Abyss 22', 'Mares|62X Abyss', 'Mares|Rover 15X', 'Mares|Prestige 15X', 'Mares|Ultra',
    'Atomic Aquatics|T3', 'Atomic Aquatics|B2', 'Atomic Aquatics|Z3', 'Atomic Aquatics|M1',
    'Cressi|MC9 Compact', 'Cressi|XS Compact', 'Hollis|500SE', 'Hollis|DCX', 'Zeagle|F8', 'Tusa|RS-1001',
  ],
  Octopus: ['Scubapro|S270 octopus', 'Scubapro|R095 octopus', 'Apeks|XTX40 octopus', 'Aqualung|Core octopus', 'Mares|Prestige octopus', 'Atomic Aquatics|SS1 inflator regulator'],
  BCD: [
    'Scubapro|Hydros Pro', 'Scubapro|Hydros X', 'Scubapro|Litehawk', 'Scubapro|Go', 'Aqualung|Pro HD', 'Aqualung|Axiom', 'Aqualung|Rogue',
    'Aqualung|Zuma', 'Aqualung|Outlaw', 'Mares|Magellan', 'Mares|Kaila', 'Mares|Bolt SLS', 'Cressi|Travelight', 'Cressi|Aquaride', 'Cressi|Start',
    'Hollis|ST Elite', 'Zeagle|Ranger', 'Apeks|Black Ice', 'Apeks|WTX-D30',
  ],
  Wing: ['Halcyon|Infinity', 'Halcyon|Eclipse', 'XDEEP|NX Zen', 'XDEEP|NX Stealth 2.0', 'Mares|XR wing', 'Hollis|HTS II', 'Dive Rite|Voyager'],
  Tank: ['Generic|12 L aluminium (AL80)', 'Generic|12 L steel', 'Generic|15 L steel', 'Generic|10 L steel', 'Generic|3 L pony bottle', 'Faber|12 L steel'],
  Wetsuit: [
    'Scubapro|Everflex 3 mm', 'Scubapro|Everflex 5 mm', 'Scubapro|Everflex 7 mm', 'Mares|Flexa 3-2', 'Mares|Flexa 5-4-3', 'Mares|Pioneer 5 mm',
    'Fourth Element|Proteus II 3 mm', 'Fourth Element|Proteus II 5 mm', 'Fourth Element|Xenos 5 mm', 'Fourth Element|Xenos 7 mm',
    'Bare|Velocity 3 mm', 'Bare|Reactive 7 mm', 'Waterproof|W30 2.5 mm', 'Waterproof|W4 5 mm', 'Waterproof|W4 7 mm',
    'Cressi|Fast 3 mm', 'Cressi|Lido 2 mm', 'Aqualung|Dive 5.5 mm', 'Generic|Hood', 'Generic|Gloves', 'Generic|Boots',
  ],
  Drysuit: ['Santi|E.Motion', 'Fourth Element|Argonaut', 'Waterproof|D7 Pro', 'DUI|CF200X', 'Otter|Britannic', 'Scubapro|Evertech'],
  Fins: [
    'Scubapro|Seawing Nova', 'Scubapro|Jet Fin', 'Scubapro|Go Sport', 'Mares|Avanti Quattro+', 'Mares|X-Stream', 'Mares|Avanti Superchannel',
    'Apeks|RK3', 'Apeks|RK3 HD', 'Cressi|Pro Light', 'Cressi|Frog Plus', 'Cressi|Reaction', 'Fourth Element|Tech Fin',
    'Atomic Aquatics|SplitFin', 'Hollis|F1', 'Tusa|SF-22 Solla',
  ],
  Mask: [
    'Scubapro|Synergy 2 Twin', 'Scubapro|Spectra', 'Scubapro|Zoom EVO', 'Cressi|Big Eyes Evolution', 'Cressi|F1', 'Cressi|Calibro',
    'Mares|X-Vision', 'Mares|X-Vu', 'Atomic Aquatics|Venom', 'Atomic Aquatics|Subframe', 'Tusa|Freedom HD', 'Apeks|VX1',
    'Fourth Element|Scout', 'Hollis|M1',
  ],
  Safety: [
    'Generic|Surface marker buoy (DSMB)', 'Generic|Finger spool', 'Generic|Reel', 'Generic|Dive knife', 'Generic|Line cutter', 'Generic|Whistle',
    'Generic|Signal mirror', 'Nautilus|LifeLine', 'Generic|Dive Alert horn', 'Generic|First aid kit', 'Generic|Oxygen kit',
  ],
  Camera: ['GoPro|HERO13 Black', 'GoPro|HERO12 Black', 'OM System|Tough TG-7', 'Olympus|Tough TG-6', 'Sony|RX100 VII', 'SeaLife|Micro 3.0', 'SeaLife|SportDiver', 'Paralenz|Vaquita', 'Insta360|X4'],
  Housing: ['GoPro|Protective Housing', 'Nauticam|Housing', 'Ikelite|Housing', 'Isotta|Housing', 'Sea&Sea|Housing', 'AOI|Housing'],
  Light: [
    'Bigblue|AL1300', 'Light & Motion|Sola Video 3800', 'Kraken|Hydra 3500', 'Weefine|Smart Focus 1200', 'OrcaTorch|D530', 'OrcaTorch|D710',
    'Scubapro|Nova 850R', 'Mares|EOS 12RZ', 'Backscatter|Mini Flash 2',
  ],
  Strobe: ['Sea&Sea|YS-D3 Duo', 'Inon|Z-330', 'Backscatter|Hybrid Flash HF-1', 'Ikelite|DS230', 'Retra|Flash Pro X'],
};

export const CATALOG: CatalogEntry[] = (Object.keys(RAW) as Kind[]).flatMap((kind) =>
  RAW[kind].map((x) => { const [brand, model] = x.split('|'); return { brand, model, kind }; }));

export const categoryOf = (e: CatalogEntry): GearCategory => e.category ?? (e.kind ? KIND[e.kind].category : 'other');
export const serviceOf = (e: CatalogEntry) => (e.kind ? KIND[e.kind].service : undefined);
/** The name to show: "Shearwater Perdix 2", or just "12 L steel" for generic items. */
export const nameOf = (e: CatalogEntry) => (e.brand === 'Generic' ? e.model : `${e.brand} ${e.model}`);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+.]+/g, ' ').trim();

/**
 * Entries matching every word typed, in brand, model or type. `mine` are
 * items the diver already has, offered first so a second of the same is quick.
 */
export function lookUp(q: string, mine: CatalogEntry[] = [], limit = 6): CatalogEntry[] {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length || norm(q).length < 2) return [];
  const seen = new Set<string>();
  const out: { e: CatalogEntry; score: number }[] = [];
  for (const [i, e] of [...mine, ...CATALOG].entries()) {
    const key = `${e.brand}|${e.model}`.toLowerCase();
    if (seen.has(key)) continue;
    const hay = norm(`${e.brand === 'Generic' ? '' : e.brand} ${e.model} ${e.kind ?? ''}`);
    const tokens = hay.split(' ');
    if (!words.every((w) => tokens.some((t) => t.startsWith(w)) || hay.includes(w))) continue;
    seen.add(key);
    // Mine first, then matches on the model's first word, then catalogue order.
    const score = (i < mine.length ? 0 : 1000) + (norm(e.model).startsWith(words[words.length - 1]) ? 0 : 100) + i * 0.01;
    out.push({ e, score });
  }
  return out.sort((a, b) => a.score - b.score).slice(0, limit).map((x) => x.e);
}
