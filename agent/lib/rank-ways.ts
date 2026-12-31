// Which way over the mountains to take. Roads that are open come first, with or without a warning,
// and among them the lowest risk of a closure and of convoy driving by Statens vegvesen's own
// numbers. Used by the route pages and by trip_check. It knows nothing about driving times, and it
// never says a road is safe. Pure: no package imports, no clock of its own.
import { causeOf } from "./closures";

/** Statens vegvesen's risk covers this many hours ahead. */
export const RISK_HOURS = 6;
/** Two risks closer than this, in percentage points, count as about equal. */
export const EQUAL_POINTS = 5;
/** The same on the combined score, where a closure counts double. */
const EQUAL_SCORE = 2 * EQUAL_POINTS;
/** What a warning on an open road adds to its score: more when it is about something that closes roads. */
const NOTICE = 5;
const SERIOUS_NOTICE = 10;
const SERIOUS = new Set(["weather", "slide", "accident", "vehicle"]);

export interface RankWay {
  /** The state of the pass, or null on a way with no pass, only tunnels. */
  state: string | null;
  /** Statens vegvesen's risk in percent over the next hours, where it gives one. */
  risk: { closure?: number; convoy?: number } | null;
  /** Statens vegvesen says the pass may close or get convoy driving. It can say so without a number. */
  possibly?: "closed" | "convoy";
  /** Every tunnel on the way, with state "unknown" where we have none. */
  tunnels: { name: string; state: string }[];
  /** The messages behind a warning on the way, tunnels included, in Statens vegvesen's words. */
  notices?: string[];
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
 * (the lowest risk among the open ways, or among ways with the same trouble).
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

/** Open and open with a warning are one tier: the risk tells them apart, not the word. */
/** Sorts after every score there can be. */
const UNRATED = 1000;
const tierOf = (state: string) => (state === "caution" ? GROUP.open : GROUP[state]);
const noticePoints = (notices: string[] = []) => (notices.some((n) => SERIOUS.has(causeOf(n).cause)) ? SERIOUS_NOTICE : NOTICE);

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
    const tier = usable && w.closesSoon ? Math.max(SOON, GROUP[state]) : tierOf(state);
    const notice = state === "caution" ? noticePoints(w.notices) : 0;
    // Without both numbers there is no score: a missing one must never make a road look better.
    const points = risk?.convoy != null ? 2 * risk.closure + risk.convoy + notice : null;
    return { index, state, usable, risk, ...(possibly ? { possibly } : {}), reasons, tier, points: points as number | null, notice };
  });
  // Missing numbers sort after known ones; the order given breaks a tie, so the list never jumps about.
  rows.sort((a, b) => a.tier - b.tier || (a.points ?? UNRATED) - (b.points ?? UNRATED) || a.notice - b.notice || a.index - b.index);

  const usable = rows.filter((r) => r.usable);
  const top = usable[0];
  const peers = top ? usable.filter((r) => r.tier === top.tier) : [];
  const someUnknown = rows.some((r) => r.state === "unknown");
  const done = (pick: number | null, basis: Ranking["basis"], about: number[]): Ranking => ({
    order: rows.map((r) => r.index),
    ways: rows.map(({ tier: _tier, points: _points, notice: _notice, ...r }) => r),
    pick,
    basis,
    about,
    someUnknown,
    someWithoutRisk: peers.some((r) => !r.risk),
    someClosing: !!top && usable.some((r) => tierOf(r.state) < r.tier && tierOf(r.state) <= tierOf(top.state)),
  });

  if (!top) return done(null, someUnknown ? "unknown" : "all_closed", rows.filter((r) => r.state === "unknown").map((r) => r.index));
  if (later) return done(null, "later", usable.map((r) => r.index));
  if (usable.length === 1) return done(top.index, "only", [top.index]);
  // The rest have convoy driving or closures now, which a low forecast doesn't make up for.
  if (peers.length === 1) return done(top.index, "status", [top.index]);
  const rated = peers.filter((r) => r.points != null);
  if (rated.length < 2) return done(null, "no_risk", peers.map((r) => r.index));
  // Fewer points, but clearly more likely to close than another: that choice is the driver's.
  const rival = rated.find((r) => top.risk!.closure - r.risk!.closure >= EQUAL_POINTS);
  if (rival) return done(null, "mixed", [top.index, rival.index]);
  const near = (r: (typeof rows)[number]) =>
    r.points! - top.points! < EQUAL_SCORE || (Math.abs(r.risk!.closure - top.risk!.closure) < EQUAL_POINTS && Math.abs(r.risk!.convoy! - top.risk!.convoy!) < EQUAL_POINTS);
  const equal = rated.filter((r) => r === top || near(r));
  if (equal.length > 1) return done(null, "equal", equal.map((r) => r.index));
  return done(top.index, "risk", [top.index]);
}
