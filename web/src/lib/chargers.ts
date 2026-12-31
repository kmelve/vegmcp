// Fast chargers near a pass, for the pass pages (layouts/Road.astro) and the route pages
// (lib/route.ts): public stations of 50 kW and up from NOBIL (agent/lib/nobil.ts). When we know
// where the pass's stretch starts and ends (its measured climb profile), we look around both ends,
// so a long pass like Hardangervidda finds the chargers at Haugastøl and Eidfjord rather than an
// empty plateau in the middle. Otherwise we look around where our log placed the pass, else its
// curated midpoint. Null without NOBIL_API_KEY or when NOBIL doesn't answer, and the page then
// leaves the section out.
import { fastChargersNear, type Charger } from "../../../agent/lib/nobil";
import { PASSES } from "../../../agent/lib/passes";

export type { Charger };
export const CHARGER_RADIUS_KM = 40;
const LIMIT = 6;

/** The chargers found, and whether distances are from the pass's ends or its middle. */
export interface ChargerSearch { chargers: Charger[]; from: "ends" | "middle" }
type Point = { lat: number; lon: number };
const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL && process.env.VEGMCP_REVIEW_LIVE !== "1"; // REVIEW BRANCH ONLY

/** Where to look for chargers: where our log placed the pass, else the curated midpoint. */
export function chargerPlace(name: string, road: string, at?: { lat: number | null; lon: number | null } | null): { lat: number; lon: number } | null {
  if (at?.lat != null && at.lon != null) return { lat: at.lat, lon: at.lon };
  const c = PASSES.find((p) => p.name.toLowerCase() === name.toLowerCase() && p.road === road);
  return c ? c.point : null;
}

// Made-up chargers for the layout check, with a long name and a long municipality, so the section is checked at its widest.
export function fixtureChargers(): Charger[] {
  return [
    { id: "fx-c1", name: "Testladestasjon ved fjellstua med et veldig langt navn for layoutsjekken", place: "Testkommune", lat: 60, lon: 8, points: 12, fastPoints: 8, maxKw: 300, open24h: true, km: 6.4 },
    { id: "fx-c2", name: "Testlader sentrum", place: "Lang-Testkommunenavnforlayoutsjekken", lat: 60, lon: 8, points: 4, fastPoints: 2, maxKw: 50, open24h: null, km: 31.2 },
  ];
}

/**
 * Several searches as one list: each station once, at its shortest distance, nearest first.
 * Null only when every search failed, so one end that NOBIL doesn't answer for still shows the other.
 */
export function mergeNearest(lists: (Charger[] | null)[], limit = LIMIT): Charger[] | null {
  if (lists.every((l) => l === null)) return null;
  const best = new Map<string, Charger>();
  for (const c of lists.flat()) if (c && (!best.has(c.id) || c.km < best.get(c.id)!.km)) best.set(c.id, c);
  return [...best.values()].sort((a, b) => a.km - b.km).slice(0, limit);
}

/** The two ends of a pass's stretch, when both are known and they are apart. */
export function endsOf(ends: (Point | null | undefined)[] | null | undefined): [Point, Point] | null {
  const [a, b] = ends ?? [];
  if (!a || !b || ![a.lat, a.lon, b.lat, b.lon].every(Number.isFinite)) return null;
  return a.lat === b.lat && a.lon === b.lon ? null : [a, b];
}

export async function chargersFor(
  name: string,
  road: string,
  at?: { lat: number | null; lon: number | null } | null,
  ends?: (Point | null | undefined)[] | null,
): Promise<ChargerSearch | null> {
  const both = endsOf(ends);
  if (FIXTURES) return { chargers: fixtureChargers(), from: both ? "ends" : "middle" };
  if (both) {
    const chargers = mergeNearest(await Promise.all(both.map((p) => fastChargersNear(p, CHARGER_RADIUS_KM, LIMIT))));
    return chargers ? { chargers, from: "ends" } : null;
  }
  const place = chargerPlace(name, road, at);
  const chargers = place ? await fastChargersNear(place, CHARGER_RADIUS_KM, LIMIT) : null;
  return chargers ? { chargers, from: "middle" } : null;
}
