// "Your area and favourites" on the board and the pass and tunnel lists. Everything here runs in
// the visitor's browser: the chosen place and the starred roads live in localStorage, and the
// distances are worked out on the device. Nothing is sent to the server. The privacy page
// (web/src/content/privacy.ts) says so; change it if that changes.
import { LOCALE, type Lang } from "../content/langs";

export interface Spot { lat: number; lon: number }
export interface Area extends Spot { id: string }

/** Places to sort from, for visitors who don't share their location. Town centres. */
export const AREAS: (Area & { name: string })[] = [
  { id: "oslo", name: "Oslo", lat: 59.913, lon: 10.752 },
  { id: "bergen", name: "Bergen", lat: 60.391, lon: 5.322 },
  { id: "trondheim", name: "Trondheim", lat: 63.43, lon: 10.395 },
  { id: "stavanger", name: "Stavanger", lat: 58.97, lon: 5.733 },
  { id: "kristiansand", name: "Kristiansand", lat: 58.146, lon: 7.995 },
  { id: "lillehammer", name: "Lillehammer", lat: 61.115, lon: 10.466 },
  { id: "alesund", name: "Ålesund", lat: 62.472, lon: 6.155 },
  { id: "bodo", name: "Bodø", lat: 67.28, lon: 14.405 },
  { id: "tromso", name: "Tromsø", lat: 69.649, lon: 18.956 },
  { id: "alta", name: "Alta", lat: 69.969, lon: 23.272 },
];
/** The id for "where I am now", from the browser's location. */
export const HERE = "here";
export const AREA_KEY = "vegmcp.area";
export const STARS_KEY = "vegmcp.stars";

/** Straight-line distance in kilometres (haversine). */
export function km(a: Spot, b: Spot): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A location rounded to one decimal (about 10 km north to south), so only the general area is kept. */
export function roughly(lat: number, lon: number): Spot {
  return { lat: Math.round(lat * 10) / 10, lon: Math.round(lon * 10) / 10 };
}

const isNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** The stored area, or null when there is none or it doesn't make sense. */
export function readArea(raw: string | null): Area | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v.id !== "string") return null;
    if (v.id === HERE) return isNum(v.lat) && isNum(v.lon) && Math.abs(v.lat) <= 90 && Math.abs(v.lon) <= 180 ? { id: HERE, ...roughly(v.lat, v.lon) } : null;
    const a = AREAS.find((x) => x.id === v.id);
    return a ? { id: a.id, lat: a.lat, lon: a.lon } : null;
  } catch {
    return null;
  }
}

/** The stored stars as "pass:slug" and "tunnel:slug" keys. */
export function readStars(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? [...new Set(v.filter((s): s is string => typeof s === "string" && /^(pass|tunnel):[a-z0-9-]{1,120}$/.test(s)))] : [];
  } catch {
    return [];
  }
}

export function toggleStar(stars: string[], key: string): string[] {
  return stars.includes(key) ? stars.filter((s) => s !== key) : [...stars, key];
}

/** Rounds a distance for display: "8 km", "120 km", "1 240 km". */
export function kmLabel(d: number, lang: Lang): string {
  const n = d < 10 ? Math.max(1, Math.round(d)) : Math.round(d / 10) * 10;
  return `${n.toLocaleString(LOCALE[lang])} km`;
}

export interface Row { starred: boolean; spot: Spot | null; first: number }
/**
 * The order to show rows in: starred first, then the nearest to the area (rows with no
 * known place last), and otherwise the order they came in. Returns indexes into rows.
 */
export function order(rows: Row[], area: Spot | null): number[] {
  const dist = rows.map((r) => (area && r.spot ? km(area, r.spot) : Infinity));
  return rows
    .map((_, i) => i)
    .sort((a, b) => Number(rows[b].starred) - Number(rows[a].starred) || (area ? dist[a] - dist[b] : 0) || rows[a].first - rows[b].first);
}
