// A route page's data: for each way over the mountains, the same tools a pass page and an
// assistant use (status, crossing windows, climb), plus fast chargers near the pass from NOBIL
// and what the pass has been through since our log began. Every part has its own timeout and
// the page leaves out what doesn't answer.
import { callTool } from "./live";
import { itemFrom, loadItem } from "./board";
import { crossingFor, type CrossPick } from "./crossing";
import { climbFor, hasClimb } from "./profile";
import { listItems, winterSummaries, type RoadItem, type WinterSummary } from "./roads";
import { chargersFor, type Charger } from "./chargers";
import { worstState, type Route, type RouteLang } from "../content/routes";

export { CHARGER_RADIUS_KM } from "./chargers";

export interface RouteCrossing {
  /** The pass, or null on a way with no pass, only tunnels. */
  pass: string | null;
  road: string;
  /** What a way with no pass is called after its road number. */
  label: Record<RouteLang, string> | null;
  /** The pass page's slug, when our log has the pass. */
  slug: string | null;
  /** The pass's state; on a way with no pass, the worst of its tunnels. */
  state: string;
  risk: { hours: number; closure?: number; convoy?: number } | null;
  best: CrossPick | null;
  highestM: number | null;
  chargers: Charger[] | null;
  winter: WinterSummary | null;
  /** The tunnels on the way that we have a state for, with their page's slug when our log has them. */
  tunnels: { name: string; road: string; state: string; slug: string | null }[];
  /** When the pass's live status didn't answer: when our log last saw the state shown (state is then the log's). */
  fromLog: string | null;
  /** What the way would show but couldn't load just now, so the page says so instead of leaving it out. */
  missing: { best: boolean; highest: boolean; chargers: boolean };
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

export async function loadRoute(route: Route): Promise<{ crossings: RouteCrossing[]; readAt: string }> {
  const [items, tunnelItems] = await Promise.all([listItems("pass"), listItems("tunnel")]);
  const findIn = (list: RoadItem[], name: string, road: string) =>
    list.find((i) => i.name.toLowerCase() === name.toLowerCase() && i.road === road) ?? list.find((i) => i.name.toLowerCase() === name.toLowerCase());
  const itemOf = (name: string, road: string) => findIn(items, name, road);
  const tunnelOf = (name: string, road: string) => findIn(tunnelItems, name, road);
  const known = route.crossings.flatMap((c) => (c.pass ? [itemOf(c.pass, c.road)] : [])).filter((i): i is RoadItem => !!i);
  const tunnels = [...new Map(route.crossings.flatMap((c) => c.tunnels ?? []).map((t) => [t.name, t])).values()];
  const [winter, tunnelStates, ...rows] = await Promise.all([
    winterSummaries("pass", known.map((i) => i.itemId)),
    // The live read, else the state our log has for the tunnel.
    Promise.all(tunnels.map(async (t) => [t.name, (await loadItem("tunnel", t.name, t.road))?.state ?? tunnelOf(t.name, t.road)?.state ?? null] as const)),
    ...route.crossings.map(async (c) => {
      if (!c.pass) {
        // A way with no pass: chargers around the first tunnel we have a place for.
        const at = (c.tunnels ?? []).map((t) => tunnelOf(t.name, t.road)).find((i) => i?.lat != null && i.lon != null) ?? null;
        const search = at ? await chargersFor(at.name, at.road, at) : null;
        return { c, item: undefined, status: null, crossing: null, climb: null, chargers: search?.chargers ?? null, chargersTried: !!at };
      }
      const pass = c.pass;
      const item = itemOf(pass, c.road);
      // Chargers wait for the climb profile, since it says where the pass starts and ends.
      const climbP = climbFor(pass);
      const [status, crossing, climb, search] = await Promise.all([
        callTool("mountain_pass_status", { pass }, 3000),
        crossingFor(pass),
        climbP,
        climbP.then((cl) => chargersFor(pass, c.road, item, hasClimb(cl) ? [cl.profile.start, cl.profile.end] : null)),
      ]);
      return { c, item, status, crossing, climb, chargers: search?.chargers ?? null, chargersTried: true };
    }),
  ]);
  const tunnelState = new Map(tunnelStates);
  const crossings = rows.map(({ c, item, status, crossing, climb, chargers, chargersTried }): RouteCrossing => {
    const ways = (c.tunnels ?? []).flatMap((t) => {
      const state = tunnelState.get(t.name);
      return state ? [{ ...t, state, slug: tunnelOf(t.name, t.road)?.slug ?? null }] : [];
    });
    const live = c.pass ? itemFrom(status, "pass", c.pass, c.road) : null;
    return {
      pass: c.pass ?? null,
      road: c.road,
      label: c.label ?? null,
      slug: item?.slug ?? null,
      state: c.pass ? live?.state ?? item?.state ?? "unknown" : ways.length === (c.tunnels ?? []).length ? worstState(ways.map((t) => t.state)) : worstState([...ways.map((t) => t.state), "unknown"]),
      risk: c.pass ? riskFrom(status, c.pass, c.road) : null,
      best: crossing?.best[0] ?? null,
      highestM: hasClimb(climb) ? climb.profile.highestM : null,
      chargers,
      winter: item ? winter.get(item.itemId) ?? null : null,
      tunnels: ways,
      fromLog: c.pass && !live && item ? item.seenAt : null,
      missing: {
        best: !!c.pass && !crossing,
        // A pass we can't measure (no road line, no ends) says so on its own page; here only a failed read counts.
        highest: !!c.pass && !hasClimb(climb) && (!climb || climb.gap === "unavailable"),
        chargers: chargersTried && chargers == null,
      },
    };
  });
  return { crossings, readAt: new Date().toISOString() };
}
