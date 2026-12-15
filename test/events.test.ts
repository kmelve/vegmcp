import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";

// The extension is offered only with a history log; a fake address is enough here,
// since the tests pass their own in-memory database.
process.env.VEGMCP_DEMO = "1";
process.env.DATABASE_URL = "postgres://unused.invalid/db";
// No usage counts written to the fake address; test/usage.test.ts covers them.
process.env.VEGMCP_USAGE = "off";
const { SCHEMA } = await import("../agent/lib/history");
const ev = await import("../agent/lib/events");
const { answerEvents } = await import("../agent/lib/events-endpoint");
const { handleAppRequest } = await import("../agent/lib/app-server");

type Db = import("../agent/lib/history").Db;

async function fresh() {
  const pg = new PGlite();
  await pg.exec(SCHEMA);
  const db: Db = { query: async (t, p) => (await pg.query(t, p as any[])).rows as any };
  return db;
}

let clock = Date.parse("2026-12-11T08:00:00Z");
async function change(db: Db, kind: string, id: string, name: string, from: string | null, to: string, event = "status_changed") {
  clock += 60_000;
  await db.query(
    "insert into road_events (at, kind, item_id, name, road, event, from_state, to_state, text) values ($1,$2,$3,$4,'E134',$5,$6,$7,'melding')",
    [new Date(clock), kind, id, name, event, from, to],
  );
}

test("events/list names both event types, webhook and poll, with schemas", () => {
  const { events, resultType } = ev.listEvents();
  assert.equal(resultType, "complete");
  assert.deepEqual(events.map((e) => e.name), ["pass.status_changed", "tunnel.status_changed"]);
  for (const e of events) {
    assert.deepEqual(e.delivery, ["webhook", "poll"]);
    assert.equal(e.inputSchema.type, "object");
    assert.ok(e.payloadSchema.required.includes("to"));
  }
});

test("a null cursor starts from now; later polls get only new status changes", async () => {
  const db = await fresh();
  await change(db, "pass", "haukelifjell", "Haukelifjell", "open", "closed");
  const first = await ev.pollEvents(db, { name: "pass.status_changed", cursor: null });
  assert.deepEqual(first.events, [], "nothing from before the first poll");
  assert.equal(first.hasMore, false);
  assert.equal(first.nextPollMs, ev.NEXT_POLL_MS);

  await change(db, "pass", "haukelifjell", "Haukelifjell", "closed", "convoy");
  await change(db, "pass", "haukelifjell", "Haukelifjell", "convoy", "convoy", "messages_changed");
  await change(db, "tunnel", "tunnel-1", "Oslofjordtunnelen", "open", "closed");
  const next = await ev.pollEvents(db, { name: "pass.status_changed", cursor: first.cursor });
  assert.equal(next.events.length, 1, "message edits and tunnels are left out");
  const [e] = next.events;
  assert.match(e.eventId, /^road-event-\d+$/);
  assert.equal(e.name, "pass.status_changed");
  assert.deepEqual(Object.keys(e.data).sort(), ["from", "id", "kind", "name", "road", "source", "to"]);
  assert.equal(e.data.from, "closed");
  assert.equal(e.data.to, "convoy");
  assert.ok(!("text" in e.data), "no message text in the payload");

  const again = await ev.pollEvents(db, { name: "pass.status_changed", cursor: next.cursor });
  assert.deepEqual(again.events, [], "the same event is never sent twice");

  const tunnels = await ev.pollEvents(db, { name: "tunnel.status_changed", cursor: first.cursor });
  assert.equal(tunnels.events[0].data.name, "Oslofjordtunnelen");
});

test("filters by item (id or name) and by new state", async () => {
  const db = await fresh();
  const { cursor } = await ev.pollEvents(db, { name: "pass.status_changed", cursor: null });
  await change(db, "pass", "haukelifjell", "Haukelifjell", "open", "closed");
  await change(db, "pass", "filefjell", "Filefjell", "open", "convoy");
  await change(db, "pass", "filefjell", "Filefjell", "convoy", "open");
  const byName = await ev.pollEvents(db, { name: "pass.status_changed", cursor, arguments: { passes: ["Filefjell"] } });
  assert.deepEqual(byName.events.map((e) => e.data.to), ["convoy", "open"]);
  const byId = await ev.pollEvents(db, { name: "pass.status_changed", cursor, arguments: { passes: ["haukelifjell"] } });
  assert.equal(byId.events.length, 1);
  const closures = await ev.pollEvents(db, { name: "pass.status_changed", cursor, arguments: { states: ["closed", "convoy"] } });
  assert.deepEqual(closures.events.map((e) => e.data.to), ["closed", "convoy"]);
});

test("maxEvents pages with hasMore; maxAgeMs drops old events and marks the gap", async () => {
  const db = await fresh();
  const { cursor } = await ev.pollEvents(db, { name: "pass.status_changed", cursor: null });
  for (let i = 0; i < 5; i++) await change(db, "pass", `p${i}`, `Pass ${i}`, "open", "closed");
  const page1 = await ev.pollEvents(db, { name: "pass.status_changed", cursor, maxEvents: 3 });
  assert.equal(page1.events.length, 3);
  assert.equal(page1.hasMore, true);
  const page2 = await ev.pollEvents(db, { name: "pass.status_changed", cursor: page1.cursor, maxEvents: 3 });
  assert.equal(page2.events.length, 2);
  assert.equal(page2.hasMore, false);

  const now = new Date(clock + 30_000);
  const recent = await ev.pollEvents(db, { name: "pass.status_changed", cursor, maxAgeMs: 60_000 }, now);
  assert.equal(recent.events.length, 1, "only the change from the last minute");
  assert.equal(recent.truncated, true);
});

test("bad input gives the spec's errors", async () => {
  const db = await fresh();
  await assert.rejects(ev.pollEvents(db, { name: "weather.changed", cursor: null }), (e: any) => e.code === ev.NOT_FOUND);
  await assert.rejects(ev.pollEvents(db, { name: "pass.status_changed", cursor: "abc" }), (e: any) => e.code === ev.INVALID_PARAMS);
  await assert.rejects(
    ev.pollEvents(db, { name: "pass.status_changed", cursor: null, arguments: { tunnels: ["x"] } }),
    (e: any) => e.code === ev.INVALID_PARAMS,
  );
  await assert.rejects(
    ev.pollEvents(db, { name: "pass.status_changed", cursor: null, arguments: { states: ["melted"] } }),
    (e: any) => e.code === ev.INVALID_PARAMS,
  );
  const reset = await ev.pollEvents(db, { name: "pass.status_changed", cursor: "e1.999" });
  assert.equal(reset.truncated, true, "a cursor past the log's end starts again from now");
});

const post = (body: unknown) =>
  new Request("http://local/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify(body),
  });

test("the endpoint answers events/* and leaves everything else to the SDK", async () => {
  const db = await fresh();
  const withDb = async <T>(fn: (d: Db) => Promise<T>) => fn(db);
  const list = await (await answerEvents(post({ jsonrpc: "2.0", id: 1, method: "events/list" }), withDb))!.json();
  assert.equal(list.result.events.length, 2);
  const poll = await (await answerEvents(post({ jsonrpc: "2.0", id: 2, method: "events/poll", params: { name: "pass.status_changed", cursor: null } }), withDb))!.json();
  assert.equal(poll.id, 2);
  assert.match(poll.result.cursor, /^e1\.\d+$/);
  const stream = await (await answerEvents(post({ jsonrpc: "2.0", id: 3, method: "events/stream", params: { name: "pass.status_changed" } }), withDb))!.json();
  assert.equal(stream.error.code, -32026);
  const unknown = await (await answerEvents(post({ jsonrpc: "2.0", id: 4, method: "events/poll", params: { name: "nope" } }), withDb))!.json();
  assert.equal(unknown.error.code, -32023);
  const broken = async () => {
    throw new Error("connect ECONNREFUSED secret-host");
  };
  const down = await (await answerEvents(post({ jsonrpc: "2.0", id: 5, method: "events/poll", params: { name: "pass.status_changed", cursor: null } }), broken))!.json();
  assert.equal(down.error.code, -32603);
  assert.doesNotMatch(down.error.message, /secret-host/, "no connection details in the answer");
  assert.equal(await answerEvents(post({ jsonrpc: "2.0", id: 6, method: "tools/list" }), withDb), null);
});

test("initialize advertises the extension when the history log is set up", async () => {
  const res = await handleAppRequest(
    post({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } },
    }),
    "<html></html>",
  );
  const body = await res.json();
  assert.deepEqual(body.result.capabilities.extensions, { "io.modelcontextprotocol/events": {} });
  assert.deepEqual(body.result.capabilities.events, {}, "the top-level capability ChatGPT looks for");
  assert.ok(body.result.capabilities.tools, "tools still advertised");
});
