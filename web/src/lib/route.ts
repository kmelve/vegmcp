// A route page's data: for each way over the mountains, the same tools a pass page and an
// assistant use (status, crossing windows, climb), plus fast chargers near the pass from NOBIL
// and what the pass has been through since our log began. Every part has its own timeout and
// the page leaves out what doesn't answer.
import { callTool } from "./live";
import { itemFrom, loadItem } from "./board";
import { crossingFor, type CrossPick } from "./crossing";
import { climbFor, hasClimb } from "./profile";
import { listItems, winterSummaries, type RoadItem, type WinterSummary } from "./roads";
import { fastChargersNear, type Charger } from "../../../agent/lib/nobil";
import { PASSES } from "../../../agent/lib/passes";
import type { Route } from "../content/routes";

export const CHARGER_RADIUS_KM = 40;
const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL;

export interface RouteCrossing {
  pass: string;
  road: string;
  /** The pass page's slug, when our log has the pass. */
  slug: string | null;
  state: string;
  risk: { hours: number; closure?: number; convoy?: number } | null;
  best: CrossPick | null;
  highestM: number | null;
  chargers: Charger[] | null;
  winter: WinterSummary | null;
  tunnel: { name: string; road: string; state: string } | null;
}

/** Statens vegvesen's risk for one pass out of a mountain_pass_status answer. */
export function riskFrom(data: unknown, name: string, road: string): RouteCrossing["risk"] {
  const rows = (data as { passes?: { name?: string; road?: string; forecast?: { hours?: number; closureRiskPercent?: number; convoyRiskPercent?: number } }[] } | null)?.passes;
  if (!Array.isArray(rows)) return null;
  const plain = (n: unknown) => String(n ?? "").replace(/ \(.*\)$/, "").toLowerCase();
  const f = (rows.find((r) => plain(r.name) === name.toLowerCase() && r.road === road) ?? rows.find((r) => plain(r.name) === name.toLowerCase()))?.forecast;
  if (!f || (f.closureRiskPercent == null && f.convoyRiskPercent == null)) return null;
  return { hours: f.hours ?? 6, ...(f.closureRiskPercent != null ? { closure: f.closureRiskPercent } : {}), ...(f.convoyRiskPercent != null ? { convoy: f.convoyRiskPercent } : {}) };
}

/** Where to look for chargers: where our log placed the pass, else the curated midpoint. */
function placeOf(name: string, road: string, item?: RoadItem): { lat: number; lon: number } | null {
  if (item?.lat != null && item.lon != null) return { lat: item.lat, lon: item.lon };
  const c = PASSES.find((p) => p.name.toLowerCase() === name.toLowerCase() && p.road === road);
  return c ? c.point : null;
}

// Made-up chargers for the layout check, with a long name, so the section is checked at its widest.
export function fixtureChargers(): Charger[] {
  return [
    { id: "fx-c1", name: "Testladestasjon ved fjellstua med et veldig langt navn for layoutsjekken", place: "Testkommune", lat: 60, lon: 8, points: 12, fastPoints: 8, maxKw: 300, open24h: true, km: 6.4 },
    { id: "fx-c2", name: "Testlader sentrum", place: "Lang-Testkommunenavnforlayoutsjekken", lat: 60, lon: 8, points: 4, fastPoints: 2, maxKw: 50, open24h: null, km: 31.2 },
  ];
}

export async function loadRoute(route: Route): Promise<{ crossings: RouteCrossing[]; readAt: string }> {
  const [items, tunnelItems] = await Promise.all([listItems("pass"), listItems("tunnel")]);
  const itemOf = (name: string, road: string) => items.find((i) => i.name.toLowerCase() === name.toLowerCase() && i.road === road) ?? items.find((i) => i.name.toLowerCase() === name.toLowerCase());
  const known = route.crossings.map((c) => itemOf(c.pass, c.road)).filter((i): i is RoadItem => !!i);
  const tunnels = [...new Map(route.crossings.filter((c) => c.tunnel).map((c) => [c.tunnel!.name, c.tunnel!])).values()];
  const [winter, tunnelStates, ...rows] = await Promise.all([
    winterSummaries("pass", known.map((i) => i.itemId)),
    // The live read, else the state our log has for the tunnel.
    Promise.all(tunnels.map(async (t) => [t.name, (await loadItem("tunnel", t.name, t.road))?.state ?? tunnelItems.find((i) => i.name === t.name)?.state ?? null] as const)),
    ...route.crossings.map(async (c) => {
      const item = itemOf(c.pass, c.road);
      const place = placeOf(c.pass, c.road, item);
      const [status, crossing, climb, chargers] = await Promise.all([
        callTool("mountain_pass_status", { pass: c.pass }, 3000),
        crossingFor(c.pass),
        climbFor(c.pass),
        FIXTURES ? Promise.resolve(fixtureChargers()) : place ? fastChargersNear(place, CHARGER_RADIUS_KM) : Promise.resolve(null),
      ]);
      return { c, item, status, crossing, climb, chargers };
    }),
  ]);
  const tunnelState = new Map(tunnelStates);
  const crossings = rows.map(({ c, item, status, crossing, climb, chargers }): RouteCrossing => {
    const live = itemFrom(status, "pass", c.pass, c.road);
    const ts = c.tunnel ? tunnelState.get(c.tunnel.name) : null;
    return {
      pass: c.pass,
      road: c.road,
      slug: item?.slug ?? null,
      state: live?.state ?? item?.state ?? "unknown",
      risk: riskFrom(status, c.pass, c.road),
      best: crossing?.best[0] ?? null,
      highestM: hasClimb(climb) ? climb.profile.highestM : null,
      chargers,
      winter: item ? winter.get(item.itemId) ?? null : null,
      tunnel: c.tunnel && ts ? { ...c.tunnel, state: ts } : null,
    };
  });
  return { crossings, readAt: new Date().toISOString() };
}
