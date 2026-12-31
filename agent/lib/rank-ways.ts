// Which way over the mountains to take: ranks the ways of a route by road status first, then by
// Statens vegvesen's own risk of a closure and of convoy driving. Used by the route pages and by
// trip_check. It knows nothing about driving times, and it never says a road is safe.
// Pure: no package imports, no clock of its own.

/** Statens vegvesen's risk covers this many hours ahead. */
export const RISK_HOURS = 6;
/** Two risks closer than this, in percentage points, count as about equal. */
export const EQUAL_POINTS = 5;

export interface RankWay {
  /** The state of the pass, or null on a way with no pass, only tunnels. */
  state: string | null;
  /** Statens vegvesen's risk in percent over the next hours, where it gives one. */
  risk: { closure?: number; convoy?: number } | null;
  /** Statens vegvesen says the pass may close or get convoy driving. It can say so without a number. */
  possibly?: "closed" | "convoy";
  /** Every tunnel on the way, with state "unknown" where we have none. */
  tunnels: { name: string; state: string }[];
  /** A pass or tunnel on the way with a published closure that starts before or during the trip. */
  closesSoon?: string;
}

export type WayReason =
  /** The way's status, tunnels included. */
  | { code: "status"; state: string }
  | { code: "tunnel_closed" | "tunnel_unknown" | "planned_closure"; name: string }
  | { code: "possibly"; state: "closed" | "convoy" }
  | { code: "no_risk" };

export interface RankedWay {
  /** Index into the ways given. */
  index: number;
  /** The state the way was ranked by: a closed tunnel closes it, an unknown one makes it unknown. */
  state: string;
  usable: boolean;
  risk: { closure: number; convoy?: number } | null;
  /** Statens vegvesen's warning that it may close or get convoy driving, where there is no number for it. */
  possibly?: "closed" | "convoy";
  reasons: WayReason[];
}

/**
 * Why there is a pick, or why there isn't.
 * Pick: `only` (the one way that isn't closed), `status` (a better status than the rest), `risk`
 * (the lowest risk among ways with the same status).
 * No pick: `equal`, `mixed` (better on one count, worse on another), `no_risk` (the way with the
 * best status, or the ways that share it, have no risk to compare), `all_closed`, `unknown`, `later` (leaving after the risk's hours).
 */
export type PickBasis = "only" | "status" | "risk";
export type NoPickBasis = "equal" | "mixed" | "no_risk" | "all_closed" | "unknown" | "later";

export interface Ranking {
  /** Best first, as positions in the ways given. */
  order: number[];
  ways: RankedWay[];
  pick: number | null;
  basis: PickBasis | NoPickBasis;
  /** The ways the basis is about: the pick, or the ones that are equal, mixed or have no risk to compare. */
  about: number[];
  /** Is any way's status unknown? Then a pick is only among the ways we have a status for. */
  someUnknown: boolean;
  /** Does a way with the same status as the pick lack a risk? Then "lowest" is only among those with one. */
  someWithoutRisk: boolean;
  /** Is a way behind the pick only because of a published closure during the trip? Then the pick's status isn't the best one right now. */
  someClosing: boolean;
}

const CLOSED = new Set(["closed", "winter_closed"]);
/** Open, then open with a warning, convoy driving, closed at times or closing during the trip, unknown, closed. */
const GROUP: Record<string, number> = { open: 0, caution: 1, convoy: 2, intermittent_closures: 3, unknown: 4, closed: 5, winter_closed: 5 };
const SOON = 3;
const known = (s: string) => (s in GROUP ? s : "unknown");

/** A way's status with its tunnels: closed if anything on it is closed, unknown if any part is, else its worst part. */
export function wayState(way: Pick<RankWay, "state" | "tunnels">): string {
  const states = [...(way.state == null ? [] : [known(way.state)]), ...way.tunnels.map((t) => known(t.state))];
  if (!states.length) return "unknown";
  return states.find((s) => CLOSED.has(s)) ?? (states.includes("unknown") ? "unknown" : states.reduce((a, b) => (GROUP[b] > GROUP[a] ? b : a)));
}

/** `departure` later than the risk's hours: the order is by status now, and there is no pick. */
export function rankWays(ways: RankWay[], opts: { now?: number; departure?: number } = {}): Ranking {
  const later = opts.departure != null && opts.now != null && opts.departure - opts.now > RISK_HOURS * 3600_000;
  const rows = ways.map((w, index) => {
    const state = wayState(w);
    const usable = !CLOSED.has(state) && state !== "unknown";
    const risk = !later && w.risk?.closure != null ? { closure: w.risk.closure, ...(w.risk.convoy != null ? { convoy: w.risk.convoy } : {}) } : null;
    const possibly = !later && usable && !risk ? w.possibly : undefined;
    const reasons: WayReason[] = [
      { code: "status", state },
      ...w.tunnels.filter((t) => CLOSED.has(t.state)).map((t) => ({ code: "tunnel_closed" as const, name: t.name })),
      ...w.tunnels.filter((t) => known(t.state) === "unknown").map((t) => ({ code: "tunnel_unknown" as const, name: t.name })),
      ...(w.closesSoon && usable ? [{ code: "planned_closure" as const, name: w.closesSoon }] : []),
      ...(possibly ? [{ code: "possibly" as const, state: possibly }] : []),
      ...(!risk && usable && !later ? [{ code: "no_risk" as const }] : []),
    ];
    const group = usable && w.closesSoon ? Math.max(SOON, GROUP[state]) : GROUP[state];
    return { index, state, usable, risk, ...(possibly ? { possibly } : {}), reasons, group };
  });
  // Missing numbers sort after known ones; the order given breaks a tie, so the list never jumps about.
  rows.sort((a, b) => a.group - b.group || (a.risk?.closure ?? 101) - (b.risk?.closure ?? 101) || (a.risk?.convoy ?? 101) - (b.risk?.convoy ?? 101) || a.index - b.index);

  const usable = rows.filter((r) => r.usable);
  const top = usable[0];
  const peers = top ? usable.filter((r) => r.group === top.group) : [];
  const someUnknown = rows.some((r) => r.state === "unknown");
  const done = (pick: number | null, basis: Ranking["basis"], about: number[]): Ranking => ({
    order: rows.map((r) => r.index),
    ways: rows.map(({ group: _group, ...r }) => r),
    pick,
    basis,
    about,
    someUnknown,
    someWithoutRisk: peers.some((r) => !r.risk),
    someClosing: !!top && usable.some((r) => GROUP[r.state] < r.group && GROUP[r.state] < GROUP[top.state]),
  });

  if (!top) return done(null, someUnknown ? "unknown" : "all_closed", rows.filter((r) => r.state === "unknown").map((r) => r.index));
  if (later) return done(null, "later", usable.map((r) => r.index));
  if (usable.length === 1) return done(top.index, "only", [top.index]);

  const a = top.risk;
  /** Clearly lower risk than the top way on one count, and not clearly higher on closure. */
  const beats = (r: (typeof rows)[number]) =>
    !!a && !!r.risk && (a.closure - r.risk.closure >= EQUAL_POINTS || (r.risk.closure - a.closure < EQUAL_POINTS && a.convoy != null && r.risk.convoy != null && a.convoy - r.risk.convoy >= EQUAL_POINTS));
  const near = (r: (typeof rows)[number]) =>
    !!a && !!r.risk && Math.abs(r.risk.closure - a.closure) < EQUAL_POINTS && (a.convoy == null || r.risk.convoy == null || Math.abs(r.risk.convoy - a.convoy) < EQUAL_POINTS);
  // Only roads that are open, with or without a warning, are weighed against a better status: a lower
  // forecast doesn't make up for convoy driving or closures that are there now.
  const rival = usable.find((r) => r !== top && (r.group === top.group || r.group <= 1) && beats(r));
  if (rival) return done(null, "mixed", [top.index, rival.index]);
  // A better status with no risk known isn't a pick over another open road: the risk could be high.
  const others = usable.filter((r) => r !== top && r.group <= 1);
  if (!a && (others.some((r) => r.risk) || (top.possibly && others.length))) return done(null, "no_risk", [top, ...others].map((r) => r.index));
  if (peers.length === 1) return done(top.index, "status", [top.index]);
  if (peers.filter((r) => r.risk).length < 2) return done(null, "no_risk", peers.map((r) => r.index));
  const equal = peers.filter((r) => r === top || near(r));
  if (equal.length > 1) return done(null, "equal", equal.map((r) => r.index));
  return done(top.index, "risk", [top.index]);
}
