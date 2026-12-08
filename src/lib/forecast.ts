/**
 * Dive conditions from Open-Meteo's free weather and marine forecasts. No API
 * key and no Google services. Open-Meteo's free tier is for non-commercial
 * use; a paid app needs their commercial plan.
 */
export interface Conditions {
  time: string; // local time of the hour picked, as the API gives it
  waveM?: number;
  swellM?: number;
  waterC?: number;
  currentKn?: number;
  windKn?: number;
  windDir?: string;
  rainPct?: number;
  airC?: number;
}

export type Verdict = { level: 'good' | 'fair' | 'rough'; text: string };

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compass = (deg?: number) => (deg === undefined ? undefined : DIRS[Math.round((((deg % 360) + 360) % 360) / 45) % 8]);

type Hourly = Record<string, (number | null)[] | string[]>;

/** One hourly value, or undefined when the API has none. */
function pick(h: Hourly | undefined, key: string, i: number): number | undefined {
  const v = (h?.[key] as (number | null)[] | undefined)?.[i];
  return v === null || v === undefined || Number.isNaN(v) ? undefined : v;
}

function nearestIndex(times: string[], at: string): number {
  let best = 0;
  for (let i = 0; i < times.length; i++) if (times[i] <= at) best = i;
  return best;
}

type Resp = { hourly?: Hourly; utc_offset_seconds?: number } | null;

/** Combines the two API responses for the hour that contains `at`, in the site's own time zone. */
export function parseConditions(weather: Resp, marine: Resp, when: Date): Conditions | null {
  const offset = weather?.utc_offset_seconds ?? marine?.utc_offset_seconds ?? 0;
  const at = new Date(when.getTime() + offset * 1000).toISOString().slice(0, 16);
  const times = (weather?.hourly?.time ?? marine?.hourly?.time) as string[] | undefined;
  if (!times?.length) return null;
  const i = nearestIndex(times, at);
  const mt = marine?.hourly?.time as string[] | undefined;
  const j = mt ? nearestIndex(mt, at) : 0;
  const curKmh = pick(marine?.hourly, 'ocean_current_velocity', j);
  return {
    time: times[i],
    waveM: pick(marine?.hourly, 'wave_height', j),
    swellM: pick(marine?.hourly, 'swell_wave_height', j),
    waterC: pick(marine?.hourly, 'sea_surface_temperature', j),
    currentKn: curKmh === undefined ? undefined : Math.round((curKmh / 1.852) * 10) / 10,
    windKn: pick(weather?.hourly, 'wind_speed_10m', i),
    windDir: compass(pick(weather?.hourly, 'wind_direction_10m', i)),
    rainPct: pick(weather?.hourly, 'precipitation_probability', i),
    airC: pick(weather?.hourly, 'temperature_2m', i),
  };
}

/** A plain reading of the surface conditions. Visibility isn't forecast anywhere reliable, so it isn't judged. */
export function verdict(c: Conditions): Verdict {
  if (c.waveM === undefined && c.currentKn === undefined) {
    const wind = c.windKn ?? 0;
    const level = wind >= 18 ? 'rough' : wind >= 12 ? 'fair' : 'good';
    const word = { good: 'Light wind', fair: 'Breezy', rough: 'Strong wind' }[level];
    return { level, text: `${word}. No sea forecast for this spot, so check the water locally` };
  }
  const wave = c.waveM ?? 0;
  const wind = c.windKn ?? 0;
  const cur = c.currentKn ?? 0;
  if (wave >= 1.5 || wind >= 18 || cur >= 2) return { level: 'rough', text: 'Rough: check with the dive centre before going' };
  if (wave >= 0.8 || wind >= 12 || cur >= 1) return { level: 'fair', text: 'Fair: some chop or current' };
  return { level: 'good', text: 'Looks good' };
}

export async function fetchConditions(lat: number, lon: number, when: Date, signal?: AbortSignal): Promise<Conditions | null> {
  const q = `latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&timezone=auto&forecast_days=3`;
  const [w, m] = await Promise.all([
    fetch(`https://api.open-meteo.com/v1/forecast?${q}&hourly=wind_speed_10m,wind_direction_10m,precipitation_probability,temperature_2m&wind_speed_unit=kn`, { signal })
      .then((r) => (r.ok ? r.json() : null)),
    fetch(`https://marine-api.open-meteo.com/v1/marine?${q}&hourly=wave_height,swell_wave_height,sea_surface_temperature,ocean_current_velocity`, { signal })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  return parseConditions(w, m, when);
}
