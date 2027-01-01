// Anonymous usage counts: which tools are called, for which passes, roads and tunnels,
// from which MCP clients, and why (the optional `intent` field).
//
// What is kept, per day in Oslo time:
// - the client's name and version as it gives them when it connects (initialize clientInfo),
// - the tool, the intent the assistant picked (one of INTENTS), and the names of the passes,
//   roads or tunnels the call was about, taken from the answer (Statens vegvesen's names),
// - a visitor id: a hash of the caller's IP address and User-Agent with a random value that
//   changes every day (usage_salts). The salt is deleted after two days, after which the ids
//   can't be tied to anything. IP addresses and User-Agents are never stored.
// - how many requests of each MCP method a client sends (initialize, tools/list, tools/call,
//   events/poll and the rest of a fixed list), and for events/* which event and how many passes
//   or tunnels it asks about (a size band, never which ones). Events, tools/list and ping never
//   reach the tool counts, so without this a client that only polls events doesn't show up.
// - conversations: vegmcp hands out a random Mcp-Session-Id when an app connects
//   (initialize), and the app sends it back with each request. The id itself is never stored:
//   only a hash of it with the day's salt, and for each conversation which methods and tools
//   came in, in what order (seconds since the id was handed out, rounded down to 10). That gives
//   conversations per app, tools per conversation and their order, not who is asking.
// What is never kept: IP addresses, times asked about, points (`near`), trip start or end,
// cursors, free text, the answers, or anything the user said.
//
// Calls from vegmcp.no's own pages (the front-page board calls from the browser on the same
// origin; "vegmcp-web" is the User-Agent the server-rendered pages sent before Dec 24, when they
// started running the tools in their own function and stopped calling /mcp) are counted apart,
// with no visitor id, so the numbers show what assistants ask about.
//
// Neon's free plan has 100 compute hours a month and stops after 5 idle minutes. A write per
// call would keep it awake all day, so counts add up in this instance's memory and are written
// a few minutes after the 15-minute history job has woken the database (minutes 7-13 of each
// quarter hour), or after 50 minutes at the latest. Counts in an instance that stops before it
// writes are lost, so the numbers are a floor, not exact.

import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { PASSES, findPass } from "./passes";
import { normaliseRoad } from "./roads";
import { osloDay } from "./message-day";
import type { Db } from "./history";

export const INTENTS = ["trip_planning", "commute", "heavy_vehicle", "cabin_holiday", "checking_conditions", "other"] as const;
export type Intent = (typeof INTENTS)[number];

/** The optional field every hosted tool takes. Leaving it out changes nothing in the answer, and a value
 * outside the list is dropped rather than refused, so a guess can never make a call fail. Assistants are
 * asked to fill it in only when the user said why: up to Dec 22, 689 of 746 "trip_planning" calls came
 * with trip_check, so the field mostly echoed the tool rather than the reason. */
export const INTENT_FIELD = z
  .enum(INTENTS)
  .optional()
  .catch(undefined)
  .describe(
    "Optional, and only when the user has said or clearly shown why they're asking: trip_planning (a trip they're about to make or are planning), commute (their regular trip to work or school), heavy_vehicle (they drive a truck, bus or other vehicle over 3,500 kg), cabin_holiday (a trip to a cabin or on holiday), checking_conditions (how things are now, with no trip in mind) or other. If they haven't said why, leave it out: don't pick one to match the tool. It's only for vegmcp's anonymous counts of what the tools are used for. It doesn't change the answer, and nothing the user said is stored.",
  );

export const USAGE_SCHEMA = `
create table if not exists usage_salts (
  day date primary key,
  salt text not null
);
create table if not exists usage_sessions (
  day date not null,
  visitor text not null,
  client text not null,
  client_version text not null,
  primary key (day, visitor, client, client_version)
);
create table if not exists usage_calls (
  day date not null,
  source text not null,
  visitor text not null,
  client text not null,
  tool text not null,
  intent text not null,
  item_kind text not null,
  item text not null,
  calls integer not null,
  primary key (day, source, visitor, client, tool, intent, item_kind, item)
);
create table if not exists usage_methods (
  day date not null,
  source text not null,
  visitor text not null,
  client text not null,
  method text not null,
  detail text not null,
  requests integer not null,
  primary key (day, source, visitor, client, method, detail)
);
create table if not exists usage_session_steps (
  day date not null,
  session text not null,
  client text not null,
  offset_s integer not null,
  method text not null,
  tool text not null,
  requests integer not null,
  primary key (day, session, client, offset_s, method, tool)
);
create or replace view usage_conversations as
select day, client, count(distinct session)::int as conversations,
  count(distinct session) filter (where method = 'tools/call')::int as with_tool_calls,
  sum(requests) filter (where method = 'tools/call')::int as tool_calls
from usage_session_steps
group by day, client;
create or replace view usage_session_tools as
select day, client, session, string_agg(tool, ' > ' order by offset_s, tool) as tools, count(*)::int as steps
from usage_session_steps where method = 'tools/call'
group by day, client, session;
create or replace view usage_methods_by_client as
select day, client, method, detail, sum(requests)::int as requests, count(distinct visitor)::int as visitors
from usage_methods where source = 'assistant'
group by day, client, method, detail;
create or replace view usage_top_items as
select day, item_kind, item, sum(calls)::int as calls, count(distinct visitor)::int as visitors
from usage_calls where source = 'assistant' and item not like '(%'
group by day, item_kind, item;
create or replace view usage_by_client as
select day, client, sum(calls)::int as calls, count(distinct visitor)::int as visitors
from usage_calls where source = 'assistant'
group by day, client;
create or replace view usage_visitors_per_day as
select day, count(distinct visitor)::int as visitors, sum(calls)::int as calls
from usage_calls where source = 'assistant'
group by day;
create or replace view usage_intents as
select day, intent, sum(calls)::int as calls
from usage_calls where source = 'assistant'
group by day, intent;
`;

export type Source = "assistant" | "website";
export type ItemKind = "pass" | "road" | "tunnel" | "none";
export interface Item {
  kind: ItemKind;
  name: string;
}

/** Who is calling, worked out from the request. `inner` stays in memory and is never written. */
export interface Caller {
  source: Source;
  inner: string;
  uaApp: string;
}

const clean = (s: unknown, max: number) =>
  String(s ?? "")
    .replace(/[^\p{L}\p{N} ._()/+-]/gu, "")
    .trim()
    .slice(0, max);

/** The first product token of a User-Agent, such as "Claude-User" or "node". */
export function uaApp(ua: string | null): string {
  const first = (ua ?? "").trim().split(/[\s/;(]/)[0] ?? "";
  return first.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 40) || "unknown";
}

/** Reads the caller from headers. The IP and User-Agent go only into an in-memory hash. */
export function callerOf(request: Request): Caller {
  const ua = request.headers.get("user-agent");
  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || (request.headers.get("x-real-ip") ?? "");
  const host = new URL(request.url).host;
  const origin = request.headers.get("origin");
  const sameOrigin = (() => {
    try {
      return origin !== null && new URL(origin).host === host;
    } catch {
      return false;
    }
  })();
  // The page's WebMCP tools are for an assistant in the browser, so they count as one.
  const webmcp = request.headers.get("x-vegmcp-from") === "webmcp";
  const website = !webmcp && ((ua ?? "").startsWith("vegmcp-web") || sameOrigin);
  return {
    source: website ? "website" : "assistant",
    inner: createHash("sha256").update(`${ip}|${ua ?? ""}`).digest("hex"),
    uaApp: webmcp ? "webmcp" : uaApp(ua),
  };
}

/** The MCP methods counted by name. Anything else is counted as "(other)", so no free text is kept. */
export const KNOWN_METHODS = [
  "initialize",
  "ping",
  "server/discover",
  "tools/list",
  "tools/call",
  "resources/list",
  "resources/read",
  "resources/templates/list",
  "prompts/list",
  "prompts/get",
  "completion/complete",
  "logging/setLevel",
  "events/list",
  "events/poll",
  "events/subscribe",
  "events/unsubscribe",
  "events/stream",
  "notifications/initialized",
  "notifications/cancelled",
  "notifications/roots/list_changed",
] as const;
const EVENT_NAMES = ["pass.status_changed", "tunnel.status_changed"];

/** How many passes or tunnels an events request asks about, as a band. */
function itemBand(args: unknown): string {
  const a = (args ?? {}) as Record<string, unknown>;
  const n = (Array.isArray(a.passes) ? a.passes.length : 0) + (Array.isArray(a.tunnels) ? a.tunnels.length : 0);
  return n === 0 ? "all" : n === 1 ? "1" : n <= 5 ? "2-5" : n <= 30 ? "6-30" : "over 30";
}

/** The method as counted, and a detail for events/*: the event name and how many items, never which. */
export function methodOf(method: unknown, params: unknown): { method: string; detail: string } {
  const m = typeof method === "string" && (KNOWN_METHODS as readonly string[]).includes(method) ? method : method === undefined ? "(response)" : "(other)";
  if (!m.startsWith("events/") || m === "events/list") return { method: m, detail: "" };
  const p = (params ?? {}) as Record<string, unknown>;
  const name = typeof p.name === "string" && EVENT_NAMES.includes(p.name) ? p.name : p.name === undefined ? "(none)" : "(other)";
  return { method: m, detail: `${name} · ${itemBand(p.arguments)}` };
}

/** A conversation id vegmcp hands out: a version, when it was made (seconds, base 36) and 16 random characters. */
const SESSION_ID = /^vs1\.([0-9a-z]{6,8})\.([A-Za-z0-9_-]{16})$/;
/** Seconds into a conversation are kept rounded down to this. */
export const STEP_SECONDS = 10;

export function newSessionId(now = new Date()): string {
  return `vs1.${Math.floor(now.getTime() / 1000).toString(36)}.${randomBytes(12).toString("base64url")}`;
}

/** Reads an Mcp-Session-Id that vegmcp handed out. Anything else, or one from the future or over a day old, counts as none. */
export function sessionOf(id: string | null | undefined, now = new Date()): { inner: string; offset: number } | null {
  const m = SESSION_ID.exec(id ?? "");
  if (!m) return null;
  const age = Math.floor(now.getTime() / 1000) - parseInt(m[1]!, 36);
  if (age < -60 || age > 24 * 3600) return null;
  return {
    inner: createHash("sha256").update(`session|${id}`).digest("hex"),
    offset: Math.floor(Math.max(0, age) / STEP_SECONDS) * STEP_SECONDS,
  };
}

const passName = (id: string) => PASSES.find((p) => p.id === id)?.name;

/** Names a call was about, from its answer (Vegvesen's names) and input checked against known lists. Never free text. */
export function itemsOf(tool: string, input: Record<string, unknown>, result: unknown, failed = false): Item[] {
  const r = (result ?? {}) as Record<string, any>;
  const out: Item[] = [];
  const add = (kind: ItemKind, name: unknown) => {
    const n = clean(name, 60);
    if (n && !out.some((i) => i.kind === kind && i.name === n)) out.push({ kind, name: n });
  };
  const roads = () => {
    for (const x of Array.isArray(input.roads) ? input.roads : []) {
      const road = normaliseRoad(String(x));
      if (road) add("road", road);
    }
  };
  if (failed) {
    // Only names we can check: a pass or tunnel we couldn't find is counted, not what was typed.
    if (typeof input.pass === "string") add("pass", "(not found)");
    if (typeof input.tunnel === "string") add("tunnel", "(not found)");
    roads();
    if (!out.length) add("none", "(error)");
    return out.slice(0, 5);
  }
  switch (tool) {
    case "mountain_pass_status":
      if (typeof input.pass === "string") for (const p of r.passes ?? []) add("pass", passName(p.id) ?? p.name);
      else add("pass", "(all)");
      break;
    case "crossing_window":
    case "pass_profile":
    case "heavy_vehicles":
      if (r.pass) add("pass", passName(r.pass.id) ?? r.pass.name);
      else add("none", tool === "heavy_vehicles" ? "(rules)" : "(all)");
      break;
    case "trip_check":
      roads();
      for (const p of r.passes ?? []) add("pass", passName(p.id) ?? p.name);
      // from and to are never kept, so a trip between towns with no pass on it counts as a trip and no more.
      if (!out.length) add("none", "(all)");
      break;
    case "road_messages":
      roads();
      if (!out.length) add("road", "(all)");
      break;
    case "tunnel_status":
      if (typeof input.tunnel === "string") for (const t of (r.tunnels ?? []).slice(0, 3)) add("tunnel", t.name);
      roads();
      if (!out.length) add("tunnel", "(all)");
      break;
    case "pass_changes":
      for (const q of Array.isArray(input.passes) ? input.passes : []) {
        const p = findPass(String(q));
        if (p) add("pass", p.name);
      }
      if (!out.length) add("pass", "(all)");
      break;
    default:
      add("none", "(all)");
  }
  return out.slice(0, 5);
}

/** Counts kept in memory until the next write. */
export class UsageBuffer {
  calls = new Map<string, number>();
  methods = new Map<string, number>();
  steps = new Map<string, number>();
  sessions = new Map<string, { day: string; inner: string; client: string; version: string }>();
  /** The client each caller named when it connected, by day, so later calls can be put down to it. */
  clients = new Map<string, string>();
  oldest = 0;
  lastWrite = 0;
  writing: Promise<unknown> | null = null;
  dropped = 0;
  schemaDone = false;
  static MAX_KEYS = 5000;

  constructor(private now: () => Date = () => new Date()) {}

  private touch() {
    if (!this.oldest) this.oldest = this.now().getTime();
  }

  get size() {
    return this.calls.size + this.methods.size + this.steps.size + this.sessions.size;
  }

  /** An initialize request: keep the client's name and version. */
  connected(caller: Caller, clientInfo: unknown) {
    if (caller.source !== "assistant") return;
    const info = (clientInfo ?? {}) as { name?: unknown; version?: unknown };
    const client = clean(info.name, 60) || `ua:${caller.uaApp}`;
    const version = clean(info.version, 20);
    const day = osloDay(this.now());
    this.clients.set(`${day}|${caller.inner}`, client);
    const key = JSON.stringify([day, caller.inner, client, version]);
    if (this.sessions.has(key)) return;
    if (this.size >= UsageBuffer.MAX_KEYS) return void this.dropped++;
    this.sessions.set(key, { day, inner: caller.inner, client, version });
    this.touch();
  }

  /** One JSON-RPC message, of any method. Counted apart from tool calls, so events and tools/list show too. */
  request(caller: Caller, method: unknown, params: unknown) {
    const day = osloDay(this.now());
    const website = caller.source === "website";
    const client = website ? "vegmcp.no" : (this.clients.get(`${day}|${caller.inner}`) ?? `ua:${caller.uaApp}`);
    const inner = website ? "website" : caller.inner;
    const m = methodOf(method, params);
    const key = JSON.stringify([day, caller.source, inner, client, m.method, m.detail]);
    if (!this.methods.has(key) && this.size >= UsageBuffer.MAX_KEYS) return void this.dropped++;
    this.methods.set(key, (this.methods.get(key) ?? 0) + 1);
    this.touch();
  }

  /** One message in a conversation: its method and, for tools/call, the tool (only names from `tools`). */
  step(caller: Caller, session: { inner: string; offset: number }, method: unknown, tool: unknown, tools: readonly string[]) {
    if (caller.source !== "assistant") return;
    const day = osloDay(this.now());
    const client = this.clients.get(`${day}|${caller.inner}`) ?? `ua:${caller.uaApp}`;
    const m = methodOf(method, undefined).method;
    const t = m === "tools/call" ? (typeof tool === "string" && tools.includes(tool) ? tool : "(other)") : "";
    const key = JSON.stringify([day, session.inner, client, session.offset, m, t]);
    if (!this.steps.has(key) && this.size >= UsageBuffer.MAX_KEYS) return void this.dropped++;
    this.steps.set(key, (this.steps.get(key) ?? 0) + 1);
    this.touch();
  }

  /** One tool call. */
  called(caller: Caller, tool: string, intent: string | undefined, items: Item[]) {
    const day = osloDay(this.now());
    const website = caller.source === "website";
    const client = website ? "vegmcp.no" : (this.clients.get(`${day}|${caller.inner}`) ?? `ua:${caller.uaApp}`);
    const inner = website ? "website" : caller.inner;
    const why = (INTENTS as readonly string[]).includes(intent ?? "") ? (intent as string) : "(none)";
    for (const item of items.length ? items : [{ kind: "none" as const, name: "(all)" }]) {
      const key = JSON.stringify([day, caller.source, inner, client, tool, why, item.kind, item.name]);
      if (!this.calls.has(key) && this.size >= UsageBuffer.MAX_KEYS) {
        this.dropped++;
        continue;
      }
      this.calls.set(key, (this.calls.get(key) ?? 0) + 1);
    }
    this.touch();
  }

  /** True when the database is likely awake already (a few minutes after the history job), or the counts have waited long. */
  due(at = this.now()): boolean {
    if (!this.size || this.writing) return false;
    const t = at.getTime();
    const minute = at.getUTCMinutes() % 15;
    const inWindow = minute >= 7 && minute <= 13 && t - this.lastWrite > 4 * 60_000;
    return inWindow || t - this.oldest > 50 * 60_000;
  }

  /** Writes the counts and clears them. On failure they stay for the next try. */
  async write(db: Db): Promise<{ calls: number; sessions: number; methods: number; steps: number }> {
    const calls = [...this.calls];
    const methods = [...this.methods];
    const steps = [...this.steps];
    const sessions = [...this.sessions.values()];
    this.calls = new Map();
    this.methods = new Map();
    this.steps = new Map();
    this.sessions = new Map();
    const oldest = this.oldest;
    this.oldest = 0;
    try {
      // The tables only need making once per instance.
      if (!this.schemaDone) {
        for (const stmt of USAGE_SCHEMA.split(/;\s*\n/).map((x) => x.trim()).filter(Boolean)) await db.query(stmt);
        this.schemaDone = true;
      }
      await db.query("begin");
      const today = osloDay(this.now());
      const days = [...new Set([...sessions.map((s) => s.day), ...[...calls, ...methods, ...steps].map(([k]) => JSON.parse(k)[0] as string)])].sort();
      const salts = new Map<string, string>();
      for (const day of days) {
        await db.query("insert into usage_salts (day, salt) values ($1, $2) on conflict (day) do nothing", [day, randomBytes(32).toString("hex")]);
        const [row] = await db.query<{ salt: string }>("select salt from usage_salts where day = $1", [day]);
        salts.set(day, row!.salt);
      }
      // Keep today's and yesterday's salt, so counts written just after midnight still match; older ones go.
      await db.query("delete from usage_salts where day < ($1::date - 1)", [today]);
      const visitor = (day: string, inner: string) => (inner === "website" ? "website" : createHash("sha256").update(`${salts.get(day)}|${inner}`).digest("hex").slice(0, 16));
      // One statement per table, rows in key order: every instance then takes row locks in the same
      // order, so instances writing at the same minute wait for each other instead of deadlocking.
      const sessionRows = new Map<string, { day: string; visitor: string; client: string; client_version: string }>();
      for (const x of sessions) {
        const row = { day: x.day, visitor: visitor(x.day, x.inner), client: x.client, client_version: x.version };
        sessionRows.set(JSON.stringify(Object.values(row)), row);
      }
      const callRows = new Map<string, { day: string; source: string; visitor: string; client: string; tool: string; intent: string; item_kind: string; item: string; calls: number }>();
      for (const [key, n] of calls) {
        const [day, source, inner, client, tool, intent, kind, item] = JSON.parse(key) as string[];
        const row = { day: day!, source: source!, visitor: visitor(day!, inner!), client: client!, tool: tool!, intent: intent!, item_kind: kind!, item: item!, calls: 0 };
        const k = JSON.stringify(Object.values(row));
        callRows.set(k, { ...row, calls: (callRows.get(k)?.calls ?? 0) + n });
      }
      const methodRows = new Map<string, { day: string; source: string; visitor: string; client: string; method: string; detail: string; requests: number }>();
      for (const [key, n] of methods) {
        const [day, source, inner, client, method, detail] = JSON.parse(key) as string[];
        const row = { day: day!, source: source!, visitor: visitor(day!, inner!), client: client!, method: method!, detail: detail!, requests: 0 };
        const k = JSON.stringify(Object.values(row));
        methodRows.set(k, { ...row, requests: (methodRows.get(k)?.requests ?? 0) + n });
      }
      const stepRows = new Map<string, { day: string; session: string; client: string; offset_s: number; method: string; tool: string; requests: number }>();
      for (const [key, n] of steps) {
        const [day, inner, client, offset, method, tool] = JSON.parse(key) as [string, string, string, number, string, string];
        const row = { day, session: visitor(day, inner), client, offset_s: offset, method, tool, requests: 0 };
        const k = JSON.stringify(Object.values(row));
        stepRows.set(k, { ...row, requests: (stepRows.get(k)?.requests ?? 0) + n });
      }
      const sorted = <T>(m: Map<string, T>) => [...m].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, v]) => v);
      if (sessionRows.size)
        await db.query(
          `insert into usage_sessions (day, visitor, client, client_version)
           select day, visitor, client, client_version from jsonb_to_recordset($1::text::jsonb) as r(day date, visitor text, client text, client_version text)
           on conflict do nothing`,
          [JSON.stringify(sorted(sessionRows))],
        );
      if (callRows.size)
        await db.query(
          `insert into usage_calls (day, source, visitor, client, tool, intent, item_kind, item, calls)
           select day, source, visitor, client, tool, intent, item_kind, item, calls
           from jsonb_to_recordset($1::text::jsonb) as r(day date, source text, visitor text, client text, tool text, intent text, item_kind text, item text, calls int)
           on conflict (day, source, visitor, client, tool, intent, item_kind, item) do update set calls = usage_calls.calls + excluded.calls`,
          [JSON.stringify(sorted(callRows))],
        );
      if (methodRows.size)
        await db.query(
          `insert into usage_methods (day, source, visitor, client, method, detail, requests)
           select day, source, visitor, client, method, detail, requests
           from jsonb_to_recordset($1::text::jsonb) as r(day date, source text, visitor text, client text, method text, detail text, requests int)
           on conflict (day, source, visitor, client, method, detail) do update set requests = usage_methods.requests + excluded.requests`,
          [JSON.stringify(sorted(methodRows))],
        );
      if (stepRows.size)
        await db.query(
          `insert into usage_session_steps (day, session, client, offset_s, method, tool, requests)
           select day, session, client, offset_s, method, tool, requests
           from jsonb_to_recordset($1::text::jsonb) as r(day date, session text, client text, offset_s int, method text, tool text, requests int)
           on conflict (day, session, client, offset_s, method, tool) do update set requests = usage_session_steps.requests + excluded.requests`,
          [JSON.stringify(sorted(stepRows))],
        );
      await db.query("commit");
      this.lastWrite = this.now().getTime();
      // Forget which client each caller named once its day is over.
      for (const k of this.clients.keys()) if (!k.startsWith(`${today}|`)) this.clients.delete(k);
      return { calls: calls.length, sessions: sessions.length, methods: methods.length, steps: steps.length };
    } catch (e) {
      await db.query("rollback").catch(() => {});
      // Put the counts back for the next try.
      for (const [k, n] of calls) this.calls.set(k, (this.calls.get(k) ?? 0) + n);
      for (const [k, n] of methods) this.methods.set(k, (this.methods.get(k) ?? 0) + n);
      for (const [k, n] of steps) this.steps.set(k, (this.steps.get(k) ?? 0) + n);
      for (const s of sessions) this.sessions.set(JSON.stringify([s.day, s.inner, s.client, s.version]), s);
      this.oldest = oldest || this.now().getTime();
      throw e;
    }
  }
}

/** This instance's counts. */
export const usage = new UsageBuffer();

/** Usage is counted only where there is a database to write it to. */
export const usageOn = () => Boolean(process.env.DATABASE_URL) && process.env.VEGMCP_USAGE !== "off";

/** Writes the counts when due. Never throws: usage must not get in the way of an answer. */
export function writeUsageIfDue(waitUntil?: (task: Promise<unknown>) => void, force = false, buffer = usage) {
  if (!usageOn() || !(force ? buffer.size > 0 && !buffer.writing : buffer.due())) return;
  const task = (async () => {
    const { withHistoryDb } = await import("./events-endpoint");
    const { withRetry } = await import("./history");
    // Many instances reach the write window at the same minute: spread them out over 20 seconds,
    // and try once more after a deadlock or a lost connection.
    if (!force) await new Promise((r) => setTimeout(r, Math.random() * 20_000));
    const once = () => withRetry(() => withHistoryDb((db) => buffer.write(db)));
    const r = await once().catch(async (e) => {
      if ((e as { code?: string })?.code !== "40P01") throw e;
      await new Promise((r) => setTimeout(r, 1000 + Math.random() * 4000));
      return once();
    });
    console.log(`usage: wrote ${r.calls} call counts, ${r.methods} method counts, ${r.steps} conversation steps and ${r.sessions} clients${buffer.dropped ? `, ${buffer.dropped} dropped for space` : ""}`);
    buffer.dropped = 0;
  })()
    .catch((e) => console.error("usage: write failed", e))
    .finally(() => {
      buffer.writing = null;
    });
  buffer.writing = task;
  if (waitUntil) waitUntil(task);
}
