// A route page's data: for each way over the mountains, the same tools a pass page and an
// assistant use (status, crossing windows, climb), plus fast chargers near the pass from NOBIL
// and what the pass has been through since our log began. Every part has its own timeout and
// the page says which parts didn't answer. rankCrossings puts the ways in order with the same
// ranking trip_check uses (agent/lib/rank-ways.ts).
import { callTool } from "./live";
import { itemFrom, loadItem, type LiveItem } from "./board";
import { crossingFor, type CrossPick } from "./crossing";
import { climbFor, hasClimb } from "./profile";
import { listItems, winterSummaries, type RoadItem, type WinterSummary } from "./roads";
import { chargersFor, type Charger } from "./chargers";
import { worstState, type Route, type RouteLang } from "../content/routes";
import { rankWays, type Ranking } from "../../../agent/lib/rank-ways";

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
  /** Statens vegvesen's warning that the pass may close or get convoy driving, which can come without a number. */
  possibly?: "closed" | "convoy";
  /** The messages behind a warning on the pass or its tunnels. */
  notices?: string[];
  best: CrossPick | null;
  highestM: number | null;
  chargers: Charger[] | null;
  winter: WinterSummary | null;
  /** The tunnels on the way that we have a state for, with their page's slug when our log has them. */
  tunnels: { name: string; road: string; state: string; slug: string | null; fromLog: boolean }[];
  /** Tunnels on the way we have no state for at all. */
  tunnelsMissing: string[];
  /** Published closures of the pass or a tunnel that start within the next TRIP_HOURS hours. */
  planned: { name: string; from: string }[];
  /** When a live status didn't answer: when our log last saw the state shown (state is then the log's). */
  fromLog: string | null;
  /** What the way would show but couldn't load just now, so the page says so instead of leaving it out. */
  missing: { best: boolean; highest: boolean; chargers: boolean };
}

/** A planned closure this near counts against a way: about the length of the drive, as trip_check assumes. */
const TRIP_HOURS = 8;

const plannedFrom = (name: string, live: LiveItem | null | undefined, now: number) =>
  live?.next && ["closed", "winter_closed"].includes(live.next.effect) && Date.parse(live.next.from) - now <= TRIP_HOURS * 3600_000 ? [{ name, from: live.next.from }] : [];

/** The ways in order, best first. A status that only our log has counts as unknown, so an old read never picks a way. */
export function rankCrossings(crossings: Pick<RouteCrossing, "pass" | "state" | "risk" | "possibly" | "notices" | "tunnels" | "tunnelsMissing" | "planned" | "fromLog">[]): Ranking {
  return rankWays(
    crossings.map((x) => ({
      state: x.pass ? (x.fromLog ? "unknown" : x.state) : null,
      risk: x.risk,
      ...(x.possibly ? { possibly: x.possibly } : {}),
      ...(x.notices ? { notices: x.notices } : {}),
      tunnels: [...x.tunnels.map((t) => ({ name: t.name, state: t.fromLog ? "unknown" : t.state })), ...x.tunnelsMissing.map((name) => ({ name, state: "unknown" }))],
      ...(x.planned.length ? { closesSoon: x.planned[0].name } : {}),
    })),
  );
}

// Made-up live answers for the layout check (VEGMCP_WEB_FIXTURES=1 and no DATABASE_URL): the
// fixture rows' states with a risk, so the pick and the risk lines are drawn, and a planned
// closure on Hemsedalsfjellet. Kvikne has no live answer, so the page also shows a logged status.
const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL;
const FIXTURE_RISK: Record<string, [number, number]> = { Filefjell: [1, 3], Hardangervidda: [35, 60], Hemsedalsfjellet: [12, 40], Dovrefjell: [4, 10], Vikafjellet: [2, 15] };
function fixtureStatus(i: RoadItem | undefined): unknown {
  if (!i || i.name === "Kvikne") return null;
  const risk = FIXTURE_RISK[i.name];
  return {
    passes: [{
      name: i.name, road: i.road, state: i.state,
      ...(risk ? { forecast: { hours: 6, closureRiskPercent: risk[0], convoyRiskPercent: risk[1] } } : {}),
      ...(i.name === "Hemsedalsfjellet" ? { nextClosure: { effect: "closed", from: new Date(Date.now() + 3 * 3600_000).toISOString() } } : {}),
    }],
  };
}

type Forecast = { hours?: number; closureRiskPercent?: number; convoyRiskPercent?: number; possibly?: "closed" | "convoy" };
function forecastFrom(data: unknown, name: string, road: string): Forecast | undefined {
  const rows = (data as { passes?: { name?: string; road?: string; forecast?: Forecast }[] } | null)?.passes;
  if (!Array.isArray(rows)) return undefined;
  const plain = (n: unknown) => String(n ?? "").replace(/ \(.*\)$/, "").toLowerCase();
  return (rows.find((r) => plain(r.name) === name.toLowerCase() && r.road === road) ?? rows.find((r) => plain(r.name) === name.toLowerCase()))?.forecast;
}

/** Statens vegvesen's risk for one pass out of a mountain_pass_status answer. */
export function riskFrom(data: unknown, name: string, road: string): RouteCrossing["risk"] {
  const f = forecastFrom(data, name, road);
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
    Promise.all(
      tunnels.map(async (t) => {
        const logged = tunnelOf(t.name, t.road);
        const live: LiveItem | null = FIXTURES ? (logged ? { state: logged.state } : null) : await loadItem("tunnel", t.name, t.road);
        return [t.name, { live, state: live?.state ?? logged?.state ?? null, seenAt: live ? null : logged?.seenAt ?? null }] as const;
      }),
    ),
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
        FIXTURES ? fixtureStatus(item) : callTool("mountain_pass_status", { pass }, 3000),
        crossingFor(pass),
        climbP,
        climbP.then((cl) => chargersFor(pass, c.road, item, hasClimb(cl) ? [cl.profile.start, cl.profile.end] : null)),
      ]);
      return { c, item, status, crossing, climb, chargers: search?.chargers ?? null, chargersTried: true };
    }),
  ]);
  const tunnelState = new Map(tunnelStates);
  const now = Date.now();
  const crossings = rows.map(({ c, item, status, crossing, climb, chargers, chargersTried }): RouteCrossing => {
    const ways = (c.tunnels ?? []).flatMap((t) => {
      const s = tunnelState.get(t.name);
      return s?.state ? [{ ...t, state: s.state, slug: tunnelOf(t.name, t.road)?.slug ?? null, fromLog: !s.live }] : [];
    });
    const tunnelsMissing = (c.tunnels ?? []).filter((t) => !tunnelState.get(t.name)?.state).map((t) => t.name);
    // On a way that is only tunnels, the oldest logged read among them is how old the way's status is.
    const tunnelsSeen = (c.tunnels ?? []).flatMap((t) => tunnelState.get(t.name)?.seenAt ?? []).sort()[0] ?? null;
    const live = c.pass ? itemFrom(status, "pass", c.pass, c.road) : null;
    return {
      pass: c.pass ?? null,
      road: c.road,
      label: c.label ?? null,
      slug: item?.slug ?? null,
      state: c.pass ? live?.state ?? item?.state ?? "unknown" : !tunnelsMissing.length ? worstState(ways.map((t) => t.state)) : worstState([...ways.map((t) => t.state), "unknown"]),
      risk: c.pass ? riskFrom(status, c.pass, c.road) : null,
      possibly: c.pass ? forecastFrom(status, c.pass, c.road)?.possibly : undefined,
      notices: [live, ...(c.tunnels ?? []).map((t) => tunnelState.get(t.name)?.live)].flatMap((x) => x?.notices ?? []),
      best: crossing?.best[0] ?? null,
      highestM: hasClimb(climb) ? climb.profile.highestM : null,
      chargers,
      winter: item ? winter.get(item.itemId) ?? null : null,
      tunnels: ways,
      tunnelsMissing,
      planned: [...(c.pass ? plannedFrom(c.pass, live, now) : []), ...(c.tunnels ?? []).flatMap((t) => plannedFrom(t.name, tunnelState.get(t.name)?.live, now))],
      fromLog: c.pass ? (!live && item ? item.seenAt : null) : tunnelsSeen,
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
