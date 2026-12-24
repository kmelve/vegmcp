// Fast chargers near a pass, for the pass pages (layouts/Road.astro) and the route pages
// (lib/route.ts): public stations of 50 kW and up from NOBIL (agent/lib/nobil.ts), found from
// where our log placed the pass, else its curated midpoint. Null without NOBIL_API_KEY or when
// NOBIL doesn't answer, and the page then leaves the section out.
import { fastChargersNear, type Charger } from "../../../agent/lib/nobil";
import { PASSES } from "../../../agent/lib/passes";

export type { Charger };
export const CHARGER_RADIUS_KM = 40;
const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL;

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

export async function chargersFor(name: string, road: string, at?: { lat: number | null; lon: number | null } | null): Promise<Charger[] | null> {
  if (FIXTURES) return fixtureChargers();
  const place = chargerPlace(name, road, at);
  return place ? fastChargersNear(place, CHARGER_RADIUS_KM) : null;
}
