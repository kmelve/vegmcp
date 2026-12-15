// Answers the Events extension's JSON-RPC methods (events/*) before the MCP SDK sees them.
// SDK 1.32 doesn't know these methods, and our server is stateless, so each request is
// read here, answered, and the database connection closed again.
//
// Poll and webhook delivery are offered (webhooks for ChatGPT, see webhooks.ts). events/stream
// gets Unsupported (-32026), as the extension asks of a server without push. Events are
// advertised in the initialize result only when the history log is set up (DATABASE_URL),
// since both modes read from it: as the extension key, and as the top-level "events"
// capability ChatGPT looks for.

import { EVENTS_EXTENSION, EventsError, listEvents, pollEvents, type PollParams } from "./events";
import type { Db } from "./history";
import { httpsSend, subscribe, unsubscribe, type Send, type SubscribeParams } from "./webhooks";

export const UNSUPPORTED = -32026;
const METHOD_NOT_FOUND = -32601;
const INTERNAL_ERROR = -32603;

/** True when events/poll has a log to read, so the extension can be advertised. */
export const eventsAvailable = () => Boolean(process.env.DATABASE_URL);

/** Capabilities to add to the initialize result. */
export const eventsCapability = () => (eventsAvailable() ? { events: {}, extensions: { [EVENTS_EXTENSION]: {} } } : {});

type WithDb = <T>(fn: (db: Db) => Promise<T>) => Promise<T>;

/** A short-lived connection to the history log in DATABASE_URL. */
export const withHistoryDb: WithDb = async (fn) => {
  const { default: postgres } = await import("postgres");
  // onnotice: "create table if not exists" and the like log a NOTICE that only fills the logs.
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, prepare: false, idle_timeout: 5, connect_timeout: 10, onnotice: () => {} });
  try {
    return await fn({ query: (text, params) => sql.unsafe(text, (params ?? []) as never[]) as never });
  } finally {
    await sql.end({ timeout: 5 });
  }
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/**
 * If the request is a single events/* JSON-RPC message, answers it. Otherwise returns null and
 * the SDK handles the request as usual. Batches go to the SDK, which answers unknown methods.
 */
export async function answerEvents(request: Request, withDb: WithDb = withHistoryDb, now?: Date, send: Send = httpsSend): Promise<Response | null> {
  if (request.method !== "POST") return null;
  let msg: { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
  try {
    msg = JSON.parse(await request.clone().text());
  } catch {
    return null;
  }
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return null;
  if (typeof msg.method !== "string" || !msg.method.startsWith("events/")) return null;
  // A notification gets no answer; events/* are all requests, so there is nothing to do.
  if (msg.id === undefined) return new Response(null, { status: 202 });
  const id = msg.id;
  const ok = (result: unknown) => json({ jsonrpc: "2.0", id, result });
  const fail = (code: number, message: string, data?: unknown) =>
    json({ jsonrpc: "2.0", id, error: { code, message, ...(data === undefined ? {} : { data }) } });

  if (!eventsAvailable()) return fail(METHOD_NOT_FOUND, `Method not found: ${msg.method}`);
  const params = (msg.params && typeof msg.params === "object" ? msg.params : {}) as PollParams;
  try {
    switch (msg.method) {
      case "events/list":
        return ok(listEvents());
      case "events/poll":
        return ok(await withDb((db) => pollEvents(db, params, now)));
      case "events/stream":
        return fail(UNSUPPORTED, "This server offers poll and webhook delivery. Use events/poll or events/subscribe.", { feature: "deliveryMode", value: "push" });
      case "events/subscribe":
        return ok(await withDb((db) => subscribe(db, params as SubscribeParams, send, now)));
      case "events/unsubscribe":
        return ok(await withDb((db) => unsubscribe(db, params as SubscribeParams)));
      default:
        return fail(METHOD_NOT_FOUND, `Method not found: ${msg.method}`);
    }
  } catch (e) {
    if (e instanceof EventsError) return fail(e.code, e.message, e.data);
    // Database trouble: say so plainly, without connection details.
    return fail(INTERNAL_ERROR, "The road history log can't be read right now. Try again in a few minutes.");
  }
}
