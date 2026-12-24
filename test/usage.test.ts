import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";

process.env.VEGMCP_DEMO = "1";
delete process.env.DATABASE_URL;
const u = await import("../agent/lib/usage");
const { handleAppRequest } = await import("../agent/lib/app-server");
const { clearAnswerCache } = await import("../agent/lib/answer-cache");

type Db = import("../agent/lib/history").Db;

const IP = "203.0.113.7";
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://vegmcp.no/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "x-forwarded-for": `${IP}, 10.0.0.1`, "user-agent": "Claude-User/1.0", ...headers },
    body: JSON.stringify(body),
  });
const call = (buffer: InstanceType<typeof u.UsageBuffer>, name: string, args: Record<string, unknown>, headers?: Record<string, string>) =>
  handleAppRequest(post({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } }, headers), "<html></html>", undefined, buffer).then((r) => r.json());

async function fresh() {
  const pg = new PGlite();
  const db: Db = { query: async (t, p) => (await pg.query(t, p as any[])).rows as any };
  return db;
}

test("every hosted tool offers intent as an optional list, and says it changes nothing", async () => {
  const res = await handleAppRequest(post({ jsonrpc: "2.0", id: 1, method: "tools/list" }), "<html></html>", undefined, null);
  const { result } = await res.json();
  assert.ok(result.tools.length >= 9);
  for (const t of result.tools) {
    const intent = t.inputSchema.properties.intent;
    assert.ok(intent, `${t.name} has intent`);
    assert.deepEqual(intent.enum, [...u.INTENTS]);
    assert.ok(!(t.inputSchema.required ?? []).includes("intent"), `${t.name}: intent is optional`);
    assert.match(intent.description, /doesn't change the answer/);
    assert.match(intent.description, /only when the user has said/);
    assert.match(intent.description, /leave it out: don't pick one to match the tool/);
  }
});

test("intent doesn't change the answer, and a value outside the list doesn't fail the call", async () => {
  clearAnswerCache();
  const buffer = new u.UsageBuffer();
  const a = await call(buffer, "mountain_pass_status", { pass: "Hardangervidda" });
  const b = await call(buffer, "mountain_pass_status", { pass: "Hardangervidda", intent: "cabin_holiday" });
  const c = await call(buffer, "mountain_pass_status", { pass: "Hardangervidda", intent: "I'm driving to my cabin at Geilo on Friday" });
  assert.ok(!a.result.isError && !b.result.isError && !c.result.isError);
  assert.deepEqual(b.result.structuredContent, a.result.structuredContent);
  assert.deepEqual(c.result.structuredContent, a.result.structuredContent);
  const keys = [...buffer.calls.keys()].join("\n");
  assert.match(keys, /"cabin_holiday"/);
  assert.doesNotMatch(keys, /Geilo|cabin at/, "free text never kept");
});

test("counts the client, tool and pass names, never times, points or the caller's address", async () => {
  clearAnswerCache();
  const buffer = new u.UsageBuffer();
  await handleAppRequest(
    post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-ai", version: "0.1.0" } } }),
    "<html></html>",
    undefined,
    buffer,
  );
  await call(buffer, "trip_check", { roads: ["Rv 7", "e16", "not a road"], departure: "2026-12-18T15:30:00+01:00", intent: "trip_planning" });
  await call(buffer, "road_messages", { roads: ["E134"], near: { lat: 59.87654, lon: 6.12345 } });
  await call(buffer, "mountain_pass_status", { pass: "Narnia" });
  const keys = [...buffer.calls.keys()].map((k) => JSON.parse(k) as string[]);
  const kept = JSON.stringify([...buffer.calls.keys(), ...buffer.sessions.values()]);
  for (const k of keys) assert.equal(k[3], "claude-ai", "calls are put down to the client that connected");
  const trip = keys.filter((k) => k[4] === "trip_check");
  assert.deepEqual(trip.filter((k) => k[6] === "road").map((k) => k[7]), ["Rv7", "E16"]);
  assert.ok(trip.every((k) => k[5] === "trip_planning"));
  assert.ok(keys.some((k) => k[4] === "road_messages" && k[7] === "E134" && k[5] === "(none)"));
  assert.ok(keys.some((k) => k[4] === "mountain_pass_status" && k[7] === "(not found)"), "an unknown pass is counted, not its name");
  for (const secret of ["2026-12-18", "15:30", "59.87", "6.12", IP, "Claude-User/1.0", "Narnia", "not a road"]) assert.ok(!kept.includes(secret), `doesn't keep ${secret}`);
  assert.deepEqual([...buffer.sessions.values()].map((s) => [s.client, s.version]), [["claude-ai", "0.1.0"]]);
});

test("vegmcp.no's own pages count apart, with no visitor id; WebMCP counts as an assistant", async () => {
  clearAnswerCache();
  const buffer = new u.UsageBuffer();
  await call(buffer, "mountain_pass_status", {}, { "user-agent": "vegmcp-web (front page board)" });
  await call(buffer, "mountain_pass_status", {}, { "user-agent": "Mozilla/5.0", origin: "https://vegmcp.no" });
  await call(buffer, "mountain_pass_status", {}, { "user-agent": "Mozilla/5.0", origin: "https://vegmcp.no", "x-vegmcp-from": "webmcp" });
  const keys = [...buffer.calls].map(([k, n]) => [JSON.parse(k) as string[], n] as const);
  const site = keys.find(([k]) => k[1] === "website")!;
  assert.deepEqual([site[0][2], site[0][3], site[1]], ["website", "vegmcp.no", 2]);
  const webmcp = keys.find(([k]) => k[1] === "assistant")!;
  assert.equal(webmcp[0][3], "ua:webmcp");
});

test("writes the counts with a daily salted visitor id, adds up, and drops old salts", async () => {
  const db = await fresh();
  let now = new Date("2026-12-15T09:08:00Z");
  const buffer = new u.UsageBuffer(() => now);
  const caller = u.callerOf(post({}));
  buffer.connected(caller, { name: "claude-ai", version: "1" });
  buffer.called(caller, "crossing_window", "trip_planning", [{ kind: "pass", name: "Hardangervidda" }]);
  buffer.called(caller, "crossing_window", "trip_planning", [{ kind: "pass", name: "Hardangervidda" }]);
  await db.query("create table if not exists usage_salts (day date primary key, salt text not null)");
  await db.query("insert into usage_salts values ('2026-12-01', 'old')");
  await buffer.write(db);
  assert.equal(buffer.size, 0);
  buffer.called(caller, "crossing_window", "trip_planning", [{ kind: "pass", name: "Hardangervidda" }]);
  await buffer.write(db);
  const rows = await db.query<{ visitor: string; client: string; calls: number }>("select visitor, client, calls from usage_calls");
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.calls, 3);
  assert.equal(rows[0]!.client, "claude-ai");
  assert.match(rows[0]!.visitor, /^[0-9a-f]{16}$/);
  assert.ok(!caller.inner.startsWith(rows[0]!.visitor), "the stored id isn't the unsalted hash");
  const [s] = await db.query<{ visitor: string }>("select visitor from usage_sessions");
  assert.equal(s!.visitor, rows[0]!.visitor, "sessions and calls share the day's id");
  assert.deepEqual((await db.query<{ day: string }>("select day::text from usage_salts order by day")).map((r) => r.day), ["2026-12-15"]);
  const [top] = await db.query<{ item: string; calls: number; visitors: number }>("select item, calls, visitors from usage_top_items");
  assert.deepEqual(top, { item: "Hardangervidda", calls: 3, visitors: 1 });
  // Next day: a new salt, so the same caller gets an id that can't be matched to yesterday's.
  now = new Date("2026-12-16T09:08:00Z");
  buffer.called(caller, "crossing_window", undefined, [{ kind: "pass", name: "Hardangervidda" }]);
  await buffer.write(db);
  const ids = await db.query<{ day: string; visitor: string }>("select day::text, visitor from usage_calls order by day");
  assert.equal(ids.length, 2);
  assert.notEqual(ids[0]!.visitor, ids[1]!.visitor);
  const [v] = await db.query<{ visitors: number }>("select count(*)::int as visitors from usage_visitors_per_day");
  assert.equal(v!.visitors, 2);
});

test("a failed write keeps the counts for the next try", async () => {
  const buffer = new u.UsageBuffer();
  buffer.called(u.callerOf(post({})), "pass_profile", undefined, [{ kind: "pass", name: "Strynefjellet" }]);
  const broken: Db = { query: async () => { throw Object.assign(new Error("down"), { code: "ECONNREFUSED" }); } };
  await assert.rejects(buffer.write(broken));
  assert.equal(buffer.size, 1);
  const db = await fresh();
  await buffer.write(db);
  assert.equal((await db.query<{ calls: number }>("select calls from usage_calls"))[0]!.calls, 1);
});

test("writes only while the database is likely awake, or after 50 minutes", () => {
  let now = new Date("2026-12-15T09:00:00Z");
  const buffer = new u.UsageBuffer(() => now);
  assert.equal(buffer.due(), false, "nothing to write");
  buffer.called(u.callerOf(post({})), "pass_profile", undefined, []);
  assert.equal(buffer.due(new Date("2026-12-15T09:03:00Z")), false);
  assert.equal(buffer.due(new Date("2026-12-15T09:08:00Z")), true, "minutes 7-13, after the history job");
  assert.equal(buffer.due(new Date("2026-12-15T09:24:00Z")), true);
  assert.equal(buffer.due(new Date("2026-12-15T09:30:00Z")), false);
  assert.equal(buffer.due(new Date("2026-12-15T09:51:00Z")), true, "waited over 50 minutes");
  now = new Date("2026-12-15T09:08:00Z");
  buffer.lastWrite = now.getTime() - 60_000;
  assert.equal(buffer.due(new Date("2026-12-15T09:09:00Z")), false, "not twice in one window");
});

test("caps how many counts wait in memory", () => {
  const buffer = new u.UsageBuffer();
  const caller = u.callerOf(post({}));
  for (let i = 0; i < u.UsageBuffer.MAX_KEYS + 10; i++) buffer.called(caller, "road_messages", undefined, [{ kind: "road", name: `E${i}` }]);
  assert.equal(buffer.size, u.UsageBuffer.MAX_KEYS);
  assert.equal(buffer.dropped, 10);
});

test("writes many rows in one statement per table, in a fixed order", async () => {
  const db = await fresh();
  const seen: string[] = [];
  const spy: Db = { query: async (t, p) => (seen.push(t), db.query(t, p)) };
  const buffer = new u.UsageBuffer(() => new Date("2026-12-15T09:08:00Z"));
  for (let i = 0; i < 30; i++) {
    const caller = u.callerOf(post({}, { "x-forwarded-for": `198.51.100.${i}` }));
    buffer.connected(caller, { name: `client-${i % 3}`, version: "1" });
    buffer.called(caller, "road_messages", "commute", [{ kind: "road", name: `E${100 + i}` }, { kind: "road", name: "E6" }]);
  }
  await buffer.write(spy);
  assert.equal(seen.filter((t) => /insert into usage_calls/.test(t)).length, 1);
  assert.equal(seen.filter((t) => /insert into usage_sessions/.test(t)).length, 1);
  const [n] = await db.query<{ rows: number; calls: number }>("select count(*)::int as rows, sum(calls)::int as calls from usage_calls");
  assert.deepEqual(n, { rows: 60, calls: 60 });
  const [e6] = await db.query<{ calls: number; visitors: number }>("select calls, visitors from usage_top_items where item = 'E6'");
  assert.deepEqual(e6, { calls: 30, visitors: 30 });
  // A second write from the same instance doesn't set up the tables again.
  seen.length = 0;
  buffer.called(u.callerOf(post({})), "pass_profile", undefined, [{ kind: "pass", name: "Strynefjellet" }]);
  await buffer.write(spy);
  assert.ok(!seen.some((t) => /create table/.test(t)));
});

test("writes work through postgres.js, which JSON-encodes a parameter typed jsonb a second time", async () => {
  // postgres.js asks the server for each parameter's type and runs JSON.stringify on a jsonb one,
  // so a JSON string sent as `$1::jsonb` arrives as a jsonb string, not an array. PGlite doesn't do
  // this, so mimic it: the write must pass its rows as text and cast them itself.
  const db = await fresh();
  const like: Db = {
    query: (t, p) => db.query(t, p?.map((v, i) => (t.includes(`$${i + 1}::jsonb`) ? JSON.stringify(v) : v))),
  };
  const buffer = new u.UsageBuffer(() => new Date("2026-12-15T09:08:00Z"));
  const caller = u.callerOf(post({}));
  buffer.connected(caller, { name: "claude-ai", version: "1" });
  buffer.called(caller, "pass_profile", "trip_planning", [{ kind: "pass", name: "Strynefjellet" }]);
  await buffer.write(like);
  const [n] = await db.query<{ calls: number }>("select sum(calls)::int as calls from usage_calls");
  assert.equal(n!.calls, 1);
  const [s] = await db.query<{ n: number }>("select count(*)::int as n from usage_sessions");
  assert.equal(s!.n, 1);
});

test("counts every MCP method per client, events by name and size band, never free text", async () => {
  clearAnswerCache();
  const buffer = new u.UsageBuffer();
  const send = (body: unknown) => handleAppRequest(post(body), "<html></html>", undefined, buffer);
  await send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "poller", version: "2" } } });
  await send({ jsonrpc: "2.0", method: "notifications/initialized" });
  await send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  await send({ jsonrpc: "2.0", id: 3, method: "events/poll", params: { name: "pass.status_changed", cursor: null } });
  await send({ jsonrpc: "2.0", id: 4, method: "events/poll", params: { name: "tunnel.status_changed", cursor: null, arguments: { tunnels: ["Lærdalstunnelen", "Oslofjordtunnelen"] } } });
  await send({ jsonrpc: "2.0", id: 5, method: "events/poll", params: { name: "my secret event", cursor: null } });
  await send({ jsonrpc: "2.0", id: 6, method: "drop table usage_calls" });
  const rows = [...buffer.methods].map(([k, n]) => [...(JSON.parse(k) as string[]).slice(3), n]);
  const has = (...want: unknown[]) => assert.ok(rows.some((r) => JSON.stringify(r) === JSON.stringify(want)), `counted ${want.join(" ")}: ${JSON.stringify(rows)}`);
  has("poller", "initialize", "", 1);
  has("poller", "notifications/initialized", "", 1);
  has("poller", "tools/list", "", 1);
  has("poller", "events/poll", "pass.status_changed · all", 1);
  has("poller", "events/poll", "tunnel.status_changed · 2-5", 1);
  has("poller", "events/poll", "(other) · all", 1);
  has("poller", "(other)", "", 1);
  const kept = JSON.stringify([...buffer.methods.keys()]);
  for (const secret of ["Lærdal", "Oslofjord", "secret", "drop table", IP]) assert.ok(!kept.includes(secret), `doesn't keep ${secret}`);
  assert.equal(buffer.calls.size, 0, "only tool calls go in the tool counts");
});

test("writes the method counts with the day's visitor id and adds them up", async () => {
  const db = await fresh();
  const now = new Date("2026-12-20T09:08:00Z");
  const buffer = new u.UsageBuffer(() => now);
  const caller = u.callerOf(post({}));
  buffer.connected(caller, { name: "poller", version: "2" });
  buffer.request(caller, "events/poll", { name: "pass.status_changed" });
  buffer.request(caller, "events/poll", { name: "pass.status_changed" });
  buffer.called(caller, "tunnel_status", undefined, [{ kind: "tunnel", name: "(all)" }]);
  await buffer.write(db);
  buffer.request(caller, "events/poll", { name: "pass.status_changed" });
  await buffer.write(db);
  const [m] = await db.query<{ visitor: string; client: string; method: string; detail: string; requests: number }>("select visitor, client, method, detail, requests from usage_methods");
  assert.deepEqual([m!.client, m!.method, m!.detail, m!.requests], ["poller", "events/poll", "pass.status_changed · all", 3]);
  const [c] = await db.query<{ visitor: string }>("select visitor from usage_calls");
  assert.equal(m!.visitor, c!.visitor, "methods and calls share the day's id");
  const [v] = await db.query<{ requests: number; visitors: number }>("select requests, visitors from usage_methods_by_client");
  assert.deepEqual(v, { requests: 3, visitors: 1 });
});

test("a failed write keeps the method counts too", async () => {
  const buffer = new u.UsageBuffer();
  buffer.request(u.callerOf(post({})), "tools/list", undefined);
  const broken: Db = { query: async () => { throw Object.assign(new Error("down"), { code: "ECONNREFUSED" }); } };
  await assert.rejects(buffer.write(broken));
  assert.equal(buffer.methods.size, 1);
});

test("an initialize gets a conversation id, and later requests are counted as steps of that conversation", async () => {
  clearAnswerCache();
  const buffer = new u.UsageBuffer();
  const send = (body: unknown, headers?: Record<string, string>) => handleAppRequest(post(body, headers), "<html></html>", undefined, buffer);
  const init = await send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-ai", version: "1" } } });
  assert.equal(init.status, 200);
  const id = init.headers.get("mcp-session-id");
  assert.match(id ?? "", /^vs1\.[0-9a-z]{6,8}\.[A-Za-z0-9_-]{16}$/);
  await send({ jsonrpc: "2.0", id: 2, method: "tools/list" }, { "mcp-session-id": id! });
  const call = await send({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "mountain_pass_status", arguments: { pass: "Hardangervidda" } } }, { "mcp-session-id": id! });
  assert.ok(!(await call.json()).result.isError, "a request with the id still works on the stateless server");
  await send({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "made up tool", arguments: {} } }, { "mcp-session-id": id! });
  // Ids vegmcp didn't hand out, or none, count no steps.
  await send({ jsonrpc: "2.0", id: 5, method: "tools/list" }, { "mcp-session-id": "somebody-elses-id" });
  await send({ jsonrpc: "2.0", id: 6, method: "tools/list" });
  const steps = [...buffer.steps].map(([k, n]) => [...(JSON.parse(k) as unknown[]).slice(2), n]);
  assert.deepEqual(steps.map((s) => s.slice(2, 4)), [["initialize", ""], ["tools/list", ""], ["tools/call", "mountain_pass_status"], ["tools/call", "(other)"]]);
  assert.ok(steps.every((s) => s[0] === "claude-ai" && s[1] === 0), "put down to the client, seconds rounded down to 10");
  const kept = JSON.stringify([...buffer.steps.keys()]);
  for (const secret of [id!, id!.split(".")[2]!, "made up tool", "Hardangervidda", IP]) assert.ok(!kept.includes(secret), `doesn't keep ${secret}`);
});

test("a conversation id from the future, over a day old or of another shape counts as none", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  const id = u.newSessionId(new Date("2026-12-21T11:59:23Z"));
  assert.deepEqual(u.sessionOf(id, now)?.offset, 30);
  assert.equal(u.sessionOf(u.newSessionId(new Date("2026-12-21T12:05:00Z")), now), null);
  assert.equal(u.sessionOf(u.newSessionId(new Date("2026-12-20T11:00:00Z")), now), null);
  assert.equal(u.sessionOf("vs1.zzzzzz.short", now), null);
  assert.equal(u.sessionOf(null, now), null);
  assert.notEqual(u.newSessionId(now), u.newSessionId(now));
});

test("writes conversation steps under the day's salted id and reads them back in order", async () => {
  const db = await fresh();
  let now = new Date("2026-12-21T09:08:00Z");
  const buffer = new u.UsageBuffer(() => now);
  const caller = u.callerOf(post({}));
  const id = u.newSessionId(now);
  buffer.connected(caller, { name: "claude-ai", version: "1" });
  const tools = ["mountain_pass_status", "crossing_window"];
  buffer.step(caller, u.sessionOf(id, now)!, "initialize", undefined, tools);
  now = new Date("2026-12-21T09:08:25Z");
  buffer.step(caller, u.sessionOf(id, now)!, "tools/call", "mountain_pass_status", tools);
  now = new Date("2026-12-21T09:09:10Z");
  buffer.step(caller, u.sessionOf(id, now)!, "tools/call", "crossing_window", tools);
  await buffer.write(db);
  const rows = await db.query<{ session: string; offset_s: number; tool: string }>("select session, offset_s, tool from usage_session_steps order by offset_s");
  assert.deepEqual(rows.map((r) => [r.offset_s, r.tool]), [[0, ""], [20, "mountain_pass_status"], [70, "crossing_window"]]);
  assert.match(rows[0]!.session, /^[0-9a-f]{16}$/);
  assert.ok(!rows.some((r) => id.includes(r.session)));
  const [c] = await db.query<{ conversations: number; with_tool_calls: number; tool_calls: number }>("select conversations, with_tool_calls, tool_calls from usage_conversations");
  assert.deepEqual(c, { conversations: 1, with_tool_calls: 1, tool_calls: 2 });
  const [t] = await db.query<{ tools: string }>("select tools from usage_session_tools");
  assert.equal(t!.tools, "mountain_pass_status > crossing_window");
});

test("a conversation step is written once, and a failed write doesn't double it", async () => {
  // Until Dec 24 write() never cleared the steps: every later write added them again, and
  // after a failed write they were put back on top of themselves, doubling each try until
  // the counts no longer fit in an int and every usage write failed.
  const db = await fresh();
  const now = new Date("2026-12-24T18:08:00Z");
  const buffer = new u.UsageBuffer(() => now);
  const caller = u.callerOf(post({}));
  buffer.connected(caller, { name: "claude-ai", version: "1" });
  const s = u.sessionOf(u.newSessionId(now), now)!;
  buffer.step(caller, s, "tools/call", "mountain_pass_status", ["mountain_pass_status"]);
  const broken: Db = { query: async () => { throw Object.assign(new Error("down"), { code: "ECONNREFUSED" }); } };
  for (let i = 0; i < 3; i++) await assert.rejects(buffer.write(broken));
  assert.deepEqual([...buffer.steps.values()], [1], "kept for the next try, not doubled");
  await buffer.write(db);
  assert.equal(buffer.steps.size, 0, "cleared once written");
  await buffer.write(db);
  const [c] = await db.query<{ tool_calls: number }>("select tool_calls from usage_conversations");
  assert.equal(c!.tool_calls, 1);
});

test("the usage report passes arrays the way postgres v4 takes them", async () => {
  // postgres 4 removed sql.array() and throws ARRAY_REMOVED when it's called; an array goes in as it is.
  const { readFile } = await import("node:fs/promises");
  const script = await readFile(new URL("../scripts/usage.ts", import.meta.url), "utf8");
  assert.ok(!/\bsql\.array\(/.test(script), "scripts/usage.ts calls no sql.array()");
  assert.match(script, /all\(\$\{\[\.\.\.SCRIPTED_CLIENTS\]\}\)/, "the scripted list goes in as a plain array");
});
