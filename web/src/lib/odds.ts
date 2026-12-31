// Closure odds on pass pages (layouts/Road.astro): the chance a pass is open when you get there.
// Two answers, each said with what it rests on, because our log is young (it began on 11 December
// 2026) and the numbers are rough:
// - Within Statens vegvesen's forecast (the next 6 hours): their own chance of closure and convoy
//   driving, and how often a pass actually closed within 6 hours when they gave a chance in the
//   same band. That track record is counted over every pass, from the hourly forecast_samples
//   (agent/lib/history.ts) against the state_periods view, and only for samples at least 6 hours old.
// - Further ahead: how much of the time this pass has been open, in convoy and closed since our
//   log first saw it. A gap in the log (the database was paused on 23 to 24 December 2026) counts
//   as the state before it.
import { db } from "./roads";

export type Band = 0 | 1 | 2 | 3;
/** The bands of Statens vegvesen's closure risk the track record is counted in, in percent. */
export const BANDS: [number, number][] = [[0, 9], [10, 29], [30, 59], [60, 100]];
export const bandOf = (pct: number): Band => (pct < 10 ? 0 : pct < 30 ? 1 : pct < 60 ? 2 : 3);

/** How often a pass closed within 6 hours when Statens vegvesen's closure risk was in a band. */
export interface TrackRow { band: Band; hours: number; closed: number }
/** Share of logged time in each state for one pass. */
export interface TimeShare { open: number; convoy: number; closed: number; hours: number; since: string }

export interface Odds {
  /** Statens vegvesen's risk now, if they publish one for this pass. */
  risk: { hours: number; closure?: number; convoy?: number } | null;
  /** Whether the live read answered, so a missing risk means they publish none rather than that we couldn't ask. */
  read: boolean;
  /** Our count for the band their closure risk is in now; null with no risk or too few hours. */
  track: TrackRow | null;
  /** This pass since our log began; null with less than a day logged. */
  share: TimeShare | null;
}

/** Fewer logged hours than this in a band, and we don't give its track record. */
export const MIN_TRACK_HOURS = 24;
/** Less logged time than this for a pass, and we don't give its share. */
export const MIN_SHARE_HOURS = 24;

/** The chance the pass doesn't close within the forecast, by Statens vegvesen's number. */
export const openChance = (risk: Odds["risk"]) => (risk?.closure == null ? null : Math.max(0, 100 - risk.closure));
export const pctOf = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** Open, convoy and closed shares from summed hours per state. Caution counts as open; intermittent closures as closed. */
export function shareFrom(hoursByState: Record<string, number>, since: string): TimeShare | null {
  let open = 0, convoy = 0, closed = 0;
  for (const [state, h] of Object.entries(hoursByState)) {
    if (state === "open" || state === "caution") open += h;
    else if (state === "convoy") convoy += h;
    else if (state === "closed" || state === "winter_closed" || state === "intermittent_closures") closed += h;
  }
  const hours = open + convoy + closed;
  if (hours < MIN_SHARE_HOURS) return null;
  return { open: pctOf(open, hours), convoy: pctOf(convoy, hours), closed: pctOf(closed, hours), hours: Math.round(hours), since };
}

/** The track record for the band a closure risk is in, if we have enough hours in it. */
export function trackFor(rows: TrackRow[], closure: number | undefined): TrackRow | null {
  if (closure == null) return null;
  const row = rows.find((r) => r.band === bandOf(closure));
  return row && row.hours >= MIN_TRACK_HOURS ? row : null;
}

const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL && process.env.VEGMCP_REVIEW_LIVE !== "1"; // REVIEW BRANCH ONLY
const TRACK_TTL_MS = 60 * 60_000;
const TRACK_TIMEOUT_MS = 2500;
let trackCache: { at: number; rows: TrackRow[] } | null = null;

/** The track record over every pass, kept for an hour in this function instance. Empty when the log can't be read. */
export async function trackRecord(): Promise<TrackRow[]> {
  if (FIXTURES) return [{ band: 0, hours: 9000, closed: 45 }, { band: 1, hours: 400, closed: 36 }, { band: 2, hours: 120, closed: 31 }, { band: 3, hours: 30, closed: 19 }];
  if (trackCache && Date.now() - trackCache.at < TRACK_TTL_MS) return trackCache.rows;
  const s = db();
  if (!s) return [];
  try {
    const query = s.unsafe<{ band: number; hours: string | number; closed: string | number }[]>(
      `with closings as materialized (
         select item_id, started_at from state_periods
          where kind = 'pass' and start_known and state in ('closed', 'intermittent_closures')
       )
       select band, count(*) as hours, count(*) filter (where hit) as closed from (
         select case when f.closure_risk < 10 then 0 when f.closure_risk < 30 then 1 when f.closure_risk < 60 then 2 else 3 end as band,
                exists (select 1 from closings c
                         where c.item_id = f.item_id and c.started_at > f.at and c.started_at <= f.at + interval '6 hours') as hit
           from forecast_samples f
          where f.closure_risk is not null
            and f.state not in ('closed', 'winter_closed', 'intermittent_closures')
            and f.at < now() - interval '6 hours'
       ) x group by band`,
    );
    query.catch(() => {});
    // The page doesn't wait long for it: without an answer in time it leaves the track record out.
    const rows = await Promise.race([query, new Promise<null>((r) => setTimeout(() => r(null), TRACK_TIMEOUT_MS))]);
    if (!rows) return [];
    const out = rows.map((r) => ({ band: Number(r.band) as Band, hours: Number(r.hours), closed: Number(r.closed) }));
    trackCache = { at: Date.now(), rows: out };
    return out;
  } catch (err) {
    console.error("closure odds: couldn't read forecast_samples", err instanceof Error ? err.message : err);
    return [];
  }
}

/** One pass's share of logged time in each state. Null when the log can't be read or is under a day old for it. */
export async function timeShare(itemId: string): Promise<TimeShare | null> {
  if (FIXTURES) return { open: 81, convoy: 14, closed: 5, hours: 336, since: new Date(Date.now() - 14 * 86_400_000).toISOString() };
  const s = db();
  if (!s) return null;
  try {
    const rows = await s.unsafe<{ state: string; hours: string | number; since: Date }[]>(
      `select state,
              sum(extract(epoch from coalesce(ended_at, now()) - started_at)) / 3600 as hours,
              min(min(started_at)) over () as since
         from state_periods
        where kind = 'pass' and item_id = $1 and state <> 'gone'
        group by state`,
      [itemId],
    );
    if (!rows.length) return null;
    return shareFrom(Object.fromEntries(rows.map((r) => [r.state, Number(r.hours)])), new Date(rows[0].since).toISOString());
  } catch (err) {
    console.error("closure odds: couldn't read state_periods", err instanceof Error ? err.message : err);
    return null;
  }
}

/** The odds from Statens vegvesen's risk now, the track record and the pass's share. */
export const oddsFrom = (risk: Odds["risk"], rows: TrackRow[], share: TimeShare | null, read = true): Odds => ({ risk, read, track: trackFor(rows, risk?.closure), share });

/** With fixtures, a made-up risk so the layout check draws the section at its longest. */
export const riskOrFixture = (risk: Odds["risk"]): Odds["risk"] => (FIXTURES && !risk ? { hours: 6, closure: 35, convoy: 60 } : risk);
