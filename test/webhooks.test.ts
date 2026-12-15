import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

process.env.VEGMCP_DEMO = "1";
process.env.DATABASE_URL = "postgres://unused.invalid/db";
// No usage counts written to the fake address; test/usage.test.ts covers them.
process.env.VEGMCP_USAGE = "off";
const { SCHEMA } = await import("../agent/lib/history");
const wh = await import("../agent/lib/webhooks");
const { answerEvents } = await import("../agent/lib/events-endpoint");

type Db = import("../agent/lib/history").Db;
type Sent = { url: string; body: string; headers: Record<string, string> };

async function fresh() {
  const pg = new PGlite();
  await pg.exec(SCHEMA);
  const db: Db = { query: async (t, p) => (await pg.query(t, p as any[])).rows as any };
  return db;
}
let clock = Date.parse("2026-12-11T08:00:00Z");
async function change(db: Db, kind: string, id: string, name: string, to: string) {
  clock += 60_000;
  await db.query(
    "insert into road_events (at, kind, item_id, name, road, event, from_state, to_state) values ($1,$2,$3,$4,'E134','status_changed','open',$5)",
    [new Date(clock), kind, id, name, to],
  );
}

const KEY = Buffer.alloc(32, 7);
const SECRET = "whsec_" + KEY.toString("base64");
const URL1 = "https://hooks.example.com/mcp-events/cb_123";

/** A receiver that answers the challenge and then whatever status is next in line. */
function receiver(statuses: number[] = []) {
  const sent: Sent[] = [];
  const send = async (url: string, body: string, headers: Record<string, string>) => {
    sent.push({ url, body, headers });
    const msg = JSON.parse(body);
    if (msg.type === "verification") return { status: 200, body: JSON.stringify({ challenge: msg.challenge }) };
    return { status: statuses.length ? statuses.shift()! : 200, body: "" };
  };
  return { sent, send };
}

const sub = (args: Record<string, unknown> = { passes: ["Haukelifjell"] }, extra: Record<string, unknown> = {}) => ({
  name: "pass.status_changed",
  arguments: args,
  delivery: { mode: "webhook", url: URL1, secret: SECRET },
  cursor: null,
  ...extra,
});

function checkSignature(s: Sent, key = KEY) {
  const expected = "v1," + createHmac("sha256", key).update(`${s.headers["webhook-id"]}.${s.headers["webhook-timestamp"]}.${s.body}`).digest("base64");
  assert.ok(s.headers["webhook-signature"].split(" ").includes(expected), "signed with the subscription's secret");
}

test("callback URLs: https on 443 at a public address only", () => {
  assert.equal(wh.checkCallbackUrl(URL1).hostname, "hooks.example.com");
  for (const bad of [
    "http://hooks.example.com/x",
    "https://localhost/x",
    "https://127.0.0.1/x",
    "https://10.1.2.3/x",
    "https://169.254.169.254/latest",
    "https://[::1]/x",
    "https://[::ffff:192.168.1.1]/x",
    "https://hooks.example.com:8080/x",
    "https://user:pw@hooks.example.com/x",
    "https://hooks.example.com/x#frag",
    "https://intranet/x",
    "not a url",
  ])
    assert.throws(() => wh.checkCallbackUrl(bad), Error, bad);
  assert.equal(wh.isPublicAddress("8.8.8.8"), true);
  assert.equal(wh.isPublicAddress("2606:4700::1111"), true);
  for (const a of ["10.0.0.1", "172.20.0.1", "192.168.0.1", "100.64.0.1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) assert.equal(wh.isPublicAddress(a), false, a);
});

test("secrets: whsec_ and 24 to 64 bytes of base64", () => {
  assert.equal(wh.secretKey(SECRET).length, 32);
  for (const bad of ["abc", "whsec_", "whsec_" + Buffer.alloc(8).toString("base64"), "whsec_" + Buffer.alloc(80).toString("base64"), "whsec_!!!!"])
    assert.throws(() => wh.secretKey(bad), Error, bad);
});

test("subscribe verifies the callback, stores the subscription and is idempotent", async () => {
  const db = await fresh();
  await change(db, "pass", "haukelifjell", "Haukelifjell", "closed");
  const r = receiver();
  const now = new Date("2026-12-11T09:00:00Z");
  const first = await wh.subscribe(db, sub(), r.send, now);
  assert.match(first.id, /^sub_[0-9a-f]{32}$/);
  assert.equal(first.refreshBefore, "2026-12-12T09:00:00.000Z", "24 hours by default");
  assert.equal(first.cursor, "e1.1", "starts from now");
  assert.equal(first.truncated, false);
  assert.equal(r.sent.length, 1);
  const v = r.sent[0];
  assert.equal(JSON.parse(v.body).type, "verification");
  assert.match(v.headers["webhook-id"], /^msg_verification_/);
  assert.equal(v.headers["x-mcp-subscription-id"], first.id);
  checkSignature(v);

  // Same subscription, keys in another order: same id, no second challenge, new expiry.
  const again = await wh.subscribe(db, sub({ passes: ["Haukelifjell"] }, { ttlMs: 2 * 3_600_000 }), r.send, new Date("2026-12-11T10:00:00Z"));
  assert.equal(again.id, first.id);
  assert.equal(again.refreshBefore, "2026-12-11T12:00:00.000Z");
  assert.equal(r.sent.length, 1, "verified callbacks aren't challenged again");
  const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from event_subscriptions");
  assert.equal(n, 1);

  // ttlMs is kept between an hour and a week.
  assert.equal(wh.grantTtl(60_000), 3_600_000);
  assert.equal(wh.grantTtl(null), 7 * 24 * 3_600_000);
  assert.equal(wh.subscriptionId(URL1, "pass.status_changed", { b: 1, a: 2 }), wh.subscriptionId(URL1, "pass.status_changed", { a: 2, b: 1 }));
});

test("a callback that doesn't echo the challenge is refused with -32015", async () => {
  const db = await fresh();
  const withDb = async <T>(fn: (d: Db) => Promise<T>) => fn(db);
  const wrong = async () => ({ status: 200, body: JSON.stringify({ challenge: "nope" }) });
  const req = new Request("http://local/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "events/subscribe", params: sub() }),
  });
  const res = await (await answerEvents(req, withDb, new Date("2026-12-11T09:00:00Z"), wrong))!.json();
  assert.equal(res.error.code, -32015);
  assert.equal(res.error.data.reason, "challenge_failed");
  const down = async () => ({ status: 503, body: "" });
  const later = await wh.subscribe(db, sub(), down, new Date("2026-12-11T09:05:00Z")).catch((e) => e);
  assert.equal(later.data.reason, "http_5xx");
  const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from event_subscriptions");
  assert.equal(n, 0, "nothing stored");
  const badSecret = await wh.subscribe(db, { ...sub(), delivery: { mode: "webhook", url: URL1, secret: "x" } }, down).catch((e) => e);
  assert.equal(badSecret.code, -32602);
  const poll = await wh.subscribe(db, { ...sub(), delivery: { mode: "poll", url: URL1, secret: SECRET } }, down).catch((e) => e);
  assert.equal(poll.code, -32026);
});

test("deliveries: one signed event per POST, only what matches, then nothing twice", async () => {
  const db = await fresh();
  const r = receiver();
  const s = await wh.subscribe(db, sub({ passes: ["Haukelifjell"], states: ["closed", "convoy"] }), r.send, new Date("2026-12-11T09:00:00Z"));
  await change(db, "pass", "haukelifjell", "Haukelifjell", "closed");
  await change(db, "pass", "haukelifjell", "Haukelifjell", "open"); // filtered out by states
  await change(db, "pass", "filefjell", "Filefjell", "closed"); // another pass
  await change(db, "tunnel", "t-1", "Oslofjordtunnelen", "closed"); // another kind
  const result = await wh.deliverWebhooks(db, r.send, new Date("2026-12-11T09:07:00Z"), []);
  assert.deepEqual(result, { subscriptions: 1, sent: 1, failed: 0, dropped: 0 });
  const delivery = r.sent[1];
  const event = JSON.parse(delivery.body);
  assert.equal(event.name, "pass.status_changed");
  assert.equal(event.eventId, "road-event-1");
  assert.equal(event.data.to, "closed");
  assert.equal(event.data.name, "Haukelifjell");
  assert.equal(event.cursor, "e1.1");
  assert.equal(delivery.headers["webhook-id"], event.eventId);
  assert.equal(delivery.headers["x-mcp-subscription-id"], s.id);
  assert.equal(delivery.headers["content-type"], "application/json");
  checkSignature(delivery);
  const second = await wh.deliverWebhooks(db, r.send, new Date("2026-12-11T09:22:00Z"), []);
  assert.equal(second.sent, 0, "nothing new");
  assert.equal(r.sent.length, 2);
});

test("failed deliveries are kept and tried again, 410 ends the subscription, unsubscribe stops it", async () => {
  const db = await fresh();
  const r = receiver([500, 500, 500]);
  await wh.subscribe(db, sub({}), r.send, new Date("2026-12-11T09:00:00Z"));
  await change(db, "pass", "haukelifjell", "Haukelifjell", "closed");
  const failed = await wh.deliverWebhooks(db, r.send, new Date("2026-12-11T09:07:00Z"), [0, 0]);
  assert.equal(failed.failed, 1);
  assert.equal(r.sent.length, 4, "verification and three tries");
  const [row] = await db.query<{ failures: number; last_error: string; last_event_id: string }>("select failures, last_error, last_event_id::text from event_subscriptions");
  assert.deepEqual([row.failures, row.last_error, row.last_event_id], [1, "http_5xx", "0"]);
  const ok = await wh.deliverWebhooks(db, r.send, new Date("2026-12-11T09:22:00Z"), []);
  assert.equal(ok.sent, 1, "sent on the next run");
  assert.equal(JSON.parse(r.sent.at(-1)!.body).eventId, JSON.parse(r.sent[1].body).eventId, "same eventId on the retry");

  await change(db, "pass", "haukelifjell", "Haukelifjell", "open");
  const gone = receiver([410]);
  const dropped = await wh.deliverWebhooks(db, gone.send, new Date("2026-12-11T09:37:00Z"), []);
  assert.equal(dropped.dropped, 1);
  const [{ n }] = await db.query<{ n: number }>("select count(*)::int as n from event_subscriptions");
  assert.equal(n, 0);

  await wh.subscribe(db, sub({}), r.send, new Date("2026-12-11T09:40:00Z"));
  assert.deepEqual(await wh.unsubscribe(db, sub({})), {});
  assert.deepEqual(await wh.unsubscribe(db, sub({})), {}, "fine to repeat");
  const [{ m }] = await db.query<{ m: number }>("select count(*)::int as m from event_subscriptions");
  assert.equal(m, 0);
});

test("expired subscriptions are removed before sending", async () => {
  const db = await fresh();
  const r = receiver();
  await wh.subscribe(db, sub({}, { ttlMs: 3_600_000 }), r.send, new Date("2026-12-11T09:00:00Z"));
  await change(db, "pass", "haukelifjell", "Haukelifjell", "closed");
  const res = await wh.deliverWebhooks(db, r.send, new Date("2026-12-11T10:30:00Z"), []);
  assert.equal(res.subscriptions, 0);
  assert.equal(r.sent.length, 1, "only the verification");
});

test("checked callback addresses are forgotten after a day", async () => {
  const db = await fresh();
  const r = receiver();
  await wh.subscribe(db, sub({}, { ttlMs: 3_600_000 }), r.send, new Date("2026-12-11T09:00:00Z"));
  await wh.deliverWebhooks(db, r.send, new Date("2026-12-11T20:00:00Z"), []);
  assert.equal((await db.query("select url from webhook_verifications")).length, 1, "kept while it can still be reused");
  await wh.deliverWebhooks(db, r.send, new Date("2026-12-12T09:00:01Z"), []);
  assert.equal((await db.query("select url from webhook_verifications")).length, 0);
  assert.equal((await db.query("select id from event_subscriptions")).length, 0);
});
