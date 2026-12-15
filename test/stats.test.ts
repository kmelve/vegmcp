import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";

const s = await import("../web/src/lib/stats");
const u = await import("../agent/lib/usage");

const SECRET = "test-only-password-123";
const base = (over: Partial<Parameters<typeof s.decide>[0]> = {}) => ({
  secret: SECRET, method: "GET", cookie: undefined, key: "k1", attempts: new s.Attempts(), ...over,
});

test("the stats page refuses everyone until a long enough password is set", () => {
  assert.equal(s.statsSecret({}), null);
  assert.equal(s.statsSecret({ VEGMCP_STATS_PASSWORD: "" }), null);
  assert.equal(s.statsSecret({ VEGMCP_STATS_PASSWORD: "short" }), null);
  assert.equal(s.statsSecret({ VEGMCP_STATS_PASSWORD: SECRET }), SECRET);
  for (const method of ["GET", "POST"]) {
    assert.deepEqual(s.decide(base({ secret: null, method, form: { password: "" }, cookie: s.sessionToken("") })), { kind: "refuse" });
  }
});

test("a right password signs in with a cookie that isn't the password", () => {
  const d = s.decide(base({ method: "POST", form: { password: SECRET } }));
  assert.equal(d.kind, "signed-in");
  const token = (d as { token: string }).token;
  assert.ok(!token.includes(SECRET));
  assert.deepEqual(s.decide(base({ cookie: token })), { kind: "show" });
  assert.equal(s.decide(base({ cookie: "nope" })).kind, "form");
  assert.equal(s.decide(base()).kind, "form");
  // Changing the password signs old cookies out.
  assert.equal(s.decide(base({ secret: "another-password-456", cookie: token })).kind, "form");
  assert.deepEqual(s.decide(base({ method: "POST", form: { action: "signout" } })), { kind: "signed-out" });
});

test("wrong passwords are limited per visitor and in total", () => {
  const attempts = new s.Attempts(5, 30, 15 * 60_000);
  const t0 = 1_000_000;
  const tryWith = (key: string, password: string, now = t0) => s.decide(base({ method: "POST", form: { password }, key, attempts, now }));
  for (let i = 0; i < 5; i++) assert.deepEqual(tryWith("a", "wrong"), { kind: "form", status: 401, error: "wrong" });
  // Blocked even with the right password, until the window has passed.
  assert.deepEqual(tryWith("a", SECRET), { kind: "form", status: 429, error: "blocked" });
  assert.equal(tryWith("a", SECRET, t0 + 15 * 60_000 + 1).kind, "signed-in");
  // Many visitors together hit the total limit.
  const all = new s.Attempts(5, 30, 15 * 60_000);
  for (let i = 0; i < 30; i++) s.decide(base({ method: "POST", form: { password: "x" }, key: `v${i}`, attempts: all, now: t0 }));
  assert.equal(s.decide(base({ method: "POST", form: { password: SECRET }, key: "new", attempts: all, now: t0 })).kind, "form");
});

test("visitor keys are short hashes, not the address", () => {
  const key = s.visitorKey(new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }));
  assert.match(key, /^[0-9a-f]{16}$/);
  assert.ok(!key.includes("203"));
  assert.equal(s.daysOf("30"), 30);
  assert.equal(s.daysOf("31"), 7);
  assert.equal(s.daysOf(null), 7);
});

test("stats read only totals from the usage tables", async () => {
  const pg = new PGlite();
  const db = { query: async (t: string, p?: unknown[]) => (await pg.query(t, p as any[])).rows as any };
  const empty = await s.loadStats(db, 7);
  assert.equal(empty.ready, false);

  const buffer = new u.UsageBuffer();
  const caller = (ip: string) => u.callerOf(new Request("https://vegmcp.no/mcp", { method: "POST", headers: { "x-forwarded-for": ip, "user-agent": "claude-user" } }));
  buffer.connected(caller("198.51.100.1"), { name: "claude-ai", version: "1" });
  buffer.connected(caller("198.51.100.2"), { name: "openai-mcp", version: "1" });
  buffer.called(caller("198.51.100.1"), "mountain_pass_status", "trip_planning", [{ kind: "pass", name: "Haukelifjell" }]);
  buffer.called(caller("198.51.100.1"), "mountain_pass_status", undefined, [{ kind: "pass", name: "Haukelifjell" }]);
  buffer.called(caller("198.51.100.2"), "trip_check", "commute", [{ kind: "road", name: "E6" }]);
  await buffer.write(db);

  const st = await s.loadStats(db, 7);
  assert.equal(st.ready, true);
  assert.equal(st.totals.calls, 3);
  assert.equal(st.totals.clients, 2);
  assert.equal(st.totals.visitorDays, 2);
  assert.deepEqual(st.items.map((r) => [r.name, r.calls, r.visitorDays]), [["Haukelifjell", 2, 1], ["E6", 1, 1]]);
  assert.deepEqual(st.clients.map((r) => [r.client, r.calls]), [["claude-ai", 2], ["openai-mcp", 1]]);
  assert.deepEqual(st.intents.map((r) => r.intent).sort(), ["(none)", "commute", "trip_planning"]);
  assert.deepEqual(st.tools.map((r) => [r.tool, r.calls]), [["mountain_pass_status", 2], ["trip_check", 1]]);
  const json = JSON.stringify(st);
  assert.ok(!json.includes("198.51.100"), "no addresses");
  assert.ok(!/"visitor"/.test(json), "no visitor codes");
});
