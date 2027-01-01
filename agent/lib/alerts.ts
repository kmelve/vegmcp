// "One message when it opens": a visitor on the page of a closed pass asks for one email when it
// opens. No account. SWITCHED OFF until the owner sets VEGMCP_ALERTS=on, VEGMCP_MAIL_KEY,
// VEGMCP_MAIL_FROM and DATABASE_URL himself (docs/opening-alerts.md). Until then every entry point
// (the form on the pass page, /varsel/ and the 15-minute job) does nothing, and the tables aren't made.
//
// How it runs: the form stores the address as "pending" and sends one confirmation email. Nothing
// else is sent before the visitor confirms. The 15-minute job (agent/schedules/road-history.ts) then
// looks at the status it just logged: when the pass is open it sends the one email and deletes the
// row; when the time is up it says so once and deletes the row. An opening is known up to 15 minutes late.
//
// Addresses and tokens are personal: never log them, never put them in an error, never send them to
// Sentry. Only a hash of the token is stored. No package imports here, so the tests can run it bare.

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { domainToASCII } from "node:url";
import { ALERT_LANGS, confirmMail, endedMail, openMail, type AlertLang, type StatusRead } from "./alert-mails";
import type { Db } from "./history";

/** This feature's own tables. Not part of history.ts's SCHEMA: they are only made once the feature is on. */
export const ALERTS_SCHEMA = `
create table if not exists opening_alerts (
  id text primary key,
  email text not null,
  item_id text not null,
  name text not null,
  road text not null,
  slug text not null,
  lang text not null,
  state text not null,
  token_hash text not null unique,
  created_at timestamptz not null,
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  claimed_at timestamptz
);
create table if not exists opening_alert_salts (
  day date primary key,
  salt text not null
);
create table if not exists opening_alert_requests (
  day date not null,
  who text not null,
  n integer not null,
  primary key (day, who)
)`;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** What the form offers. Anything else gets the first. */
export const WATCH_HOURS = [24, 72] as const;
/** An address that isn't confirmed is deleted after this long, by the next 15-minute run. */
export const CONFIRM_MS = HOUR;
export const MAX_PER_ADDRESS = 3;
export const MAX_REQUESTS_PER_DAY = 5;
/** An email that couldn't be sent is tried again each run, until this long after the watch ended. */
const GIVE_UP_MS = 6 * HOUR;
/** A row another run claimed this long ago, and still has, belongs to a run that died. */
const CLAIM_MS = 10 * MINUTE;
/** A logged status older than this isn't known to hold now (the road pages use the same 35 minutes). */
const FRESH_MS = 35 * MINUTE;
/** One run sends for at most this long, so the rest of the 15-minute job gets its turn. */
const BUDGET_MS = 45_000;

/** Closed or in convoy: passes worth waiting for. A pass closed for the winter isn't. */
export const canWatch = (state: string) => state === "closed" || state === "intermittent_closures" || state === "convoy";
const isOpen = (state: string) => state === "open" || state === "caution";

// ---------- On or off ----------

export interface AlertsConfig {
  key: string;
  from: string;
}

/** The settings when the feature is on, null when it's off. On takes all four variables. */
export function alertsConfig(env: Record<string, string | undefined> = process.env): AlertsConfig | null {
  const key = env.VEGMCP_MAIL_KEY?.trim();
  const from = env.VEGMCP_MAIL_FROM?.trim();
  return env.VEGMCP_ALERTS?.trim() === "on" && key && from && env.DATABASE_URL ? { key, from } : null;
}

// ---------- Sending ----------

export interface Mail {
  to: string;
  subject: string;
  text: string;
  /** The same for every try of the same email, so the provider can drop a repeat. */
  key: string;
}
/** Sends one email. status is the provider's HTTP status, 0 when it didn't answer: all that may be logged. */
export type SendMail = (mail: Mail) => Promise<{ ok: boolean; status: number }>;

/** Resend (https://resend.com/docs/api-reference/emails/send-email). Swap it by writing another SendMail. */
export function resendSender(config: AlertsConfig, fetcher: typeof fetch = fetch): SendMail {
  return async (mail) => {
    try {
      const res = await fetcher("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${config.key}`, "content-type": "application/json", "idempotency-key": mail.key, "user-agent": "vegmcp (+https://vegmcp.no)" },
        body: JSON.stringify({ from: config.from, to: [mail.to], subject: mail.subject, text: mail.text }),
        redirect: "error",
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return { ok: true, status: res.status };
      // A 409 with this name means an email with this key already went out in the last 24 hours, with
      // slightly other words (the read time moves between tries). It was sent, so don't try again.
      const name = res.status === 409 ? ((await res.json().catch(() => null)) as { name?: unknown } | null)?.name : null;
      return { ok: name === "invalid_idempotent_request", status: res.status };
    } catch {
      return { ok: false, status: 0 };
    }
  };
}

/** What may be logged or reported about a failure: a database error can quote the row, address included. */
export function safeError(err: unknown): Error {
  const code = (err as { code?: unknown } | null)?.code;
  const e = new Error(`opening alerts: ${typeof code === "string" && /^[A-Z0-9_]{1,40}$/i.test(code) ? code : "failed"}`);
  e.stack = undefined;
  return e;
}

// ---------- Checking what a visitor sends ----------

/** The address, tidied, or null when it can't be one. */
export function cleanEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = /^([^\s@<>(),;:\\"[\]\p{Cc}]{1,64})@([^\s@/<>(),;:\\"[\]\p{Cc}]{1,253})$/u.exec(raw.trim());
  if (!m || m[1].startsWith(".") || m[1].endsWith(".") || m[1].includes("..")) return null;
  const domain = domainToASCII(m[2]);
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(domain)) return null;
  const email = `${m[1]}@${domain}`;
  return email.length <= 254 ? email : null;
}

export const watchHours = (raw: unknown): number => WATCH_HOURS.find((h) => String(h) === String(raw)) ?? WATCH_HOURS[0];
export const alertLang = (raw: unknown): AlertLang => ALERT_LANGS.find((l) => l === raw) ?? "nb";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export const hashToken = (token: string) => sha(`opening-alert|${token}`);
export const isToken = (t: unknown): t is string => typeof t === "string" && /^[A-Za-z0-9_-]{43}$/.test(t);

async function ensureSchema(db: Db) {
  // Once the last table is there, skip the statements: each would log a notice.
  const [made] = await db.query<{ ok: boolean }>("select to_regclass('opening_alert_requests') is not null as ok");
  if (made?.ok) return;
  for (const stmt of ALERTS_SCHEMA.split(/;\s*\n/).map((x) => x.trim()).filter(Boolean)) await db.query(stmt);
}

/** Counts one more request today for an IP address or an email address, stored only as a hash with a salt that changes every day. */
async function countToday(db: Db, kind: "ip" | "email", value: string, now: Date): Promise<number> {
  const day = now.toISOString().slice(0, 10);
  await db.query("insert into opening_alert_salts (day, salt) values ($1, $2) on conflict (day) do nothing", [day, randomBytes(32).toString("hex")]);
  const [row] = await db.query<{ salt: string }>("select salt from opening_alert_salts where day = $1", [day]);
  const [count] = await db.query<{ n: number }>(
    `insert into opening_alert_requests (day, who, n) values ($1, $2, 1)
     on conflict (day, who) do update set n = opening_alert_requests.n + 1 returning n`,
    [day, sha(`${row!.salt}|${kind}|${value}`)],
  );
  return Number(count!.n);
}

// ---------- Asking, confirming, stopping ----------

export interface AlertRequest {
  email: unknown;
  hours: unknown;
  lang: AlertLang;
  /** The pass as our own log and the live read have it, never as the form says. Null when we have no such pass. */
  pass: { itemId: string; name: string; road: string; slug: string; state: string } | null;
  ip: string;
}
export type RequestResult = "sent" | "invalid" | "limit" | "no-pass" | "not-closed" | "failed";

/**
 * Stores an unconfirmed watch and sends the confirmation email. "sent" is the same neutral answer
 * whether an email went out, the address already has this watch, or it has as many as it may have:
 * the form must not tell a stranger what an address is signed up for.
 */
export async function requestAlert(db: Db, req: AlertRequest, send: SendMail, now = new Date()): Promise<RequestResult> {
  const email = cleanEmail(req.email);
  if (!email) return "invalid";
  if (!req.pass) return "no-pass";
  if (!canWatch(req.pass.state)) return "not-closed";
  await ensureSchema(db);
  if ((await countToday(db, "ip", req.ip, now)) > MAX_REQUESTS_PER_DAY) return "limit";
  // An address also gets at most five confirmation emails a day, however many people type it in.
  if ((await countToday(db, "email", email.toLowerCase(), now)) > MAX_REQUESTS_PER_DAY) return "sent";

  const live = await db.query<{ id: string; item_id: string; state: string }>(
    "select id, item_id, state from opening_alerts where lower(email) = lower($1) and expires_at > $2 and (state <> 'pending' or created_at > $3)",
    [email, now, new Date(now.getTime() - CONFIRM_MS)],
  );
  const same = live.find((a) => a.item_id === req.pass!.itemId);
  if (same && same.state !== "pending") return "sent";
  // Asking again before confirming sends a new link; the old one stops working.
  if (same) await db.query("delete from opening_alerts where id = $1 and state = 'pending'", [same.id]);
  if (live.length - (same ? 1 : 0) >= MAX_PER_ADDRESS) return "sent";

  const id = randomUUID();
  const token = randomBytes(32).toString("base64url");
  const until = new Date(now.getTime() + watchHours(req.hours) * HOUR);
  await db.query(
    `insert into opening_alerts (id, email, item_id, name, road, slug, lang, state, token_hash, created_at, expires_at)
     values ($1, $2, $3, $4, $5, $6, $7, 'pending', $8, $9, $10)`,
    [id, email, req.pass.itemId, req.pass.name, req.pass.road, req.pass.slug, req.lang, hashToken(token), now, until],
  );
  const r = await send({ to: email, ...confirmMail(req.lang, req.pass, token, until), key: `opening-alert-confirm-${id}` });
  if (r.ok) return "sent";
  console.error(`opening alerts: a confirmation email failed, status ${r.status}`);
  await db.query("delete from opening_alerts where id = $1", [id]);
  return "failed";
}

/** What a page may show about a watch: the pass and when it ends, never the address. */
export interface Watch {
  name: string;
  road: string;
  slug: string;
  until: Date;
}
type WatchRow = { name: string; road: string; slug: string; expires_at: Date | string };
const watchOf = (row: WatchRow | undefined): Watch | null => (row ? { name: row.name, road: row.road, slug: row.slug, until: new Date(row.expires_at) } : null);
const LIVE = "token_hash = $1 and expires_at > $2 and (state <> 'pending' or created_at > $3)";
const liveParams = (token: string, now: Date) => [hashToken(token), now, new Date(now.getTime() - CONFIRM_MS)];

/** The watch a link belongs to, or null when it's over. Changes nothing, so a mail scanner can open the link. */
export async function peekAlert(db: Db, token: string, now = new Date()): Promise<Watch | null> {
  if (!isToken(token)) return null;
  await ensureSchema(db);
  const [row] = await db.query<WatchRow>(`select name, road, slug, expires_at from opening_alerts where ${LIVE}`, liveParams(token, now));
  return watchOf(row);
}

/** Starts the watch. Fine to repeat. Null when the link is too old or the watch is over. */
export async function confirmAlert(db: Db, token: string, now = new Date()): Promise<Watch | null> {
  if (!isToken(token)) return null;
  await ensureSchema(db);
  const [row] = await db.query<WatchRow>(
    `update opening_alerts set state = case when state = 'pending' then 'confirmed' else state end, confirmed_at = coalesce(confirmed_at, $2)
     where ${LIVE} returning name, road, slug, expires_at`,
    liveParams(token, now),
  );
  return watchOf(row);
}

/** Ends the watch and deletes the address. Null when there was nothing left to delete. */
export async function stopAlert(db: Db, token: string): Promise<Watch | null> {
  if (!isToken(token)) return null;
  await ensureSchema(db);
  const [row] = await db.query<WatchRow>("delete from opening_alerts where token_hash = $1 returning name, road, slug, expires_at", [hashToken(token)]);
  return watchOf(row);
}

// ---------- The 15-minute job ----------

export interface AlertsRun {
  opened: number;
  ended: number;
  failed: number;
  /** Rows deleted without an email: never confirmed, or given up on. */
  dropped: number;
}

type DueRow = { id: string; email: string; name: string; road: string; slug: string; lang: string; now_state: string | null; seen_at: Date | string | null };

/** Sends each due email once and deletes its row. Reads the status the history run just logged in road_state. */
export async function deliverAlerts(db: Db, send: SendMail, now = new Date(), budgetMs = BUDGET_MS): Promise<AlertsRun> {
  await ensureSchema(db);
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const dropped = await db.query("delete from opening_alerts where (state = 'pending' and created_at <= $1) or expires_at <= $2 returning id", [ago(CONFIRM_MS), ago(GIVE_UP_MS)]);
  // Yesterday's salt goes, and with it any way to tie yesterday's counts to an address.
  const today = now.toISOString().slice(0, 10);
  await db.query("delete from opening_alert_salts where day < $1", [today]);
  await db.query("delete from opening_alert_requests where day < $1", [today]);

  const run: AlertsRun = { opened: 0, ended: 0, failed: 0, dropped: dropped.length };
  // Only a status read in the last 35 minutes, and after the visitor asked, counts as open: an old
  // "open" from before the closure must never go out as news.
  const due = await db.query<DueRow>(
    `select a.id, a.email, a.name, a.road, a.slug, a.lang, s.state as now_state, s.seen_at
     from opening_alerts a
     left join road_state s on s.kind = 'pass' and s.item_id = a.item_id and s.seen_at > $2 and s.seen_at >= a.created_at
     where (a.state = 'confirmed' or (a.state = 'sending' and a.claimed_at <= $3))
       and (a.expires_at <= $1 or s.state in ('open', 'caution'))
     order by a.created_at limit 500`,
    [now, ago(FRESH_MS), ago(CLAIM_MS)],
  );
  const started = Date.now();
  for (const row of due) {
    if (Date.now() - started > budgetMs) break; // the rest stays confirmed for the next run
    // Claim the row, so two runs at once can't both send it.
    const claimed = await db.query("update opening_alerts set state = 'sending', claimed_at = $2 where id = $1 and (state = 'confirmed' or (state = 'sending' and claimed_at <= $3)) returning id", [row.id, now, ago(CLAIM_MS)]);
    if (!claimed.length) continue;
    const lang = alertLang(row.lang);
    const read: StatusRead = row.now_state && row.now_state !== "unknown" && row.seen_at ? { state: row.now_state, readAt: new Date(row.seen_at) } : null;
    const opened = read !== null && isOpen(read.state);
    const mail = opened ? openMail(lang, row, read) : endedMail(lang, row, read);
    const r = await send({ to: row.email, ...mail, key: `opening-alert-${opened ? "open" : "ended"}-${row.id}` });
    if (r.ok) {
      await db.query("delete from opening_alerts where id = $1", [row.id]);
      run[opened ? "opened" : "ended"]++;
    } else {
      console.error(`opening alerts: an email failed, status ${r.status}`);
      await db.query("update opening_alerts set state = 'confirmed', claimed_at = null where id = $1", [row.id]);
      run.failed++;
    }
  }
  return run;
}

type WithDb = <T>(fn: (db: Db) => Promise<T>) => Promise<T>;

/** The job's entry point: null, with no database opened, while the feature is off. Errors come out without any address in them. */
export async function runAlerts(deps: { env?: Record<string, string | undefined>; withDb?: WithDb; send?: SendMail; now?: Date } = {}): Promise<AlertsRun | null> {
  const config = alertsConfig(deps.env);
  if (!config) return null;
  try {
    const withDb = deps.withDb ?? (await import("./events-endpoint")).withHistoryDb;
    return await withDb((db) => deliverAlerts(db, deps.send ?? resendSender(config), deps.now));
  } catch (err) {
    throw safeError(err);
  }
}
