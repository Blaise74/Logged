/**
 * Place search for adding a dive site. Photon (OpenStreetMap data, run by
 * Komoot) finds bays, reefs and marine parks; Open-Meteo's geocoder is the
 * fallback. Neither needs a key or Google services.
 */
export interface Place { name: string; detail: string; lat: number; lon: number }

type PhotonFeature = { properties: { name?: string; state?: string; country?: string; city?: string }; geometry: { coordinates: [number, number] } };

async function photon(q: string, signal?: AbortSignal): Promise<Place[]> {
  const res = await fetch(`https://photon.komoot.io/api/?limit=8&lang=en&q=${encodeURIComponent(q)}`, { signal });
  if (!res.ok) throw new Error(`photon ${res.status}`);
  const j = (await res.json()) as { features?: PhotonFeature[] };
  return (j.features ?? []).filter((f) => f.properties.name).map((f) => ({
    name: f.properties.name!, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1],
    detail: [f.properties.city, f.properties.state, f.properties.country].filter(Boolean).join(', '),
  }));
}

async function openMeteo(q: string, signal?: AbortSignal): Promise<Place[]> {
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=8&language=en&format=json&name=${encodeURIComponent(q)}`, { signal });
  if (!res.ok) throw new Error(`geocoding ${res.status}`);
  const j = (await res.json()) as { results?: { name: string; latitude: number; longitude: number; admin1?: string; country?: string }[] };
  return (j.results ?? []).map((r) => ({ name: r.name, lat: r.latitude, lon: r.longitude, detail: [r.admin1, r.country].filter(Boolean).join(', ') }));
}

/** Drops near-duplicates, such as two car parks of the same name a few hundred metres apart. */
function dedupe(places: Place[]): Place[] {
  const seen = new Set<string>();
  return places.filter((p) => {
    const k = `${p.name.toLowerCase()}|${p.lat.toFixed(1)}|${p.lon.toFixed(1)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export async function searchPlaces(q: string, signal?: AbortSignal): Promise<Place[]> {
  const text = q.trim();
  if (text.length < 2) return [];
  try {
    return dedupe(await photon(text, signal));
  } catch (e) {
    if (signal?.aborted) throw e;
    return dedupe(await openMeteo(text, signal));
  }
}
