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

test("a closed stats page says why without giving the value away", () => {
  assert.equal(s.secretState({}), "unset");
  assert.equal(s.secretState({ VEGMCP_STATS_PASSWORD: "   \n" }), "unset");
  assert.equal(s.secretState({ VEGMCP_STATS_PASSWORD: "short-pass" }), "short");
  assert.equal(s.secretState({ VEGMCP_STATS_PASSWORD: SECRET }), "ok");
  // A pasted value with a line break at the end still opens the page, with the break left off.
  assert.equal(s.statsSecret({ VEGMCP_STATS_PASSWORD: `${SECRET}\n` }), SECRET);
  for (const why of Object.values(s.CLOSED_REASON)) {
    assert.ok(why.includes("VEGMCP_STATS_PASSWORD"));
    assert.ok(!/\d+ characters? long|short-pass/.test(why));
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

const c = await import("../web/src/lib/stats-cards");

test("share cards leave out small counts, unnamed apps and visitor counts", () => {
  const st = structuredClone(s.STATS_FIXTURE);
  st.items.push({ kind: "pass", name: "Lonelypass", calls: 4, visitorDays: 1 });
  st.items.unshift({ kind: "tunnel", name: "Smalltunnel", calls: 3, visitorDays: 1 });
  st.clients.unshift({ client: "ua:Bigbot", calls: 9999, visitorDays: 1 });
  for (const lang of ["nb", "en"] as const) {
    const cards = c.insightCards(st, lang);
    const text = JSON.stringify(cards);
    assert.ok(cards.length >= 5);
    assert.ok(!text.includes("Lonelypass") && !text.includes("Smalltunnel"), "under 5 calls is left out");
    assert.ok(!text.includes("Bigbot") && !text.includes("ua:"), "unnamed apps are left out");
    assert.ok(!text.includes("311") && !/visitor|besøk/i.test(text), "no visitor counts");
    assert.equal(cards[0].big, "Hardangervidda");
    const apps = cards.find((x) => x.id === "apps")!;
    assert.deepEqual(apps.rows!.map((r) => r.label), ["Claude", "ChatGPT"]);
  }
});

test("the rise card needs enough calls on both days", () => {
  const st = structuredClone(s.STATS_FIXTURE);
  const riser = (recent: typeof st.recent) => c.insightCards({ ...st, recent }, "en").find((x) => x.id === "riser");
  assert.equal(riser(st.recent)!.line, "Haukelifjell got 3.1× as many questions today as yesterday");
  assert.equal(riser([{ day: "today", kind: "pass", name: "A", calls: 40 }, { day: "yesterday", kind: "pass", name: "A", calls: 4 }]), undefined);
  assert.equal(riser([{ day: "today", kind: "pass", name: "A", calls: 6 }, { day: "yesterday", kind: "pass", name: "A", calls: 5 }]), undefined);
  assert.equal(c.insightCards({ ...st, items: [], clients: [], intents: [], recent: [], totals: { ...st.totals, calls: 3 } }, "nb").length, 0);
});

test("card pictures escape text and keep long names inside the frame", () => {
  assert.deepEqual(c.wrapText("Kvalsund bru - Hammerfest", 12), ["Kvalsund bru", "- Hammerfest"]);
  assert.ok(c.wrapText("Vinterdriftsberedskapsoppfølging", 10).every((l) => l.length <= 10));
  const card = { id: "x", kicker: "A <b> & c", big: "Kvalsund bru - Hammerfest Rv94 med en svært lang strekning over fjellet", line: "x" };
  for (const f of ["wide", "square"] as const) {
    const svg = c.cardSvg(card, f, "nb");
    assert.ok(svg.includes("A &lt;b&gt; &amp; c") && !svg.includes("<b>"));
    assert.ok(svg.includes("Statens vegvesen (NLOD)") && svg.includes("vegmcp.no"));
    const [w, h] = c.SIZE[f];
    assert.ok(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"`));
    for (const m of svg.matchAll(/<text x="(\d+)"[^>]*font-size="(\d+)" font-weight="(\d+)"[^>]*>([^<]*)</g)) {
      if (m[0].includes('text-anchor="end"')) continue;
      const right = Number(m[1]) + m[4].length * Number(m[2]) * (Number(m[3]) >= 700 ? 0.6 : 0.52);
      assert.ok(right <= w - 60, `"${m[4]}" fits (${Math.round(right)} of ${w})`);
    }
  }
});
