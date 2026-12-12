// MET Norway's Locationforecast 2.0 (complete) for a few points on a pass, for crossing_window.
//
// complete gives hourly steps for about the first 60 hours (MET Nordic, 2.5 km), with wind, gusts,
// temperature and precipitation, then 6-hour steps to about 10 days without gusts.
// https://api.met.no/weatherapi/locationforecast/2.0/documentation
//
// MET's terms (https://api.met.no/doc/TermsOfService): an identifying User-Agent, at most 4 decimals
// in the coordinates, don't ask again before the Expires time, send If-Modified-Since after it, and
// credit MET Norway (CC BY 4.0). We round to 3 decimals (about 100 m), keep each answer until it
// expires, and ask for at most a few points per call.

export const MET_USER_AGENT = "vegmcp/1.0 (+https://vegmcp.no; https://github.com/kmelve/vegmcp)";
export const MET_CREDIT = "Weather: MET Norway, Locationforecast 2.0 (CC BY 4.0).";
const ENDPOINT = process.env.MET_LOCATIONFORECAST_URL ?? "https://api.met.no/weatherapi/locationforecast/2.0/complete";
const TIMEOUT_MS = 4000;
const MIN_TTL_MS = 10 * 60_000;
const MAX_TTL_MS = 2 * 3_600_000;
const MAX_CACHE = 400;

/** One forecast step at a point. Hourly steps have gusts and a 1-hour precipitation; later steps cover 6 hours. */
export interface Step {
  time: string;
  /** 1 for hourly steps, 6 for the 6-hour steps further out. */
  hours: 1 | 6;
  tempC: number | null;
  windMs: number | null;
  gustMs: number | null;
  /** Precipitation over the step (1 or 6 hours), in mm. */
  precipMm: number | null;
  /** Chance of precipitation over the step, in percent, where MET gives it. */
  precipChance: number | null;
  /** MET's symbol code for the step, such as "lightsnow" or "partlycloudy_night". */
  symbol: string | null;
  /** 6-hour steps: the lowest and highest temperature over the 6 hours. */
  tempMinC?: number | null;
  tempMaxC?: number | null;
}

export interface PointForecast {
  lat: number;
  lon: number;
  /** Height above sea level that MET's model used for the point, in metres. */
  altitude: number | null;
  /** When MET made the forecast. */
  updatedAt: string | null;
  steps: Step[];
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

type Raw = {
  geometry?: { coordinates?: number[] };
  properties?: {
    meta?: { updated_at?: string };
    timeseries?: Array<{
      time?: string;
      data?: {
        instant?: { details?: Record<string, number> };
        next_1_hours?: { summary?: { symbol_code?: string }; details?: Record<string, number> };
        next_6_hours?: { summary?: { symbol_code?: string }; details?: Record<string, number> };
      };
    }>;
  };
};

/** A Locationforecast complete answer as steps: hourly while MET gives next_1_hours, then 6-hourly. */
export function parseComplete(json: unknown, lat: number, lon: number): PointForecast | null {
  const r = json as Raw;
  const series = r?.properties?.timeseries;
  if (!Array.isArray(series) || !series.length) return null;
  const steps: Step[] = [];
  for (const s of series) {
    if (typeof s.time !== "string" || !s.data) continue;
    const i = s.data.instant?.details ?? {};
    const one = s.data.next_1_hours;
    const six = s.data.next_6_hours;
    if (one) {
      steps.push({
        time: s.time,
        hours: 1,
        tempC: num(i.air_temperature),
        windMs: num(i.wind_speed),
        gustMs: num(i.wind_speed_of_gust),
        precipMm: num(one.details?.precipitation_amount),
        precipChance: num(one.details?.probability_of_precipitation),
        symbol: one.summary?.symbol_code ?? null,
      });
    } else if (six) {
      // Only 6-hour steps that start on the 6-hour grid, so blocks don't overlap.
      const last = steps[steps.length - 1];
      if (last?.hours === 6 && Date.parse(s.time) < Date.parse(last.time) + 6 * 3_600_000) continue;
      steps.push({
        time: s.time,
        hours: 6,
        tempC: num(i.air_temperature),
        windMs: num(i.wind_speed),
        gustMs: num(i.wind_speed_of_gust),
        precipMm: num(six.details?.precipitation_amount),
        precipChance: num(six.details?.probability_of_precipitation),
        symbol: six.summary?.symbol_code ?? null,
        tempMinC: num(six.details?.air_temperature_min),
        tempMaxC: num(six.details?.air_temperature_max),
      });
    }
  }
  if (!steps.length) return null;
  const alt = num(r.geometry?.coordinates?.[2]);
  return { lat, lon, altitude: alt, updatedAt: r.properties?.meta?.updated_at ?? null, steps };
}

interface Entry { body: unknown; expires: number; lastModified: string | null }
const cache = new Map<string, Entry>();

function ttl(expires: string | null, now: number): number {
  const t = expires ? Date.parse(expires) - now : NaN;
  return Number.isFinite(t) ? Math.min(MAX_TTL_MS, Math.max(MIN_TTL_MS, t)) : MIN_TTL_MS;
}

/** The forecast for a point, from the cache while MET's answer is fresh. Null when MET doesn't answer in time. */
export async function loadPointForecast(lat: number, lon: number, fetcher: typeof fetch = fetch): Promise<PointForecast | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 57 || lat > 72 || lon < 3 || lon > 32) return null;
  const la = Number(lat.toFixed(3));
  const lo = Number(lon.toFixed(3));
  const key = `${la},${lo}`;
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expires > now) return parseComplete(hit.body, la, lo);
  try {
    const headers: Record<string, string> = { "user-agent": MET_USER_AGENT, accept: "application/json" };
    if (hit?.lastModified) headers["if-modified-since"] = hit.lastModified;
    const r = await fetcher(`${ENDPOINT}?lat=${la}&lon=${lo}`, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (r.status === 304 && hit) {
      hit.expires = now + ttl(r.headers.get("expires"), now);
      return parseComplete(hit.body, la, lo);
    }
    if (!r.ok) return hit ? parseComplete(hit.body, la, lo) : null;
    const body = await r.json();
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value as string);
    cache.set(key, { body, expires: now + ttl(r.headers.get("expires"), now), lastModified: r.headers.get("last-modified") });
    return parseComplete(body, la, lo);
  } catch {
    return hit ? parseComplete(hit.body, la, lo) : null;
  }
}

/** For tests. */
export function clearMetCache() {
  cache.clear();
}
