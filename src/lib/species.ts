/**
 * Common names for suggestions when logging sightings. Anything typed that
 * isn't here can still be added.
 */
export const SPECIES = [
  // Sharks and rays
  'Grey reef shark', 'Whitetip reef shark', 'Blacktip reef shark', 'Silvertip shark', 'Oceanic whitetip shark', 'Scalloped hammerhead',
  'Great hammerhead', 'Whale shark', 'Tiger shark', 'Bull shark', 'Ragged-tooth shark', 'Sand tiger shark', 'Leopard shark', 'Zebra shark',
  'Nurse shark', 'Tawny nurse shark', 'Wobbegong', 'Thresher shark', 'Great white shark', 'Blue shark', 'Mako shark', 'Guitarfish',
  'Reef manta ray', 'Oceanic manta ray', 'Spotted eagle ray', 'Blue-spotted ribbontail ray', 'Blue-spotted stingray', 'Round ribbontail ray',
  'Southern stingray', 'Marbled electric ray', 'Mobula ray', 'Bowmouth guitarfish',
  // Turtles and mammals
  'Green turtle', 'Hawksbill turtle', 'Loggerhead turtle', 'Leatherback turtle', 'Olive ridley turtle', 'Bottlenose dolphin',
  'Spinner dolphin', 'Humpback whale', 'Dugong', 'Cape fur seal', 'Sea lion',
  // Big reef fish
  'Napoleon wrasse', 'Bumphead parrotfish', 'Giant trevally', 'Bluefin trevally', 'Great barracuda', 'Chevron barracuda', 'Potato grouper',
  'Giant grouper', 'Goliath grouper', 'Coral grouper', 'Peacock grouper', 'Dogtooth tuna', 'Yellowfin tuna', 'Giant moray',
  'Yellow-edged moray', 'Honeycomb moray', 'Ribbon eel', 'Garden eel', 'Snowflake moray',
  // Reef fish
  'Clownfish', 'Red Sea anemonefish', 'Clark\'s anemonefish', 'Mandarinfish', 'Moorish idol', 'Emperor angelfish', 'Regal angelfish',
  'Blue-ringed angelfish', 'Masked butterflyfish', 'Threadfin butterflyfish', 'Raccoon butterflyfish', 'Longnose butterflyfish',
  'Bannerfish', 'Lyretail anthias', 'Sea goldie', 'Yellow tang', 'Sohal surgeonfish', 'Powder blue tang', 'Unicornfish', 'Orangespine unicornfish',
  'Titan triggerfish', 'Picasso triggerfish', 'Clown triggerfish', 'Redtooth triggerfish', 'Blue-spotted grouper', 'Lunar fusilier',
  'Bigeye trevally', 'Blackspotted puffer', 'Starry puffer', 'Porcupinefish', 'Yellow boxfish', 'Cowfish', 'Trumpetfish', 'Cornetfish',
  'Glassfish', 'Sweepers', 'Bluestripe snapper', 'Twinspot snapper', 'Humpback snapper', 'Batfish', 'Sweetlips', 'Oriental sweetlips',
  'Goatfish', 'Hawkfish', 'Longnose hawkfish', 'Blenny', 'Goby', 'Jawfish', 'Dottyback', 'Damselfish', 'Sergeant major', 'Remora',
  // Camouflage and critters
  'Lionfish', 'Common lionfish', 'Stonefish', 'Scorpionfish', 'Leaf scorpionfish', 'Crocodilefish', 'Frogfish', 'Painted frogfish',
  'Giant frogfish', 'Ghost pipefish', 'Ornate ghost pipefish', 'Seahorse', 'Pygmy seahorse', 'Pipefish', 'Flounder', 'Lizardfish',
  'Octopus', 'Blue-ringed octopus', 'Mimic octopus', 'Day octopus', 'Cuttlefish', 'Flamboyant cuttlefish', 'Broadclub cuttlefish', 'Squid',
  'Bigfin reef squid', 'Nudibranch', 'Spanish dancer', 'Flatworm', 'Cleaner shrimp', 'Mantis shrimp', 'Harlequin shrimp', 'Painted spiny lobster',
  'Spiny lobster', 'Slipper lobster', 'Hermit crab', 'Decorator crab', 'Porcelain crab', 'Crown-of-thorns starfish', 'Sea cucumber',
  'Sea urchin', 'Feather star', 'Giant clam', 'Christmas tree worm',
  // Freshwater (lakes and quarries)
  'Mbuna cichlid', 'Lake Malawi cichlid', 'Kampango catfish', 'Carp', 'Pike', 'Perch', 'Trout', 'Tilapia', 'Freshwater crab', 'Bass',
] as const;

/** Suggestions for what's typed: names starting with it first, then names containing it. */
export function suggest(q: string, extra: string[] = [], limit = 8): string[] {
  const t = q.trim().toLowerCase();
  if (!t) return [];
  const all = [...new Set([...extra, ...SPECIES])];
  const starts = all.filter((n) => n.toLowerCase().startsWith(t) || n.toLowerCase().split(' ').some((w) => w.startsWith(t)));
  const has = all.filter((n) => !starts.includes(n) && n.toLowerCase().includes(t));
  return [...starts, ...has].slice(0, limit);
}

export interface LifeEntry { name: string; count: number; first: string; last: string; lastSite?: string; diveIds: string[] }

/** Every species logged, with how often and when it was seen. Names match regardless of case. */
export function lifeList(dives: { id: string; start: string; site?: string; species?: string[] }[]): LifeEntry[] {
  const map = new Map<string, LifeEntry>();
  for (const d of [...dives].sort((a, b) => (a.start < b.start ? -1 : 1))) {
    const seen = new Set<string>();
    for (const raw of (d.species ?? []).map((x) => x.trim()).filter(Boolean)) {
      const key = raw.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const e = map.get(key);
      if (e) { e.count++; e.last = d.start; e.lastSite = d.site; e.diveIds.push(d.id); }
      else map.set(key, { name: raw, count: 1, first: d.start, last: d.start, lastSite: d.site, diveIds: [d.id] });
    }
  }
  return [...map.values()];
}
