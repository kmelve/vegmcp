import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";

const h = await import("../agent/lib/history");
const w = await import("../agent/lib/web-source");
const datex = await import("../agent/lib/datex");
const q = await import("../agent/lib/queries");
const { hashMessages } = await import("../agent/lib/changes");

type Item = import("../agent/lib/queries").HistoryItem;
const pass = (id: string, state: string, text = "Åpen", extra: Partial<Item> = {}): Item =>
  ({ kind: "pass", id, name: id, road: "Rv7", state, text, source: "datex", ...extra });
const tunnel = (id: string, state: string): Item => ({ kind: "tunnel", id, name: id, road: "E39", state, text: "Åpen", source: "pilot" });

async function db() {
  const pg = new PGlite();
  const d: import("../agent/lib/history").Db = { query: async (t, p) => (await pg.query(t, p as any[])).rows as any };
  return { pg, d };
}

test("diffHistory: new, status change, message change, nothing else", () => {
  const st = [
    { kind: "pass", item_id: "a", name: "a", road: "Rv7", state: "open", hash: hashMessages(["Åpen"]) },
    { kind: "pass", item_id: "b", name: "b", road: "Rv7", state: "open", hash: hashMessages(["Åpen"]) },
    { kind: "pass", item_id: "c", name: "c", road: "Rv7", state: "open", hash: hashMessages(["Åpen"]) },
  ];
  const ev = h.diffHistory(st, [pass("a", "open"), pass("b", "closed", "Stengt"), pass("c", "open", "Åpen. Glatt veg"), pass("d", "convoy")], { tunnelsRead: true });
  assert.deepEqual(ev.map((e) => [e.item.id, e.event, e.fromState]), [
    ["b", "status_changed", "open"],
    ["c", "messages_changed", "open"],
    ["d", "first_seen", null],
  ]);
});

test("diffHistory: a pass that drops out is gone, but a mostly empty read is a failed read", () => {
  const st = ["a", "b", "c", "d"].map((id) => ({ kind: "pass", item_id: id, name: id, road: "Rv7", state: "open", hash: hashMessages(["Åpen"]) }));
  const one = h.diffHistory(st, ["a", "b", "c"].map((id) => pass(id, "open")), { tunnelsRead: true });
  assert.deepEqual(one.map((e) => [e.item.id, e.event]), [["d", "gone"]]);
  const most = h.diffHistory(st, [pass("a", "open")], { tunnelsRead: true });
  assert.equal(most.length, 0);
});

test("diffHistory: tunnels aren't gone when the tunnel page wasn't read", () => {
  const st = [{ kind: "tunnel", item_id: "t1", name: "t1", road: "E39", state: "open", hash: hashMessages(["Åpen"]) }];
  assert.equal(h.diffHistory(st, [], { tunnelsRead: false }).length, 0);
  assert.equal(h.diffHistory(st, [tunnel("t2", "open")], { tunnelsRead: true }).filter((e) => e.event === "gone").length, 1);
});

test("recordHistory: logs changes only, keeps since, and closure length comes out of state_periods", async () => {
  const { pg, d } = await db();
  const t0 = new Date("2026-12-11T08:07:00Z");
  const r0 = await h.recordHistory(d, { items: [pass("hardangervidda", "open"), tunnel("t1", "open")], tunnelsRead: true }, t0);
  assert.equal(r0.byKind.first_seen, 2);
  assert.equal(r0.forecastSamples, 0);

  const t1 = new Date("2026-12-11T08:22:00Z");
  const r1 = await h.recordHistory(d, { items: [pass("hardangervidda", "open"), tunnel("t1", "open")], tunnelsRead: true }, t1);
  assert.equal(r1.events, 0);

  const t2 = new Date("2026-12-11T09:07:00Z");
  const f = { hours: 6, closureRiskPercent: 86 };
  const r2 = await h.recordHistory(d, { items: [pass("hardangervidda", "closed", "Stengt", { forecast: f }), tunnel("t1", "open")], tunnelsRead: true }, t2);
  assert.equal(r2.byKind.status_changed, 1);
  assert.equal(r2.forecastSamples, 1, "minute 07 is the hourly forecast sample");

  const t3 = new Date("2026-12-11T13:37:00Z");
  await h.recordHistory(d, { items: [pass("hardangervidda", "open"), tunnel("t1", "open")], tunnelsRead: true }, t3);

  const ev = (await pg.query<any>("select event, from_state, to_state, closure_risk from road_events where item_id = 'hardangervidda' order by id")).rows;
  assert.deepEqual(ev.map((e) => [e.event, e.from_state, e.to_state]), [["first_seen", null, "open"], ["status_changed", "open", "closed"], ["status_changed", "closed", "open"]]);
  assert.equal(ev[1].closure_risk, 86);

  const st = (await pg.query<any>("select since, seen_at from road_state where kind = 'tunnel'")).rows[0];
  assert.equal(new Date(st.since).toISOString(), t0.toISOString(), "an unchanged tunnel keeps its since");
  assert.equal(new Date(st.seen_at).toISOString(), t3.toISOString());

  const closed = (await pg.query<any>("select start_known, extract(epoch from duration)/3600 as hours from state_periods where item_id = 'hardangervidda' and state = 'closed'")).rows[0];
  assert.equal(closed.start_known, true);
  assert.equal(Number(closed.hours), 4.5);
  await pg.close();
});

test("recordHistory: stores where each item is, and a read without a place keeps the old one", async () => {
  const { pg, d } = await db();
  await h.recordHistory(d, { items: [pass("haukelifjell", "open", "Åpen", { lat: 59.81, lon: 7.2 })], tunnelsRead: false }, new Date("2026-12-11T08:07:00Z"));
  await h.recordHistory(d, { items: [pass("haukelifjell", "open")], tunnelsRead: false }, new Date("2026-12-11T08:22:00Z"));
  const st = (await pg.query<any>("select lat, lon from road_state where item_id = 'haukelifjell'")).rows[0];
  assert.deepEqual([Number(st.lat), Number(st.lon)], [59.81, 7.2]);
  await pg.close();
});

test("recordHistory: adds the place columns to a road_state made before they existed", async () => {
  const { pg, d } = await db();
  await pg.exec("create table road_state (kind text not null, item_id text not null, name text not null, road text not null, state text not null, hash text not null, since timestamptz not null, seen_at timestamptz not null, primary key (kind, item_id))");
  await h.recordHistory(d, { items: [pass("a", "open", "Åpen", { lat: 60.4, lon: 7.6 })], tunnelsRead: false }, new Date("2026-12-11T08:07:00Z"));
  const st = (await pg.query<any>("select lat from road_state where item_id = 'a'")).rows[0];
  assert.equal(Number(st.lat), 60.4);
  await pg.close();
});

test("recordHistory: a failing write leaves nothing half done", async () => {
  const { pg, d } = await db();
  await h.recordHistory(d, { items: [pass("a", "open")], tunnelsRead: false }, new Date("2026-12-11T08:07:00Z"));
  let n = 0;
  const failing: typeof d = { query: async (t, p) => { if (/insert into road_events/.test(t) && n++ > 0) throw new Error("boom"); return d.query(t, p); } };
  await assert.rejects(h.recordHistory(failing, { items: [pass("a", "closed"), pass("b", "open")], tunnelsRead: false }, new Date("2026-12-11T08:22:00Z")));
  const ev = (await pg.query<any>("select count(*)::int as n from road_events")).rows[0].n;
  const st = (await pg.query<any>("select state from road_state where item_id = 'a'")).rows[0].state;
  assert.equal(ev, 1);
  assert.equal(st, "open");
  await pg.close();
});

test("historyItems: passes carry their source and forecast, tunnels come along, sample data is never logged", async () => {
  const rows = [
    { id: "1", name: "Hardangervidda", road: "Rv. 7", status: "Stengt", notes: [], source: "datex" as const, forecast: { hours: 6, closureRiskPercent: 86 } },
    { id: "2", name: "Umbukta", road: "E12", status: "Åpen", notes: [] },
  ];
  const passes = w.toWebPasses(rows);
  datex.setCacheForTests({ fetchedAt: Date.now(), messages: w.webPassesToMessages(passes), demo: false, web: { passes } });
  const r = await q.historyItems();
  assert.ok(r);
  assert.deepEqual(r.items.map((i) => [i.id, i.state, i.source, i.forecast?.closureRiskPercent]), [
    ["hardangervidda", "closed", "datex", 86],
    ["vegvesen-2", "open", "pilot", undefined],
  ]);
  assert.equal(r.tunnelsRead, false);
  datex.setCacheForTests({ fetchedAt: Date.now(), messages: [], demo: true });
  assert.equal(await q.historyItems(), null);
});

test("runHistory does nothing without DATABASE_URL", async () => {
  const before = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  assert.equal(await h.runHistory(), null);
  if (before) process.env.DATABASE_URL = before;
});

test("withRetry: tries once more when the connection drops, never for other errors", async () => {
  const conn = Object.assign(new Error("write CONNECTION_CLOSED"), { code: "CONNECTION_CLOSED" });
  let calls = 0;
  const ok = await h.withRetry(async () => {
    calls++;
    if (calls === 1) throw conn;
    return "written";
  }, 0);
  assert.equal(ok, "written");
  assert.equal(calls, 2);

  calls = 0;
  await assert.rejects(h.withRetry(async () => { calls++; throw conn; }, 0), /CONNECTION_CLOSED/);
  assert.equal(calls, 2, "gives up after the second try");

  calls = 0;
  const refused = Object.assign(new Error("relation does not exist"), { code: "42P01" });
  await assert.rejects(h.withRetry(async () => { calls++; throw refused; }, 0), /relation/);
  assert.equal(calls, 1, "a query the database refused is not retried");
  assert.equal(h.isConnectionError(refused), false);
  assert.equal(h.isConnectionError(null), false);
});
