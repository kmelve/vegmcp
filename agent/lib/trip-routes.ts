// The routes over the mountains that we know every way over: which end places they join, and the
// pass, road and tunnels on each way. The words about them are in web/src/content/routes.ts.
// The route pages and trip_check both read this list, so they always rank the same ways.
// Pure data and geometry: no package imports.
import { distanceKm, type LatLon } from "./geo";
import { PLACES, type Place } from "./places";

export interface TripWay {
  /** The pass as Statens vegvesen names it, so the tools find it. Left out on a way with no pass, only tunnels. */
  pass?: string;
  /** The road the pass is on. Each way of a route has its own road, so the road names the way. */
  road: string;
  /** Tunnels on this way that can close it too. On a way with no pass, the tunnels are the way. */
  tunnels?: { name: string; road: string }[];
}

export interface TripRoute {
  slug: string;
  /** The places at each end. A route holds in both directions. */
  ends: [Place[], Place[]];
  ways: TripWay[];
}

const at = (...ids: string[]) => ids.map((id) => PLACES.find((p) => p.id === id)!);
const LAERDAL = { name: "Lærdalstunnelen", road: "E16" };

export const TRIP_ROUTES: TripRoute[] = [
  {
    slug: "oslo-bergen",
    ends: [at("oslo"), at("bergen")],
    ways: [
      { pass: "Filefjell", road: "E16", tunnels: [LAERDAL] },
      { pass: "Hemsedalsfjellet", road: "Rv52", tunnels: [LAERDAL] },
      { pass: "Hardangervidda", road: "Rv7" },
      { pass: "Haukelifjell", road: "E134" },
    ],
  },
  {
    slug: "oslo-trondheim",
    ends: [at("oslo"), at("trondheim")],
    ways: [
      { pass: "Dovrefjell", road: "E6" },
      { pass: "Kvikne", road: "Rv3" },
    ],
  },
  {
    slug: "oslo-haugesund",
    ends: [at("oslo"), at("haugesund", "karmoy")],
    ways: [
      { pass: "Haukelifjell", road: "E134" },
      { pass: "Hardangervidda", road: "Rv7" },
    ],
  },
  {
    slug: "bergen-sogndal",
    ends: [at("bergen"), at("sogndal")],
    ways: [
      { road: "E16", tunnels: [{ name: "Gudvangatunnelen", road: "E16" }, { name: "Flenjatunnelen", road: "E16" }, LAERDAL] },
      { pass: "Vikafjellet", road: "Rv13" },
    ],
  },
];

/** The route between two places, in either direction. */
export function routeBetween(from: Place, to: Place): TripRoute | null {
  const has = (end: Place[], p: Place) => end.some((e) => e.id === p.id);
  return TRIP_ROUTES.find(({ ends: [a, b] }) => (has(a, from) && has(b, to)) || (has(b, from) && has(a, to))) ?? null;
}

/** The roads on a route's ways, tunnels' roads included, each once. */
export const roadsOn = (r: TripRoute): string[] => [...new Set(r.ways.flatMap((w) => [w.road, ...(w.tunnels ?? []).map((t) => t.road)]))];

/**
 * Is a point near enough to lie on a trip between two places? An ellipse with the places as its
 * foci: going there by way of the point may be at most 35% plus 30 km longer than straight across.
 */
export function onTheWay(from: LatLon, to: LatLon, p: LatLon): boolean {
  return distanceKm(from, p) + distanceKm(p, to) <= 1.35 * distanceKm(from, to) + 30;
}
