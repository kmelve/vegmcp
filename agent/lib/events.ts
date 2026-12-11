// MCP Events extension (io.modelcontextprotocol/events, SEP-3415, beta): poll and webhook delivery.
//
// Event types are status changes for mountain passes and tunnels, read from the history
// log in Postgres (agent/lib/history.ts, written every 15 minutes). Poll fits this server:
// it is stateless, so there is nothing to keep between requests. The cursor is the id of
// the last road_events row the client has seen, and each row's id is its stable eventId.
// Webhooks (events/subscribe, for ChatGPT) store their subscriptions in the same database and
// are sent by the 15-minute history job: see agent/lib/webhooks.ts. Push (events/stream) is
// not offered, since it needs a long-lived connection.
//
// Times are when our check saw the change, so up to about 15 minutes after it happened.
// Payloads are kept small: which item, which road, the status before and after. They
// carry no message text; mountain_pass_status and tunnel_status give the current text.

import type { Db } from "./history";

export const EVENTS_EXTENSION = "io.modelcontextprotocol/events";
/** The first protocol revision with server/discover and per-request metadata. */
export const MODERN_VERSION = "2026-07-28";

/** JSON-RPC error codes from the spec. */
export const INVALID_PARAMS = -32602;
export const NOT_FOUND = -32023;

const STATES = ["open", "caution", "intermittent_closures", "convoy", "closed", "winter_closed", "unknown"] as const;
const DEFAULT_EVENTS = 50;
const MAX_EVENTS = 100;
const MAX_ITEMS = 30;
/** The history log runs every 15 minutes, so polling more often than every 5 finds nothing new. */
export const NEXT_POLL_MS = 5 * 60_000;

const itemsArg = (what: string, example: string) => ({
  type: "array",
  items: { type: "string", maxLength: 100 },
  maxItems: MAX_ITEMS,
  description: `Only these ${what}, by id from the matching status tool or by name (${example}). Leave out for all.`,
});
const statesArg = {
  type: "array",
  items: { type: "string", enum: STATES },
  description: "Only changes to these states, such as [\"closed\", \"convoy\"] to hear about closures and convoys. Leave out for every change.",
};
const payloadSchema = (kind: "pass" | "tunnel") => ({
  type: "object",
  properties: {
    kind: { const: kind },
    id: { type: "string", description: kind === "pass" ? "Use with mountain_pass_status." : "Use with tunnel_status." },
    name: { type: "string" },
    road: { type: "string", description: "Road number, such as E134." },
    from: { type: ["string", "null"], enum: [...STATES, null], description: "Status before the change." },
    to: { type: "string", enum: STATES, description: "Status after the change." },
    source: { type: "string", description: "Kilde: Statens vegvesen (NLOD). Source: Norwegian Public Roads Administration." },
  },
  required: ["kind", "id", "name", "road", "from", "to", "source"],
});

export const EVENT_TYPES = [
  {
    name: "pass.status_changed",
    description:
      "A Norwegian mountain pass changed status: opened, closed, convoy driving, closed at times, or closed for winter. Seen within about 15 minutes. Data from Statens vegvesen (NLOD).",
    delivery: ["webhook", "poll"],
    inputSchema: {
      type: "object",
      properties: { passes: itemsArg("passes", "'haukelifjell' or 'Haukelifjell'"), states: statesArg },
      additionalProperties: false,
    },
    payloadSchema: payloadSchema("pass"),
  },
  {
    name: "tunnel.status_changed",
    description:
      "A Norwegian road tunnel listed by Statens vegvesen changed status: opened, closed, closed at times or convoy. Seen within about 15 minutes. Data from Statens vegvesen (NLOD).",
    delivery: ["webhook", "poll"],
    inputSchema: {
      type: "object",
      properties: { tunnels: itemsArg("tunnels", "'tunnel-83646549' or 'Oslofjordtunnelen'"), states: statesArg },
      additionalProperties: false,
    },
    payloadSchema: payloadSchema("tunnel"),
  },
] as const;

const KIND: Record<string, "pass" | "tunnel"> = { "pass.status_changed": "pass", "tunnel.status_changed": "tunnel" };
const SOURCE = "Kilde: Statens vegvesen (NLOD). Source: Norwegian Public Roads Administration.";

export class EventsError extends Error {
  constructor(
    public code: number,
    message: string,
    public data?: Record<string, unknown>,
  ) {
    super(message);
  }
}

const bad = (message: string) => new EventsError(INVALID_PARAMS, message);

/** Cursors are opaque to clients; ours is "e1." and a road_events id. */
const CURSOR = /^e1\.(\d{1,18})$/;
const toCursor = (id: bigint | number | string) => `e1.${id}`;
function fromCursor(cursor: unknown): bigint | null {
  if (cursor === null || cursor === undefined) return null;
  const m = typeof cursor === "string" ? CURSOR.exec(cursor) : null;
  if (!m) throw bad("cursor is not one this server issued. Send null to start from now.");
  return BigInt(m[1]);
}

function strings(value: unknown, field: string, max: number): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > max || value.some((v) => typeof v !== "string" || !v.trim() || v.length > 100))
    throw bad(`${field} must be a list of at most ${max} non-empty names.`);
  return value.map((v: string) => v.trim().toLowerCase());
}

export interface PollParams {
  name?: unknown;
  arguments?: unknown;
  cursor?: unknown;
  maxAgeMs?: unknown;
  maxEvents?: unknown;
}

export interface RoadEvent {
  eventId: string;
  name: string;
  timestamp: string;
  data: { kind: "pass" | "tunnel"; id: string; name: string; road: string; from: string | null; to: string; source: string };
}

export type Row = { id: string; at: Date | string; kind: string; item_id: string; name: string; road: string; from_state: string | null; to_state: string };

/** What a subscription or poll listens for, checked against the event type's inputSchema. */
export interface EventFilter {
  name: string;
  kind: "pass" | "tunnel";
  items: string[];
  states: string[];
}

/** Checks the event name and arguments. Throws NotFound or InvalidParams. */
export function parseFilter(name: unknown, argsIn: unknown): EventFilter {
  if (typeof name !== "string" || !(name in KIND)) throw new EventsError(NOT_FOUND, `Unknown event: ${String(name)}`, { kind: "event" });
  const kind = KIND[name];
  const args = (argsIn ?? {}) as Record<string, unknown>;
  if (typeof args !== "object" || Array.isArray(args)) throw bad("arguments must be an object.");
  const listKey = kind === "pass" ? "passes" : "tunnels";
  for (const k of Object.keys(args)) if (k !== listKey && k !== "states") throw bad(`Unknown argument: ${k}`);
  const items = strings(args[listKey], listKey, MAX_ITEMS);
  const states = strings(args.states, "states", STATES.length);
  if (states.some((s) => !(STATES as readonly string[]).includes(s))) throw bad(`states can only hold ${STATES.join(", ")}.`);
  return { name, kind, items, states };
}

/** The newest road_events id, or 0 for an empty log. */
export async function headId(db: Db): Promise<bigint> {
  const [{ top }] = await db.query<{ top: string | null }>("select max(id)::text as top from road_events");
  return BigInt(top ?? 0);
}

/** Status changes in (after, upTo] that match the filter, oldest first. */
export function readEvents(db: Db, f: EventFilter, after: bigint, upTo: bigint, limit: number) {
  return db.query<Row>(
    `select id::text as id, at, kind, item_id, name, road, from_state, to_state
       from road_events
      where id > $1 and id <= $2 and kind = $3 and event = 'status_changed'
        and (cardinality($4::text[]) = 0 or lower(item_id) = any($4::text[]) or lower(name) = any($4::text[]))
        and (cardinality($5::text[]) = 0 or to_state = any($5::text[]))
      order by id
      limit $6`,
    [after.toString(), upTo.toString(), f.kind, f.items, f.states, limit],
  );
}

/** One road_events row as an event. Its eventId stays the same however often it is sent. */
export const toEvent = (f: EventFilter, r: Row): RoadEvent => ({
  eventId: `road-event-${r.id}`,
  name: f.name,
  timestamp: new Date(r.at).toISOString(),
  data: { kind: f.kind, id: r.item_id, name: r.name, road: r.road, from: r.from_state, to: r.to_state, source: SOURCE },
});

export { toCursor, fromCursor };

/** events/poll: the status changes after the cursor that match the arguments. */
export async function pollEvents(db: Db, params: PollParams, now = new Date()) {
  const f = parseFilter(params.name, params.arguments);
  const max = params.maxEvents === undefined ? DEFAULT_EVENTS : Number(params.maxEvents);
  if (!Number.isInteger(max) || max < 1) throw bad("maxEvents must be a positive whole number.");
  const limit = Math.min(max, MAX_EVENTS);
  const maxAgeMs = params.maxAgeMs === undefined ? null : Number(params.maxAgeMs);
  if (maxAgeMs !== null && (!Number.isFinite(maxAgeMs) || maxAgeMs < 0)) throw bad("maxAgeMs must be zero or more.");

  const head = await headId(db);
  const after = fromCursor(params.cursor);
  const done = (events: RoadEvent[], cursor: bigint, extra: { truncated?: boolean; hasMore?: boolean } = {}) => ({
    resultType: "complete",
    events,
    cursor: toCursor(cursor),
    truncated: extra.truncated ?? false,
    hasMore: extra.hasMore ?? false,
    nextPollMs: NEXT_POLL_MS,
  });
  // A null cursor means "from now": nothing yet, and a cursor at the newest row.
  if (after === null) return done([], head);
  // A cursor past the newest row means the log was reset: start again from now, and say so.
  if (after > head) return done([], head, { truncated: true });

  const since = maxAgeMs === null ? null : new Date(now.getTime() - maxAgeMs);
  const rows = await readEvents(db, f, after, head, limit + 1);
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  // maxAgeMs drops what is older than the client cares about; that is a gap, so mark it.
  const fresh = since ? page.filter((r) => new Date(r.at) >= since) : page;
  const truncated = fresh.length < page.length;
  const events = fresh.map((r) => toEvent(f, r));
  const cursor = hasMore ? BigInt(page[page.length - 1].id) : head;
  return done(events, cursor, { truncated, hasMore });
}

/** events/list: both event types on one page. */
export function listEvents() {
  return { resultType: "complete", events: EVENT_TYPES };
}
