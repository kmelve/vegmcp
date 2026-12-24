// Fast chargers near a place, from NOBIL (https://info.nobil.no/api), Enova's register of charging
// stations in Norway (Sweden's part is kept by Energimyndigheten).
//
// NOBIL's data is under CC BY 4.0: "NOBIL by Enova is licensed under a Creative Commons
// Attribution 4.0 International License. Based on a work at https://nobil.no." Every request
// needs an API key (NOBIL_API_KEY), and the API docs say it must not be called straight from an
// app: answers have to be processed or cached in a service in between, and the key, the calls and
// the answers must never reach end users. So only the server calls it, the answer is cached here,
// and pages and tools get our own trimmed rows. Without a key every lookup comes back null.

const ENDPOINT = process.env.NOBIL_API_URL ?? "https://nobil.no/api/server/search.php";
export const NOBIL_CREDIT = "NOBIL by Enova, CC BY 4.0";
export const NOBIL_URL = "https://info.nobil.no/api";
const TIMEOUT_MS = 6000;
const TTL_MS = 6 * 3_600_000;
const MAX_CACHE = 100;
/** The lowest power we call a fast charger, in kW. */
export const FAST_KW = 50;

export interface Charger {
  id: string;
  name: string;
  /** Municipality (kommune), as NOBIL writes it. */
  place: string;
  lat: number;
  lon: number;
  /** Charging points at the station, as NOBIL counts them. */
  points: number;
  /** Points of at least FAST_KW. */
  fastPoints: number;
  /** The highest power of any point, in kW. */
  maxKw: number;
  open24h: boolean | null;
  /** Straight-line distance from the place asked about, in km, one decimal. */
  km: number;
}

type Attr = { attrtypeid?: string; attrvalid?: string; trans?: string; attrval?: string };
type Station = { csmd?: Record<string, unknown>; attr?: { st?: Record<string, Attr>; conn?: Record<string, Record<string, Attr> | Attr> } };

/** kW out of NOBIL's capacity text, such as "150 kW DC" or "7,4 kW - 230V 1-phase max 32A". Null if it has none. */
export function kwOf(text: string | undefined): number | null {
  const m = /(\d+(?:[.,]\d+)?)\s*kW/i.exec(text ?? "");
  return m ? Number(m[1].replace(",", ".")) : null;
}

/** "(59.87447,10.49982)" as a point. */
export function positionOf(text: unknown): { lat: number; lon: number } | null {
  const m = /^\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)$/.exec(String(text ?? ""));
  return m ? { lat: Number(m[1]), lon: Number(m[2]) } : null;
}

function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371 * 2 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/** Each connector's attributes. NOBIL keys attr.conn by connector number, each holding attributes by type id. */
function connectors(conn: unknown): Record<string, Attr>[] {
  if (!conn || typeof conn !== "object") return [];
  return Object.values(conn).filter((c): c is Record<string, Attr> => !!c && typeof c === "object" && !("attrtypeid" in c));
}

/**
 * The public fast chargers out of a NOBIL search answer, nearest first. Stations that NOBIL marks
 * as not public (availability, type 2) or that have no point of FAST_KW or more are left out.
 */
export function chargersFrom(data: unknown, from: { lat: number; lon: number }, limit = 6): Charger[] {
  const stations = (data as { chargerstations?: Station[] } | null)?.chargerstations;
  if (!Array.isArray(stations)) return [];
  const out: Charger[] = [];
  for (const s of stations) {
    const md = s.csmd ?? {};
    const pos = positionOf(md.Position);
    if (!pos) continue;
    const availability = s.attr?.st?.["2"];
    if (availability && availability.attrvalid !== "1") continue;
    const kws = connectors(s.attr?.conn).map((c) => kwOf(c["5"]?.trans)).filter((k): k is number => k != null);
    const fast = kws.filter((k) => k >= FAST_KW);
    if (!fast.length) continue;
    const open = s.attr?.st?.["24"];
    out.push({
      id: String(md.id ?? ""),
      name: String(md.name ?? "").trim(),
      place: String(md.Municipality ?? "").trim(),
      ...pos,
      points: Number(md.Number_charging_points) || kws.length,
      fastPoints: fast.length,
      maxKw: Math.max(...fast),
      open24h: open ? open.attrvalid === "1" || open.attrval === "true" : null,
      km: km(from, pos),
    });
  }
  return out.sort((a, b) => a.km - b.km).slice(0, limit);
}

const cache = new Map<string, { at: number; value: Charger[] }>();
export const resetNobilCache = () => cache.clear();

/**
 * The public fast chargers within `radiusKm` of a place, nearest first, or null without a key or
 * when NOBIL doesn't answer in time. Cached for six hours per place; NOBIL itself caches static
 * station data for an hour.
 */
export async function fastChargersNear(at: { lat: number; lon: number }, radiusKm = 40, limit = 6, fetcher: typeof fetch = fetch): Promise<Charger[] | null> {
  const key = process.env.NOBIL_API_KEY;
  if (!key) return null;
  // Four decimals is about 10 m: close enough, and the same pass always hits the same cache entry.
  const lat = Math.round(at.lat * 1e4) / 1e4;
  const lon = Math.round(at.lon * 1e4) / 1e4;
  const id = `${lat},${lon},${radiusKm},${limit}`;
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const body = new URLSearchParams({ action: "search", apikey: key, apiversion: "3", type: "near", lat: String(lat), long: String(lon), distance: String(radiusKm * 1000), limit: "200", format: "json" });
  try {
    const res = await fetcher(ENDPOINT, { method: "POST", body, headers: { "content-type": "application/x-www-form-urlencoded" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    const value = chargersFrom(await res.json(), { lat, lon }, limit);
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value as string);
    cache.set(id, { at: Date.now(), value });
    return value;
  } catch {
    return null;
  }
}
