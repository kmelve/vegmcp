// The private stats page (pages/stats.astro): vegmcp's usage counts from agent/lib/usage.ts,
// for the owner to check from a phone. Only totals, never a visitor code, an IP or a User-Agent.
//
// It opens with a password that the owner sets in Vercel as VEGMCP_STATS_PASSWORD. Without it
// (or with one shorter than 12 characters) the page is a 404 for everyone, so it never opens by
// mistake. A right password sets an HttpOnly cookie that holds an HMAC of the password, not the
// password; changing the password signs every phone out. Failed tries are limited per visitor
// and in total, in memory on each instance, keyed by a hash of the IP that is never stored.

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const STATS_ENV = "VEGMCP_STATS_PASSWORD";
export const STATS_COOKIE = "vegmcp_stats";
export const MIN_LENGTH = 12;
export const DAY_CHOICES = [1, 7, 30, 90] as const;
export const COOKIE_DAYS = 30;

export type SecretState = "unset" | "short" | "ok";

/** Whether the password in the environment can open the page. Says nothing of the value. Spaces
 * and line breaks at either end are ignored, since a pasted value often carries one. */
export function secretState(env: Record<string, string | undefined> = process.env): SecretState {
  const v = (env[STATS_ENV] ?? "").trim();
  return !v ? "unset" : v.length < MIN_LENGTH ? "short" : "ok";
}

/** The password from the environment, or null when it isn't set or is too short. */
export function statsSecret(env: Record<string, string | undefined> = process.env): string | null {
  return secretState(env) === "ok" ? (env[STATS_ENV] ?? "").trim() : null;
}

/** Why the page is closed, for the owner reading the 404 and the function log. Never the value
 * or its length. */
export const CLOSED_REASON: Record<Exclude<SecretState, "ok">, string> = {
  unset: `The stats page is off: ${STATS_ENV} isn't set for this deployment. Set it in Vercel and redeploy.`,
  short: `The stats page is off: ${STATS_ENV} is shorter than ${MIN_LENGTH} characters. Pick a longer one in Vercel and redeploy.`,
};

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();
/** Compares in constant time; hashing first makes both sides the same length. */
export const passwordMatches = (given: string, secret: string) => timingSafeEqual(digest(given), digest(secret));
export const sessionToken = (secret: string) => createHmac("sha256", secret).update("vegmcp-stats-session-v1").digest("base64url");
export const tokenMatches = (token: string | undefined, secret: string) =>
  !!token && timingSafeEqual(digest(token), digest(sessionToken(secret)));

/** Failed tries: 5 per visitor and 30 in all per 15 minutes on one instance. */
export class Attempts {
  private fails = new Map<string, number[]>();
  constructor(private perVisitor = 5, private total = 30, private windowMs = 15 * 60_000) {}
  private recent(now: number) {
    for (const [k, times] of this.fails) {
      const kept = times.filter((t) => now - t < this.windowMs);
      if (kept.length) this.fails.set(k, kept);
      else this.fails.delete(k);
    }
  }
  blocked(key: string, now = Date.now()): boolean {
    this.recent(now);
    let all = 0;
    for (const t of this.fails.values()) all += t.length;
    return (this.fails.get(key)?.length ?? 0) >= this.perVisitor || all >= this.total;
  }
  failed(key: string, now = Date.now()) {
    this.fails.set(key, [...(this.fails.get(key) ?? []), now]);
  }
  cleared(key: string) {
    this.fails.delete(key);
  }
}
export const attempts = new Attempts();

/** A short hash of where the request came from, only for counting failed tries in memory. */
export function visitorKey(headers: Headers): string {
  const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";
  return createHash("sha256").update(`stats|${ip}`).digest("hex").slice(0, 16);
}

export const daysOf = (v: string | null | undefined): number => {
  const n = Number(v);
  return (DAY_CHOICES as readonly number[]).includes(n) ? n : 7;
};

/**
 * Clients that look like a script rather than a person, by the name they give when they connect.
 * "canned" (version v1, seen from Dec 15) asked for every tool in turn with no intent, and made
 * 325 of the 476 assistant calls on Dec 15-16. Their calls are left out of every count and card,
 * and shown on their own so the raw number isn't lost.
 */
export const SCRIPTED_CLIENTS: readonly string[] = ["canned"];
const quote = (v: string) => `'${v.replace(/'/g, "''")}'`;
/** SQL that keeps a row unless its client is a scripted one. */
export const NOT_SCRIPTED = `client not in (${SCRIPTED_CLIENTS.map(quote).join(", ")})`;
const SCRIPTED = `client in (${SCRIPTED_CLIENTS.map(quote).join(", ")})`;

export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}

export interface Stats {
  days: number;
  ready: boolean;
  totals: { calls: number; visitorDays: number; websiteCalls: number; clients: number; conversations: number; withTools: number };
  items: { kind: string; name: string; calls: number; visitorDays: number }[];
  clients: { client: string; calls: number; visitorDays: number }[];
  perDay: { day: string; visitors: number; calls: number }[];
  intents: { intent: string; calls: number }[];
  tools: { tool: string; calls: number }[];
  /** Conversations per app since session counting began (21 Dec 2026), and how many called a tool. */
  conversations: { client: string; conversations: number; withTools: number; toolCalls: number }[];
  /** The most common orders of tool calls in one conversation, as "tool > tool". */
  toolOrders: { tools: string; conversations: number }[];
  /** Calls from the scripted clients, which every other count leaves out. */
  scripted: { client: string; calls: number }[];
  /** Each item's calls today and yesterday, for the "more than yesterday" card. */
  recent: { day: "today" | "yesterday"; kind: string; name: string; calls: number }[];
}

const EMPTY = (days: number): Stats => ({
  days, ready: false, totals: { calls: 0, visitorDays: 0, websiteCalls: 0, clients: 0, conversations: 0, withTools: 0 }, items: [], clients: [], perDay: [], intents: [], tools: [], conversations: [], toolOrders: [], scripted: [], recent: [],
});

/** Reads the totals for the last `days` days (today counts as one). Empty before any count is saved. */
export async function loadStats(db: Db, days: number): Promise<Stats> {
  const since = [days - 1];
  // Days are Oslo days, as agent/lib/usage.ts counts them.
  const d = "day >= (now() at time zone 'Europe/Oslo')::date - $1::int";
  const A = `${d} and ${NOT_SCRIPTED}`;
  // The conversation tables came later (#88), so a database without them still shows the rest.
  const later = async <T>(q: Promise<T[]>): Promise<T[]> => {
    try {
      return await q;
    } catch (err) {
      if ((err as { code?: string }).code === "42P01") return [];
      throw err;
    }
  };
  try {
    const [items, clients, perDay, intents, tools, totals, recent, conversations, toolOrders, scripted] = await Promise.all([
      // Visitor-days: a visitor counts once a day, as the usage views count them.
      db.query<Stats["items"][number]>(
        `select item_kind as kind, item as name, sum(calls)::int as calls, count(distinct (day, visitor))::int as "visitorDays"
         from usage_calls where source = 'assistant' and item not like '(%' and ${A}
         group by item_kind, item order by calls desc, item limit 25`, since),
      db.query<Stats["clients"][number]>(
        `select client, sum(calls)::int as calls, sum(visitors)::int as "visitorDays"
         from usage_by_client where ${d} and ${NOT_SCRIPTED} group by client order by calls desc, client limit 20`, since),
      db.query<Stats["perDay"][number]>(
        `select day::text as day, count(distinct visitor)::int as visitors, sum(calls)::int as calls
         from usage_calls where source = 'assistant' and ${A} group by day order by day desc`, since),
      db.query<Stats["intents"][number]>(
        `select intent, sum(calls)::int as calls from usage_calls where source = 'assistant' and ${A}
         group by intent order by calls desc, intent`, since),
      db.query<Stats["tools"][number]>(
        `select tool, sum(calls)::int as calls from usage_calls where source = 'assistant' and ${A} group by tool order by calls desc, tool`, since),
      db.query<{ calls: number | null; website: number | null; clients: number }>(
        `select sum(calls) filter (where source = 'assistant')::int as calls, sum(calls) filter (where source = 'website')::int as website,
         count(distinct client) filter (where source = 'assistant')::int as clients from usage_calls where ${A}`, since),
      db.query<Stats["recent"][number]>(
        `select case when day = (now() at time zone 'Europe/Oslo')::date then 'today' else 'yesterday' end as day,
         item_kind as kind, item as name, sum(calls)::int as calls
         from usage_calls where source = 'assistant' and item not like '(%' and ${NOT_SCRIPTED}
         and day >= (now() at time zone 'Europe/Oslo')::date - 1 group by 1, item_kind, item`),
      later(db.query<Stats["conversations"][number]>(
        `select client, sum(conversations)::int as conversations, coalesce(sum(with_tool_calls), 0)::int as "withTools",
         coalesce(sum(tool_calls), 0)::int as "toolCalls" from usage_conversations where ${A}
         group by client order by conversations desc, client limit 20`, since)),
      later(db.query<Stats["toolOrders"][number]>(
        `select tools, count(*)::int as conversations from usage_session_tools where ${A}
         group by tools order by conversations desc, tools limit 5`, since)),
      db.query<Stats["scripted"][number]>(
        `select client, sum(calls)::int as calls from usage_by_client where ${d} and ${SCRIPTED} group by client order by calls desc, client`, since),
    ]);
    const t = totals[0];
    return {
      days, ready: true, items, clients, perDay, intents, tools, recent, conversations, toolOrders, scripted,
      totals: {
        conversations: conversations.reduce((n, r) => n + r.conversations, 0),
        withTools: conversations.reduce((n, r) => n + r.withTools, 0),
        calls: t?.calls ?? 0,
        visitorDays: perDay.reduce((n, r) => n + r.visitors, 0),
        websiteCalls: t?.website ?? 0,
        clients: t?.clients ?? 0,
      },
    };
  } catch (err) {
    // 42P01: the tables aren't there yet, because nothing has been counted.
    if ((err as { code?: string }).code === "42P01") return EMPTY(days);
    throw err;
  }
}

export type Decision =
  | { kind: "refuse" }
  | { kind: "form"; status: number; error?: "wrong" | "blocked" }
  | { kind: "signed-in"; token: string }
  | { kind: "signed-out" }
  | { kind: "show" };

/** What the page does with a request. `form` holds the posted fields for a POST. */
export function decide(opts: {
  secret: string | null;
  method: string;
  cookie: string | undefined;
  form?: { password?: string; action?: string };
  key: string;
  attempts: Attempts;
  now?: number;
}): Decision {
  const { secret, method, cookie, form, key, now } = opts;
  if (!secret) return { kind: "refuse" };
  if (method === "POST") {
    if (form?.action === "signout") return { kind: "signed-out" };
    if (opts.attempts.blocked(key, now)) return { kind: "form", status: 429, error: "blocked" };
    if (passwordMatches(form?.password ?? "", secret)) {
      opts.attempts.cleared(key);
      return { kind: "signed-in", token: sessionToken(secret) };
    }
    opts.attempts.failed(key, now);
    return { kind: "form", status: 401, error: "wrong" };
  }
  return tokenMatches(cookie, secret) ? { kind: "show" } : { kind: "form", status: 401 };
}

/** Headers for every answer from the page, the form and the refusal included. */
export const PRIVATE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, private",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
};

/** A tool order for reading: "a > a > b" becomes "a ×2 → b". */
export function toolOrderLabel(tools: string): string {
  const out: { name: string; times: number }[] = [];
  for (const name of tools.split(" > ")) {
    const last = out[out.length - 1];
    if (last && last.name === name) last.times++;
    else out.push({ name, times: 1 });
  }
  return out.map((t) => (t.times > 1 ? `${t.name} ×${t.times}` : t.name)).join(" → ");
}

export const INTENT_LABEL: Record<string, string> = {
  trip_planning: "Trip planning",
  commute: "Commute",
  heavy_vehicle: "Heavy vehicle",
  cabin_holiday: "Cabin or holiday",
  checking_conditions: "Checking conditions",
  other: "Other",
  "(none)": "Not given",
};

/** Made-up counts for the layout check (pages/dev/stats.astro), with long names that must wrap. */
export const STATS_FIXTURE: Stats = {
  days: 7,
  ready: true,
  totals: { calls: 4128, visitorDays: 311, websiteCalls: 902, clients: 9, conversations: 618, withTools: 402 },
  items: [
    { kind: "pass", name: "Hardangervidda", calls: 412, visitorDays: 61 },
    { kind: "pass", name: "Haukelifjell", calls: 388, visitorDays: 57 },
    { kind: "road", name: "E6", calls: 240, visitorDays: 33 },
    { kind: "tunnel", name: "Oslofjordtunnelen", calls: 96, visitorDays: 12 },
    { kind: "pass", name: "Kvalsund bru - Hammerfest", calls: 7, visitorDays: 2 },
  ],
  clients: [
    { client: "claude-ai", calls: 2210, visitorDays: 140 },
    { client: "openai-mcp", calls: 1420, visitorDays: 101 },
    { client: "ua:Testdataklientmedeksepsjoneltlangtnavnutenmellomrom", calls: 12, visitorDays: 1 },
  ],
  perDay: [
    { day: "2026-12-15", visitors: 52, calls: 640 },
    { day: "2026-12-14", visitors: 47, calls: 588 },
    { day: "2026-12-13", visitors: 39, calls: 401 },
  ],
  intents: [
    { intent: "trip_planning", calls: 310 },
    { intent: "cabin_holiday", calls: 120 },
    { intent: "(none)", calls: 3698 },
  ],
  tools: [
    { tool: "mountain_pass_status", calls: 2100 },
    { tool: "trip_check", calls: 1300 },
    { tool: "crossing_window", calls: 728 },
  ],
  conversations: [
    { client: "claude-ai", conversations: 310, withTools: 240, toolCalls: 905 },
    { client: "openai-mcp", conversations: 170, withTools: 121, toolCalls: 388 },
    { client: "Cursor", conversations: 61, withTools: 30, toolCalls: 77 },
    { client: "ua:Testdataklientmedeksepsjoneltlangtnavnutenmellomrom", conversations: 74, withTools: 9, toolCalls: 12 },
    { client: "mcpbeat", conversations: 3, withTools: 2, toolCalls: 2 },
  ],
  toolOrders: [
    { tools: "mountain_pass_status", conversations: 140 },
    { tools: "mountain_pass_status > mountain_pass_status > crossing_window", conversations: 61 },
    { tools: "trip_check", conversations: 55 },
    { tools: "list_mountain_passes > mountain_pass_status > pass_profile > crossing_window > trip_check", conversations: 12 },
    { tools: "tunnel_status", conversations: 4 },
  ],
  scripted: [{ client: "canned", calls: 325 }],
  recent: [
    { day: "today", kind: "pass", name: "Haukelifjell", calls: 96 },
    { day: "yesterday", kind: "pass", name: "Haukelifjell", calls: 31 },
    { day: "today", kind: "pass", name: "Hardangervidda", calls: 80 },
    { day: "yesterday", kind: "pass", name: "Hardangervidda", calls: 75 },
  ],
};
