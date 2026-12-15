// Road status history: a change log in Postgres, so closure odds can be worked out over time.
//
// Every 15 minutes (agent/schedules/road-history.ts) we compare what the source shows now
// with the last state we stored, and write one row per change: a pass closing, opening,
// going to convoy, or its message text changing. Unchanged passes write nothing but a
// "last seen" time. Once an hour we also keep the DATEX 6-hour forecast for each pass,
// so we can later check how often a forecast came true.
//
// Times are when our check saw the change, so they are up to about 15 minutes late.
// The data is Statens vegvesen's (NLOD); stats built from it must credit them and say
// we processed it.

import { hashMessages } from "./changes";
import type { HistoryItem } from "./queries";

/** The little a writer needs from a Postgres client. Lets tests run on an in-memory Postgres. */
export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

export const SCHEMA = `
create table if not exists road_state (
  kind text not null,
  item_id text not null,
  name text not null,
  road text not null,
  state text not null,
  hash text not null,
  since timestamptz not null,
  seen_at timestamptz not null,
  primary key (kind, item_id)
);
alter table road_state add column if not exists lat double precision;
alter table road_state add column if not exists lon double precision;
create table if not exists road_events (
  id bigserial primary key,
  at timestamptz not null,
  kind text not null,
  item_id text not null,
  name text not null,
  road text not null,
  event text not null,
  from_state text,
  to_state text not null,
  text text,
  heavy_vehicles text,
  closure_risk smallint,
  convoy_risk smallint,
  possibly text,
  source text
);
create index if not exists road_events_item_at on road_events (kind, item_id, at);
create table if not exists forecast_samples (
  at timestamptz not null,
  item_id text not null,
  state text not null,
  hours smallint not null,
  closure_risk smallint,
  convoy_risk smallint,
  possibly text,
  primary key (item_id, at)
);
create or replace view state_periods as
select kind, item_id, name, road, to_state as state,
  at as started_at,
  event <> 'first_seen' as start_known,
  lead(at) over w as ended_at,
  lead(at) over w - at as duration
from road_events
where event in ('first_seen', 'status_changed', 'gone')
window w as (partition by kind, item_id order by at, id);
`;

export type EventKind = "first_seen" | "status_changed" | "messages_changed" | "gone";

export interface HistoryEvent {
  event: EventKind;
  item: Pick<HistoryItem, "kind" | "id" | "name" | "road" | "state"> & Partial<HistoryItem>;
  fromState: string | null;
}

export interface StoredState {
  kind: string;
  item_id: string;
  name: string;
  road: string;
  state: string;
  hash: string;
}

const key = (kind: string, id: string) => `${kind}:${id}`;
const MAX_TEXT = 2000;
/** If a list shrinks this much in one read, treat it as a failed read, not as passes going away. */
const GONE_GUARD = 0.75;

/** What changed between the stored state and what the source shows now. Pure, so it can be tested alone. */
export function diffHistory(stored: StoredState[], now: HistoryItem[], opts: { tunnelsRead: boolean }): HistoryEvent[] {
  const before = new Map(stored.map((s) => [key(s.kind, s.item_id), s]));
  const events: HistoryEvent[] = [];
  const seen = new Set<string>();
  for (const item of now) {
    const k = key(item.kind, item.id);
    seen.add(k);
    const old = before.get(k);
    if (!old) events.push({ event: "first_seen", item, fromState: null });
    else if (old.state !== item.state) events.push({ event: "status_changed", item, fromState: old.state });
    else if (old.hash !== hashMessages([item.text])) events.push({ event: "messages_changed", item, fromState: old.state });
  }
  for (const kind of ["pass", "tunnel"] as const) {
    if (kind === "tunnel" && !opts.tunnelsRead) continue; // tunnel page not read this time: nothing went away
    const had = stored.filter((s) => s.kind === kind);
    const has = now.filter((i) => i.kind === kind).length;
    if (!had.length || has < had.length * GONE_GUARD) continue;
    for (const s of had) {
      if (seen.has(key(s.kind, s.item_id))) continue;
      events.push({ event: "gone", item: { kind, id: s.item_id, name: s.name, road: s.road, state: "unknown" }, fromState: s.state });
    }
  }
  return events;
}

export interface RecordResult {
  events: number;
  byKind: Record<EventKind, number>;
  forecastSamples: number;
}

/**
 * Compare with the stored state, write the changes, and update the stored state, in one transaction.
 * The caller passes a Db bound to a single connection, so BEGIN and COMMIT apply to these statements.
 */
export async function recordHistory(
  db: Db,
  now: { items: HistoryItem[]; tunnelsRead: boolean },
  at: Date,
): Promise<RecordResult> {
  // One statement per call: the pooled connection runs them as prepared-free single statements.
  for (const stmt of SCHEMA.split(/;\s*\n/).map((x) => x.trim()).filter(Boolean)) await db.query(stmt);
  await db.query("begin");
  try {
    const stored = await db.query<StoredState>("select kind, item_id, name, road, state, hash from road_state");
    const events = diffHistory(stored, now.items, { tunnelsRead: now.tunnelsRead });
    const byKind: Record<EventKind, number> = { first_seen: 0, status_changed: 0, messages_changed: 0, gone: 0 };
    for (const e of events) {
      byKind[e.event]++;
      const f = e.item.forecast;
      await db.query(
        `insert into road_events (at, kind, item_id, name, road, event, from_state, to_state, text, heavy_vehicles, closure_risk, convoy_risk, possibly, source)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          at, e.item.kind, e.item.id, e.item.name, e.item.road, e.event, e.fromState, e.item.state,
          e.item.text?.slice(0, MAX_TEXT) ?? null, e.item.heavyVehicles ?? null,
          f?.closureRiskPercent ?? null, f?.convoyRiskPercent ?? null, f?.possibly ?? null, e.item.source ?? null,
        ],
      );
      if (e.event === "gone") await db.query("delete from road_state where kind = $1 and item_id = $2", [e.item.kind, e.item.id]);
    }
    const changedState = new Set(events.filter((e) => e.event !== "messages_changed").map((e) => key(e.item.kind, e.item.id)));
    for (const item of now.items) {
      // since only moves when the state changes (or the item is new), so it says how long the state has lasted.
      await db.query(
        `insert into road_state (kind, item_id, name, road, state, hash, since, seen_at, lat, lon)
         values ($1, $2, $3, $4, $5, $6, $7, $7, $9, $10)
         on conflict (kind, item_id) do update set
           name = excluded.name, road = excluded.road, state = excluded.state, hash = excluded.hash,
           since = case when $8 then excluded.since else road_state.since end,
           seen_at = excluded.seen_at,
           lat = coalesce(excluded.lat, road_state.lat), lon = coalesce(excluded.lon, road_state.lon)`,
        [
          item.kind, item.id, item.name, item.road, item.state, hashMessages([item.text]), at,
          changedState.has(key(item.kind, item.id)), item.lat ?? null, item.lon ?? null,
        ],
      );
    }
    // The forecast changes often, so it is sampled once an hour rather than logged on change.
    let forecastSamples = 0;
    if (at.getUTCMinutes() < 15) {
      for (const item of now.items) {
        const f = item.forecast;
        if (item.kind !== "pass" || !f) continue;
        await db.query(
          `insert into forecast_samples (at, item_id, state, hours, closure_risk, convoy_risk, possibly)
           values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing`,
          [at, item.id, item.state, f.hours, f.closureRiskPercent ?? null, f.convoyRiskPercent ?? null, f.possibly ?? null],
        );
        forecastSamples++;
      }
    }
    await db.query("commit");
    return { events: events.length, byKind, forecastSamples };
  } catch (e) {
    await db.query("rollback").catch(() => {});
    throw e;
  }
}

/** Read the source and log it to the database in DATABASE_URL. Does nothing when it isn't set. */
export async function runHistory(signal?: AbortSignal): Promise<RecordResult | null> {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  const { historyItems } = await import("./queries");
  const now = await historyItems(signal);
  if (!now) return null; // sample data
  const { default: postgres } = await import("postgres");
  const at = new Date();
  // Neon can drop a connection while its compute wakes up. The write is one transaction that rolls back,
  // so trying once more on a fresh connection is safe.
  return withRetry(async () => {
    // One connection, so the transaction's statements share it. prepare: false suits Neon's pooled address.
    const sql = postgres(url, { max: 1, prepare: false, idle_timeout: 5, connect_timeout: 10, onnotice: () => {} });
    try {
      const db: Db = { query: (text, params) => sql.unsafe(text, (params ?? []) as never[]) as never };
      return await recordHistory(db, now, at);
    } finally {
      await sql.end({ timeout: 5 }).catch(() => {});
    }
  });
}

const CONNECTION_CODES = new Set(["CONNECTION_CLOSED", "CONNECTION_ENDED", "CONNECTION_DESTROYED", "CONNECT_TIMEOUT", "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "EPIPE"]);

/** True for errors where the connection failed, as opposed to a query the database refused. */
export function isConnectionError(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" && CONNECTION_CODES.has(code);
}

/** Run fn, and once more after a short wait if the connection failed. Other errors pass straight through. */
export async function withRetry<T>(fn: () => Promise<T>, waitMs = 2000): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (!isConnectionError(e)) throw e;
    await new Promise((r) => setTimeout(r, waitMs));
    return fn();
  }
}
