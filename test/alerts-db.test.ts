import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";

// Opening alerts (agent/lib/alerts.ts) against an in-memory Postgres, with a made-up sender.
const a = await import("../agent/lib/alerts");
const { SCHEMA } = await import("../agent/lib/history");
const w = await import("../web/src/lib/alerts");
type Db = import("../agent/lib/history").Db;
type Mail = import("../agent/lib/alerts").Mail;

const T0 = Date.parse("2026-12-31T12:00:00Z");
const at = (min: number) => new Date(T0 + min * 60_000);
const PASS = { itemId: "p1", name: "Haukelifjell", road: "E134", slug: "haukelifjell", state: "closed" };
const ON = { VEGMCP_ALERTS: "on", VEGMCP_MAIL_KEY: "test-key", VEGMCP_MAIL_FROM: "alerts@example.com", DATABASE_URL: "postgres://unused.invalid/db" };

async function fresh() {
  const pg = new PGlite();
  await pg.exec(SCHEMA);
  const db: Db = { query: async (t, p) => (await pg.query(t, p as any[])).rows as any };
  const sent: Mail[] = [];
  const box = { ok: true };
  const send = async (mail: Mail) => (sent.push(mail), { ok: box.ok, status: box.ok ? 200 : 500 });
  const status = (state: string, min: number, id = "p1") =>
    db.query(
      `insert into road_state (kind, item_id, name, road, state, hash, since, seen_at) values ('pass', $1, 'Haukelifjell', 'E134', $2, 'h', $3, $3)
       on conflict (kind, item_id) do update set state = excluded.state, seen_at = excluded.seen_at`,
      [id, state, at(min)],
    );
  const ask = (email = "kari@example.com", over: Record<string, unknown> = {}, min = 0) =>
    a.requestAlert(db, { email, hours: "24", lang: "nb", pass: PASS, ip: "192.0.2.1", ...over } as Parameters<typeof a.requestAlert>[1], send, at(min));
  const rows = () => db.query<{ state: string; email: string; token_hash: string }>("select * from opening_alerts");
  const token = (i = sent.length - 1) => /do=confirm&t=([A-Za-z0-9_-]{43})/.exec(sent[i].text)![1];
  return { db, sent, box, send, status, ask, rows, token };
}

/** Everything written to the console while fn runs. */
async function logged(fn: () => Promise<unknown>): Promise<string> {
  const out: string[] = [];
  const real = { log: console.log, warn: console.warn, error: console.error };
  for (const k of ["log", "warn", "error"] as const) console[k] = (...x: unknown[]) => void out.push(x.map((v) => (v instanceof Error ? `${v.message} ${v.stack}` : String(v))).join(" "));
  try {
    await fn();
  } finally {
    Object.assign(console, real);
  }
  return out.join("\n");
}

test("nothing but the confirmation goes out before the visitor confirms", async () => {
  const s = await fresh();
  assert.equal(await s.ask(), "sent");
  assert.equal(s.sent.length, 1);
  assert.equal(s.sent[0].to, "kari@example.com");
  await s.status("open", 15);
  await a.deliverAlerts(s.db, s.send, at(16));
  assert.equal(s.sent.length, 1, "open, but not confirmed");
  // An hour on, the address is gone.
  assert.equal((await a.deliverAlerts(s.db, s.send, at(61))).dropped, 1);
  assert.equal((await s.rows()).length, 0);
  assert.equal(await a.confirmAlert(s.db, s.token(0), at(62)), null);
});

test("only a hash of the token is stored, and looking at a link changes nothing", async () => {
  const s = await fresh();
  await s.ask();
  assert.ok(!JSON.stringify(await s.rows()).includes(s.token()));
  const seen = await a.peekAlert(s.db, s.token(), at(1));
  assert.equal(seen?.name, "Haukelifjell");
  assert.ok(!JSON.stringify(seen).includes("example.com"), "a link shows the pass, never the address");
  assert.equal((await s.rows())[0].state, "pending");
  assert.equal(await a.peekAlert(s.db, "x".repeat(43), at(1)), null);
});

test("a confirmed watch sends one email when the pass opens, then the row is gone", async () => {
  const s = await fresh();
  await s.ask();
  assert.ok(await a.confirmAlert(s.db, s.token(), at(5)));
  assert.ok(await a.confirmAlert(s.db, s.token(), at(6)), "fine to press twice");
  await s.status("closed", 15);
  await a.deliverAlerts(s.db, s.send, at(16));
  await s.status("convoy", 30);
  await a.deliverAlerts(s.db, s.send, at(31));
  assert.equal(s.sent.length, 1, "still not open");
  await s.status("caution", 45);
  // Two runs at once: the row is claimed by one of them.
  const runs = await Promise.all([a.deliverAlerts(s.db, s.send, at(46)), a.deliverAlerts(s.db, s.send, at(46))]);
  assert.equal(runs[0].opened + runs[1].opened, 1);
  assert.equal(s.sent.length, 2);
  assert.equal(s.sent[1].subject, "Haukelifjell (E134) er åpen");
  assert.equal((await s.rows()).length, 0);
  await a.deliverAlerts(s.db, s.send, at(61));
  assert.equal(s.sent.length, 2);
});

test("an old status, or one read before the visitor asked, never counts as open", async () => {
  const s = await fresh();
  await s.status("open", -5);
  await s.ask();
  await a.confirmAlert(s.db, s.token(), at(1));
  await a.deliverAlerts(s.db, s.send, at(2));
  assert.equal(s.sent.length, 1, "read before the visitor asked");
  await s.status("open", 10);
  await a.deliverAlerts(s.db, s.send, at(60));
  assert.equal(s.sent.length, 1, "50 minutes old");
});

test("when the time is up, one email says so, and says when the status isn't known", async () => {
  const s = await fresh();
  await s.ask();
  await a.confirmAlert(s.db, s.token(), at(5));
  await s.status("closed", 24 * 60);
  assert.equal((await a.deliverAlerts(s.db, s.send, at(24 * 60 + 1))).ended, 1);
  assert.match(s.sent[1].subject, /er over$/);
  assert.match(s.sent[1].text, /Status: Stengt/);
  assert.equal((await s.rows()).length, 0);

  const u = await fresh();
  await u.ask("ola@example.com", { hours: "72" });
  await a.confirmAlert(u.db, u.token(), at(5));
  await a.deliverAlerts(u.db, u.send, at(71 * 60));
  assert.equal(u.sent.length, 1, "72 hours were asked for");
  await a.deliverAlerts(u.db, u.send, at(72 * 60 + 1));
  assert.match(u.sent[1].text, /vi vet ikke om den er åpen/);
});

test("an email that fails is tried again next run, and given up six hours after the end", async () => {
  const s = await fresh();
  await s.ask();
  await a.confirmAlert(s.db, s.token(), at(5));
  await s.status("open", 15);
  s.box.ok = false;
  const log = await logged(async () => assert.equal((await a.deliverAlerts(s.db, s.send, at(16))).failed, 1));
  assert.doesNotMatch(log, /example\.com/);
  s.box.ok = true;
  assert.equal((await a.deliverAlerts(s.db, s.send, at(31))).opened, 1);
  assert.equal(s.sent[1].key, s.sent[2].key, "the same key, so the provider can drop a repeat");

  const u = await fresh();
  await u.ask();
  await a.confirmAlert(u.db, u.token(), at(5));
  u.box.ok = false;
  await logged(() => a.deliverAlerts(u.db, u.send, at(24 * 60 + 1)));
  assert.equal((await u.rows()).length, 1);
  assert.equal((await a.deliverAlerts(u.db, u.send, at(30 * 60 + 1))).dropped, 1);
  assert.equal((await u.rows()).length, 0);
});

test("a run that died holding a row leaves it for a later run", async () => {
  const s = await fresh();
  await s.ask();
  await a.confirmAlert(s.db, s.token(), at(5));
  await s.db.query("update opening_alerts set state = 'sending', claimed_at = $1", [at(16)]);
  await s.status("open", 16);
  assert.equal((await a.deliverAlerts(s.db, s.send, at(20))).opened, 0, "may still be sending");
  assert.equal((await a.deliverAlerts(s.db, s.send, at(31))).opened, 1);
});

test("stopping deletes the address at once, confirmed or not", async () => {
  const s = await fresh();
  await s.ask();
  assert.ok(await a.stopAlert(s.db, s.token()));
  assert.equal((await s.rows()).length, 0);
  assert.equal(await a.stopAlert(s.db, s.token()), null);
  await s.status("open", 15);
  await a.deliverAlerts(s.db, s.send, at(16));
  assert.equal(s.sent.length, 1);
});

test("limits: three watches an address, five tries an IP a day, and the same answer for a known address", async () => {
  const s = await fresh();
  const pass = (n: number) => ({ ...PASS, itemId: `p${n}`, slug: `pass-${n}` });
  for (let i = 1; i <= 3; i++) {
    await s.ask("kari@example.com", { pass: pass(i), ip: `192.0.2.${i}` });
    await a.confirmAlert(s.db, s.token(), at(1));
  }
  assert.equal(await s.ask("KARI@example.com", { pass: pass(4), ip: "192.0.2.4" }), "sent", "neutral");
  assert.equal(s.sent.length, 3, "but no fourth email");
  assert.equal(await s.ask("kari@example.com", { pass: pass(1), ip: "192.0.2.5" }), "sent", "already watching: neutral too");
  assert.equal(s.sent.length, 3);
  assert.equal((await s.rows()).length, 3);

  const u = await fresh();
  for (let i = 0; i < 5; i++) assert.equal(await u.ask(`u${i}@example.com`), "sent");
  assert.equal(await u.ask("u5@example.com"), "limit");
  assert.equal(await u.ask("u5@example.com", {}, 24 * 60), "sent", "a new day");
  const stored = JSON.stringify(await u.db.query("select * from opening_alert_requests"));
  assert.doesNotMatch(stored, /192\.0\.2|example\.com/, "counts hold hashes only");

  // One address typed in from many networks gets at most five emails a day.
  const v = await fresh();
  for (let i = 0; i < 8; i++) assert.equal(await v.ask("ola@example.com", { ip: `198.51.100.${i}` }), "sent");
  assert.equal(v.sent.length, 5);
  assert.equal((await v.rows()).length, 1, "asking again replaces the unconfirmed watch");
});

test("a bad address, an unknown pass or an open pass stores nothing", async () => {
  const s = await fresh();
  assert.equal(await s.ask("nope"), "invalid");
  assert.equal(await s.ask("a@example.com", { pass: null }), "no-pass");
  for (const state of ["open", "caution", "winter_closed", "unknown"]) assert.equal(await s.ask("a@example.com", { pass: { ...PASS, state } }), "not-closed");
  assert.equal(s.sent.length, 0);
  const [t] = await s.db.query<{ t: string | null }>("select to_regclass('opening_alerts')::text as t");
  assert.equal(t.t, null, "not even the table");
});

test("a confirmation that couldn't be sent leaves nothing behind", async () => {
  const s = await fresh();
  s.box.ok = false;
  const log = await logged(async () => assert.equal(await s.ask(), "failed"));
  assert.doesNotMatch(log, /example\.com/);
  assert.equal((await s.rows()).length, 0);
});

test("the pages: a link only asks, the button confirms and stops, and no log line holds an address or token", async () => {
  const s = await fresh();
  const deps = { db: async () => s.db, send: s.send, pass: async (slug: string) => (slug === PASS.slug ? PASS : null), minMs: 0, now: at(0) };
  const post = (fields: Record<string, string>, headers: Record<string, string> = {}) =>
    w.answerAlert(new Request("https://vegmcp.no/varsel/?lang=nb", { method: "POST", headers: { "x-forwarded-for": "192.0.2.1", ...headers }, body: new URLSearchParams(fields) }), deps, ON);
  const log = await logged(async () => {
    const asked = await post({ do: "request", pass: PASS.slug, lang: "nb", email: "kari@example.com", hours: "24" }, { origin: "https://vegmcp.no" });
    assert.deepEqual(asked, { redirect: "/varsel/?r=sent&lang=nb&p=haukelifjell" });
    const t = s.token();
    for (const act of ["confirm", "stop"]) {
      const got = await w.answerAlert(new Request(`https://vegmcp.no/varsel/?do=${act}&t=${t}`), deps, ON);
      assert.ok("page" in got && got.page.view === `ask-${act}`);
    }
    assert.equal((await s.rows())[0].state, "pending", "opening the links changed nothing");
    // The page sends no referrer, so the browser posts with Origin: null.
    const on = await post({ do: "confirm", t }, { origin: "null" });
    assert.ok("page" in on && on.page.view === "confirmed" && on.page.watch?.name === "Haukelifjell");
    assert.equal((await s.rows())[0].state, "confirmed");
    const off = await post({ do: "stop", t });
    assert.ok("page" in off && off.page.view === "stopped");
    const again = await post({ do: "stop", t });
    assert.ok("page" in again && again.page.view === "gone" && again.page.status === 404);
    assert.equal((await s.rows()).length, 0);
    // A database that is down says so, without the row in the log.
    const down = { ...deps, db: async () => { throw Object.assign(new Error("kari@example.com"), { code: "CONNECT_TIMEOUT" }); } };
    const bad = await w.answerAlert(new Request(`https://vegmcp.no/varsel/?do=stop&t=${t}`), down, ON);
    assert.ok("page" in bad && bad.page.status === 503);
  });
  assert.doesNotMatch(log, /example\.com|[A-Za-z0-9_-]{43}/);
  assert.match(log, /opening alerts: CONNECT_TIMEOUT/);
});

test("the job runs when the feature is on, and its errors hold no address", async () => {
  const s = await fresh();
  const run = await a.runAlerts({ env: ON, withDb: (fn) => fn(s.db), send: s.send, now: at(0) });
  assert.deepEqual(run, { opened: 0, ended: 0, failed: 0, dropped: 0 });
  await assert.rejects(
    a.runAlerts({ env: ON, withDb: async () => { throw Object.assign(new Error("Key (email)=(kari@example.com)"), { code: "23505" }); }, send: s.send }),
    (e: Error) => e.message === "opening alerts: 23505",
  );
});
