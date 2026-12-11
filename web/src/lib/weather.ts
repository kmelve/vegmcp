// The weather at a pass or tunnel for the hero scene on its page: MET Norway's forecast for the
// next hour at the item's coordinates (api.met.no Locationforecast 2.0, compact).
//
// MET's terms: an identifying User-Agent, at most 4 decimals in the coordinates, respect the
// Expires header and don't ask again before it, and credit MET Norway (CC BY 4.0 / NLOD).
// We round to 2 decimals (about a kilometre), keep each answer in memory until it expires and
// send If-Modified-Since after that. A page never waits more than TIMEOUT_MS: without an answer
// the scene shows the road status alone.

export type Sky = "clear" | "cloudy" | "fog" | "rain" | "sleet" | "snow";

export interface Weather {
  sky: Sky;
  /** The sun is down (MET's _night and _polartwilight symbols). */
  dark: boolean;
  /** Thunder in the symbol. */
  thunder: boolean;
  tempC: number | null;
  windMs: number | null;
  /** Precipitation over the next hour, in mm. */
  precipMm: number | null;
  /** MET's symbol code, such as "heavysnow" or "partlycloudy_night". */
  symbol: string;
  /** The forecast time this is for. */
  at: string;
}

export const USER_AGENT = "vegmcp/1.0 (+https://vegmcp.no; https://github.com/kmelve/vegmcp)";
const ENDPOINT = "https://api.met.no/weatherapi/locationforecast/2.0/compact";
const TIMEOUT_MS = 2500;
const MIN_TTL_MS = 10 * 60 * 1000;
const MAX_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_CACHE = 300;

/** What kind of sky a MET symbol code shows. */
export function skyOf(symbol: string): Sky {
  const s = symbol.replace(/_(day|night|polartwilight)$/, "");
  if (s.includes("snow")) return "snow";
  if (s.includes("sleet")) return "sleet";
  if (s.includes("rain")) return "rain";
  if (s === "fog") return "fog";
  if (s === "clearsky" || s === "fair") return "clear";
  return "cloudy";
}

/** The weather for the next hour from a Locationforecast compact answer, or null if it has none. */
export function parseForecast(json: unknown, now = Date.now()): Weather | null {
  const series = (json as { properties?: { timeseries?: unknown[] } })?.properties?.timeseries;
  if (!Array.isArray(series) || !series.length) return null;
  type Step = {
    time?: string;
    data?: {
      instant?: { details?: { air_temperature?: number; wind_speed?: number } };
      next_1_hours?: { summary?: { symbol_code?: string }; details?: { precipitation_amount?: number } };
      next_6_hours?: { summary?: { symbol_code?: string } };
    };
  };
  // The newest step that has started, so a cached answer still shows the current hour.
  const steps = series as Step[];
  let step = steps[0];
  for (const s of steps) {
    const t = Date.parse(s.time ?? "");
    if (Number.isFinite(t) && t <= now) step = s;
    else break;
  }
  const symbol = step.data?.next_1_hours?.summary?.symbol_code ?? step.data?.next_6_hours?.summary?.symbol_code;
  if (!symbol || typeof step.time !== "string") return null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return {
    sky: skyOf(symbol),
    dark: /_(night|polartwilight)$/.test(symbol),
    thunder: symbol.includes("thunder"),
    tempC: num(step.data?.instant?.details?.air_temperature),
    windMs: num(step.data?.instant?.details?.wind_speed),
    precipMm: num(step.data?.next_1_hours?.details?.precipitation_amount),
    symbol,
    at: step.time,
  };
}

interface Entry { body: unknown; expires: number; lastModified: string | null }
const cache = new Map<string, Entry>();

function ttl(expires: string | null, now: number): number {
  const t = expires ? Date.parse(expires) - now : NaN;
  return Number.isFinite(t) ? Math.min(MAX_TTL_MS, Math.max(MIN_TTL_MS, t)) : MIN_TTL_MS;
}

/** The weather at a point, from the cache while MET's answer is fresh. Null when MET doesn't answer in time. */
export async function loadWeather(lat: number, lon: number, fetcher: typeof fetch = fetch): Promise<Weather | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 57 || lat > 72 || lon < 3 || lon > 32) return null;
  const la = lat.toFixed(2);
  const lo = lon.toFixed(2);
  const key = `${la},${lo}`;
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expires > now) return parseForecast(hit.body, now);
  try {
    const headers: Record<string, string> = { "user-agent": USER_AGENT, accept: "application/json" };
    if (hit?.lastModified) headers["if-modified-since"] = hit.lastModified;
    const r = await fetcher(`${ENDPOINT}?lat=${la}&lon=${lo}`, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (r.status === 304 && hit) {
      hit.expires = now + ttl(r.headers.get("expires"), now);
      return parseForecast(hit.body, now);
    }
    if (!r.ok) return hit ? parseForecast(hit.body, now) : null;
    const body = await r.json();
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value as string);
    cache.set(key, { body, expires: now + ttl(r.headers.get("expires"), now), lastModified: r.headers.get("last-modified") });
    return parseForecast(body, now);
  } catch {
    return hit ? parseForecast(hit.body, now) : null;
  }
}
