// Webhook delivery for MCP Events (SEP-3415), the mode ChatGPT uses.
//
// events/subscribe stores a subscription in Postgres, after a signed verification request to
// the callback proves it wants our events. The 15-minute history job (agent/schedules/
// road-history.ts) then sends each new status change that matches a subscription, one event
// per POST, signed with Standard Webhooks (HMAC-SHA256 over id.timestamp.body).
//
// vegmcp has no sign-in, so every caller is the same principal ("public"). The spec asks for
// an authenticated principal for webhooks, because without one anyone who knows a
// subscription's (url, name, arguments) can end it. ChatGPT's callback URLs are long and
// random, which makes that hard; the verification handshake stops anyone pointing our
// requests at someone else's address.
//
// Callbacks must be https on port 443 at a public address. The address is checked when the
// request connects (not only when the URL is read), and redirects are never followed.

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { BlockList, isIP } from "node:net";
import { lookup } from "node:dns";
import https from "node:https";
import { EventsError, headId, parseFilter, readEvents, toCursor, fromCursor, toEvent, type EventFilter } from "./events";
import type { Db } from "./history";

export const WEBHOOK_SCHEMA = `
create table if not exists event_subscriptions (
  id text primary key,
  name text not null,
  arguments jsonb not null,
  url text not null,
  secret text not null,
  old_secret text,
  old_secret_until timestamptz,
  expires_at timestamptz,
  last_event_id bigint not null,
  failures integer not null default 0,
  last_error text,
  created_at timestamptz not null,
  updated_at timestamptz not null
);
create table if not exists webhook_verifications (
  url text primary key,
  ok boolean not null,
  at timestamptz not null
)`;

/** Error codes. OpenAI's ChatGPT guide gives -32015 for a callback that fails verification. */
export const CALLBACK_ENDPOINT_ERROR = -32015;
export const RESOURCE_EXHAUSTED = -32025;
const INVALID_PARAMS = -32602;

const PRINCIPAL = "public";
const HOUR = 3_600_000;
export const DEFAULT_TTL_MS = 24 * HOUR;
export const MIN_TTL_MS = HOUR;
export const MAX_TTL_MS = 7 * 24 * HOUR;
const MAX_SUBSCRIPTIONS = 1000;
/** A verified callback stays verified this long, so refreshes don't send a new challenge. */
const VERIFIED_FOR_MS = 24 * HOUR;
/** After a failed verification, the same URL gets no new challenge for this long. */
const FAILED_PAUSE_MS = 60_000;
/** The old secret keeps signing this long after a refresh brings a new one. */
const ROTATION_MS = HOUR;
const MAX_URL = 2048;
const MAX_BODY = 256 * 1024;
const TIMEOUT_MS = 10_000;
/** Within one run, a failed send is tried again after these waits. */
const RETRY_WAITS_MS = [1_000, 4_000];
/** After this many runs (15 minutes apart) that couldn't deliver an event, it is skipped. */
const SKIP_AFTER_RUNS = 4;
/** After this many failed runs in a row (6 hours), the subscription is dropped. */
const DROP_AFTER_RUNS = 24;
const EVENTS_PER_RUN = 20;

const bad = (message: string) => new EventsError(INVALID_PARAMS, message);

// ---------- Checking what a client sends ----------

/** The callback URL, if it is one we may send to: https, port 443, no login or fragment, not a private address. */
export function checkCallbackUrl(raw: unknown): URL {
  if (typeof raw !== "string" || raw.length > MAX_URL) throw bad("delivery.url must be an https URL of at most 2048 characters.");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw bad("delivery.url is not a valid URL.");
  }
  if (url.protocol !== "https:") throw bad("delivery.url must use https.");
  if (url.username || url.password || url.hash) throw bad("delivery.url can't hold a login or a #fragment.");
  if (url.port && url.port !== "443") throw bad("delivery.url must use the standard https port.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && !isPublicAddress(host)) throw bad("delivery.url must be a public address.");
  if (!isIP(host) && (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".")))
    throw bad("delivery.url must be a public address.");
  return url;
}

/** The signing key in a whsec_ secret: base64 of 24 to 64 bytes. */
export function secretKey(secret: unknown): Buffer {
  if (typeof secret !== "string" || !secret.startsWith("whsec_")) throw bad("delivery.secret must start with whsec_.");
  const b64 = secret.slice(6);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw bad("delivery.secret must be base64 after whsec_.");
  const key = Buffer.from(b64, "base64");
  if (key.length < 24 || key.length > 64) throw bad("delivery.secret must hold 24 to 64 bytes.");
  return key;
}

/** JSON with object keys sorted, so the same arguments in another order give the same subscription. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(value ?? null);
}

/** Deterministic over (principal, url, name, arguments), as the spec asks. */
export const subscriptionId = (url: string, name: string, args: unknown) =>
  "sub_" + createHash("sha256").update(canonicalJson([PRINCIPAL, url, name, args ?? {}])).digest("hex").slice(0, 32);

/** The lifetime to grant: the client's suggestion, kept between an hour and a week. */
export function grantTtl(ttlMs: unknown): number {
  if (ttlMs === undefined) return DEFAULT_TTL_MS;
  if (ttlMs === null) return MAX_TTL_MS; // no expiry asked for; we grant a week, and say so in refreshBefore
  const n = Number(ttlMs);
  if (!Number.isFinite(n) || n < 0) throw bad("ttlMs must be a positive number of milliseconds, or null.");
  return Math.min(Math.max(n, MIN_TTL_MS), MAX_TTL_MS);
}

// ---------- Public addresses ----------

const blocked = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const)
  blocked.addSubnet(net, bits, "ipv4");
for (const [net, bits] of [
  // IPv4-mapped addresses (::ffff:0:0/96) are left out: BlockList would then match every IPv4
  // address. isPublicAddress judges them as the IPv4 address instead.
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["100::", 64], ["2001::", 32], ["2001:db8::", 32],
  ["2002::", 16], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
] as const)
  blocked.addSubnet(net, bits, "ipv6");

/** False for loopback, private, link-local, shared, documentation, multicast and other non-public ranges. */
export function isPublicAddress(address: string): boolean {
  const v = isIP(address);
  if (v === 0) return false;
  if (v === 6) {
    // IPv4 written as IPv6 (::ffff:10.0.0.1) is judged as the IPv4 address.
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
    if (mapped) return isPublicAddress(mapped[1]);
  }
  return !blocked.check(address, v === 4 ? "ipv4" : "ipv6");
}

/** DNS lookup that refuses names resolving to any non-public address. Runs when the request connects. */
const publicLookup: typeof lookup = ((hostname: string, options: unknown, callback: unknown) => {
  const cb = (typeof options === "function" ? options : callback) as (err: Error | null, address?: unknown, family?: number) => void;
  const opts = (typeof options === "object" && options ? options : {}) as { all?: boolean };
  lookup(hostname, { all: true }, (err, addresses) => {
    if (err) return cb(err);
    if (!addresses.length || addresses.some((a) => !isPublicAddress(a.address)))
      return cb(Object.assign(new Error("callback resolves to a non-public address"), { code: "ENOTPUBLIC" }));
    if (opts.all) return cb(null, addresses);
    cb(null, addresses[0].address, addresses[0].family);
  });
}) as typeof lookup;

// ---------- Sending ----------

export interface SendResult {
  status: number;
  body: string;
  /** Set when no HTTP answer came: timeout, refused, TLS or address trouble. */
  error?: "timeout" | "connection_refused" | "tls_error" | "not_public";
}
export type Send = (url: string, body: string, headers: Record<string, string>) => Promise<SendResult>;

/** POST over https to a checked public address, without redirects, with a 10-second limit. */
export const httpsSend: Send = (url, body, headers) =>
  new Promise((resolve) => {
    const u = checkCallbackUrl(url);
    const req = https.request(
      u,
      { method: "POST", headers: { ...headers, "content-length": Buffer.byteLength(body).toString(), "user-agent": "vegmcp-events (+https://vegmcp.no)" }, lookup: publicLookup, timeout: TIMEOUT_MS },
      (res) => {
        let text = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => {
          if (text.length < 64 * 1024) text += chunk;
        });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: text }));
        res.on("error", () => resolve({ status: res.statusCode ?? 0, body: text }));
      },
    );
    req.on("timeout", () => {
      req.destroy();
      resolve({ status: 0, body: "", error: "timeout" });
    });
    req.on("error", (e: NodeJS.ErrnoException) => {
      const error = e.code === "ENOTPUBLIC" ? "not_public" : /CERT|SSL|TLS/i.test(e.code ?? e.message) ? "tls_error" : "connection_refused";
      resolve({ status: 0, body: "", error });
    });
    req.end(body);
  });

/** Standard Webhooks signature: v1,<base64 HMAC-SHA256(key, "id.timestamp.body")>. */
export const sign = (key: Buffer, id: string, timestamp: number, body: string) =>
  "v1," + createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");

function headersFor(subId: string, msgId: string, body: string, keys: Buffer[], now: Date) {
  const ts = Math.floor(now.getTime() / 1000);
  return {
    "content-type": "application/json",
    "webhook-id": msgId,
    "webhook-timestamp": String(ts),
    "webhook-signature": keys.map((k) => sign(k, msgId, ts, body)).join(" "),
    "x-mcp-subscription-id": subId,
  };
}

const reason = (r: SendResult) =>
  r.error === "not_public" ? "connection_refused" : r.error ?? (r.status >= 500 ? "http_5xx" : r.status >= 400 ? "http_4xx" : r.status >= 300 ? "http_4xx" : "challenge_failed");

/** Sends a single-use challenge, signed with the new secret, and checks the callback echoes it. */
export async function verifyCallback(send: Send, subId: string, url: string, key: Buffer, now: Date): Promise<string | null> {
  const challenge = randomBytes(24).toString("base64url");
  const body = JSON.stringify({ type: "verification", challenge });
  const r = await send(url, body, headersFor(subId, `msg_verification_${randomBytes(12).toString("hex")}`, body, [key], now));
  if (r.error || r.status < 200 || r.status >= 300) return reason(r);
  let echoed: unknown;
  try {
    echoed = (JSON.parse(r.body) as { challenge?: unknown }).challenge;
  } catch {
    return "challenge_failed";
  }
  const a = Buffer.from(typeof echoed === "string" ? echoed : "");
  const b = Buffer.from(challenge);
  return a.length === b.length && timingSafeEqual(a, b) ? null : "challenge_failed";
}

// ---------- events/subscribe and events/unsubscribe ----------

async function ensureSchema(db: Db) {
  for (const stmt of WEBHOOK_SCHEMA.split(/;\s*\n/).map((x) => x.trim()).filter(Boolean)) await db.query(stmt);
}

type Delivery = { mode?: unknown; url?: unknown; secret?: unknown };
export interface SubscribeParams {
  name?: unknown;
  arguments?: unknown;
  delivery?: unknown;
  cursor?: unknown;
  ttlMs?: unknown;
}

type SubRow = {
  id: string;
  name: string;
  arguments: unknown;
  url: string;
  secret: string;
  old_secret: string | null;
  old_secret_until: Date | string | null;
  expires_at: Date | string | null;
  last_event_id: string;
  failures: number;
};

function readDelivery(d: unknown, needSecret: boolean): { url: URL; secret?: string } {
  const delivery = (d ?? {}) as Delivery;
  if (typeof d !== "object" || d === null || Array.isArray(d)) throw bad("delivery must be an object with mode, url and secret.");
  if (delivery.mode !== undefined && delivery.mode !== "webhook")
    throw new EventsError(-32026, "events/subscribe is for webhook delivery. Use events/poll to poll.", { feature: "deliveryMode", value: String(delivery.mode) });
  const url = checkCallbackUrl(delivery.url);
  if (!needSecret) return { url };
  secretKey(delivery.secret);
  return { url, secret: delivery.secret as string };
}

/** events/subscribe: create or refresh a webhook subscription. */
export async function subscribe(db: Db, params: SubscribeParams, send: Send = httpsSend, now = new Date()) {
  const filter = parseFilter(params.name, params.arguments);
  const args = params.arguments ?? {};
  const { url, secret } = readDelivery(params.delivery, true);
  const ttl = grantTtl(params.ttlMs);
  const id = subscriptionId(url.href, filter.name, args);
  await ensureSchema(db);

  const [existing] = await db.query<SubRow>("select * from event_subscriptions where id = $1", [id]);
  if (!existing) {
    const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from event_subscriptions where expires_at is null or expires_at > $1", [now]);
    if (n >= MAX_SUBSCRIPTIONS) throw new EventsError(RESOURCE_EXHAUSTED, "This server has as many subscriptions as it can hold.", { limit: "subscriptions", max: MAX_SUBSCRIPTIONS });
  }

  // Verify the callback once a day per URL; a URL that just failed gets no new challenge for a minute.
  const [v] = await db.query<{ ok: boolean; at: Date | string }>("select ok, at from webhook_verifications where url = $1", [url.href]);
  const age = v ? now.getTime() - new Date(v.at).getTime() : Infinity;
  const verified = v?.ok && age < VERIFIED_FOR_MS;
  if (!verified) {
    if (v && !v.ok && age < FAILED_PAUSE_MS)
      throw new EventsError(CALLBACK_ENDPOINT_ERROR, "The callback failed verification a moment ago. Try again in a minute.", { reason: "challenge_failed" });
    const failed = await verifyCallback(send, id, url.href, secretKey(secret), now);
    await db.query(
      "insert into webhook_verifications (url, ok, at) values ($1, $2, $3) on conflict (url) do update set ok = excluded.ok, at = excluded.at",
      [url.href, failed === null, now],
    );
    if (failed) throw new EventsError(CALLBACK_ENDPOINT_ERROR, "The callback didn't answer the verification request.", { reason: failed });
  }

  const head = await headId(db);
  const expires = new Date(now.getTime() + ttl);
  let truncated = false;
  let last: bigint;
  if (existing) {
    // A refresh keeps its place. A new secret replaces the old one, which keeps signing for an hour.
    last = BigInt(existing.last_event_id);
    const rotated = existing.secret !== secret;
    await db.query(
      `update event_subscriptions set secret = $2, old_secret = $3, old_secret_until = $4, expires_at = $5, updated_at = $6 where id = $1`,
      [id, secret, rotated ? existing.secret : existing.old_secret, rotated ? new Date(now.getTime() + ROTATION_MS) : existing.old_secret_until, expires, now],
    );
  } else {
    // A new subscription starts from now, or from the client's cursor if it is one we issued and still have.
    let from: bigint | null = null;
    try {
      from = fromCursor(params.cursor);
    } catch {
      truncated = params.cursor !== null && params.cursor !== undefined;
    }
    if (from !== null && from > head) truncated = true;
    last = from !== null && from <= head ? from : head;
    await db.query(
      `insert into event_subscriptions (id, name, arguments, url, secret, expires_at, last_event_id, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $8)`,
      [id, filter.name, canonicalJson(args), url.href, secret, expires, last.toString(), now],
    );
  }
  return { id, refreshBefore: expires.toISOString(), cursor: toCursor(last), truncated };
}

/** events/unsubscribe: ends the subscription with this name, arguments and URL. Fine to repeat. */
export async function unsubscribe(db: Db, params: SubscribeParams) {
  const filter = parseFilter(params.name, params.arguments);
  const { url } = readDelivery(params.delivery, false);
  await ensureSchema(db);
  await db.query("delete from event_subscriptions where id = $1", [subscriptionId(url.href, filter.name, params.arguments ?? {})]);
  return {};
}

// ---------- Sending events (from the 15-minute history job) ----------

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface DeliverResult {
  subscriptions: number;
  sent: number;
  failed: number;
  dropped: number;
}

/** Sends new matching status changes to each live subscription. Never throws for one bad callback. */
export async function deliverWebhooks(db: Db, send: Send = httpsSend, now = new Date(), waits = RETRY_WAITS_MS): Promise<DeliverResult> {
  await ensureSchema(db);
  await db.query("delete from event_subscriptions where expires_at is not null and expires_at <= $1", [now]);
  // A check of a callback address is only reused for a day, so don't keep the address longer.
  await db.query("delete from webhook_verifications where at <= $1", [new Date(now.getTime() - VERIFIED_FOR_MS)]);
  const head = await headId(db);
  const subs = await db.query<SubRow>("select * from event_subscriptions where last_event_id < $1 order by updated_at limit 500", [head.toString()]);
  const result: DeliverResult = { subscriptions: subs.length, sent: 0, failed: 0, dropped: 0 };

  const one = async (sub: SubRow) => {
    const filter: EventFilter = parseFilter(sub.name, typeof sub.arguments === "string" ? JSON.parse(sub.arguments) : sub.arguments);
    const keys = [secretKey(sub.secret)];
    if (sub.old_secret && sub.old_secret_until && new Date(sub.old_secret_until) > now) keys.push(secretKey(sub.old_secret));
    let last = BigInt(sub.last_event_id);
    const rows = await readEvents(db, filter, last, head, EVENTS_PER_RUN);
    for (const row of rows) {
      const event = { ...toEvent(filter, row), cursor: toCursor(row.id) };
      const body = JSON.stringify(event);
      let r: SendResult = { status: 0, body: "" };
      if (Buffer.byteLength(body) <= MAX_BODY) {
        for (let attempt = 0; attempt <= waits.length; attempt++) {
          if (attempt) await wait(waits[attempt - 1]);
          r = await send(sub.url, body, headersFor(sub.id, event.eventId, body, keys, new Date()));
          if ((r.status >= 200 && r.status < 300) || r.status === 410 || r.status === 413) break;
        }
      } else r = { status: 413, body: "" };
      if (r.status === 410) {
        // The receiver says this subscription is gone.
        await db.query("delete from event_subscriptions where id = $1", [sub.id]);
        result.dropped++;
        return;
      }
      if ((r.status >= 200 && r.status < 300) || r.status === 413) {
        if (r.status !== 413) result.sent++;
        last = BigInt(row.id);
        continue;
      }
      // Couldn't deliver: keep the event for the next run, skip it after an hour, drop the subscription after six.
      result.failed++;
      const failures = sub.failures + 1;
      if (failures >= DROP_AFTER_RUNS) {
        await db.query("delete from event_subscriptions where id = $1", [sub.id]);
        result.dropped++;
        return;
      }
      if (failures % SKIP_AFTER_RUNS === 0) last = BigInt(row.id);
      await db.query("update event_subscriptions set last_event_id = $2, failures = $3, last_error = $4 where id = $1", [sub.id, last.toString(), failures, reason(r)]);
      return;
    }
    // Everything up to the head was looked at; nothing more matches before it.
    if (rows.length < EVENTS_PER_RUN) last = head;
    await db.query("update event_subscriptions set last_event_id = $2, failures = 0, last_error = null where id = $1", [sub.id, last.toString()]);
  };

  // A few at a time, so one slow callback doesn't hold up the rest.
  const queue = [...subs];
  await Promise.all(
    Array.from({ length: Math.min(8, queue.length) }, async () => {
      for (let sub = queue.shift(); sub; sub = queue.shift()) {
        try {
          await one(sub);
        } catch (e) {
          console.error("webhooks: subscription failed", sub.id, (e as Error).message);
        }
      }
    }),
  );
  return result;
}
