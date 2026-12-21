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
  // A scripted client asks about everything; none of it may show in the counts.
  buffer.connected(caller("198.51.100.9"), { name: "canned", version: "v1" });
  for (let i = 0; i < 40; i++) buffer.called(caller("198.51.100.9"), "tunnel_status", undefined, [{ kind: "tunnel", name: "Scripttunnelen" }]);
  const tools = ["mountain_pass_status", "crossing_window", "trip_check"];
  const conversation: [string, string[]][] = [["198.51.100.1", ["mountain_pass_status", "mountain_pass_status"]], ["198.51.100.2", []], ["198.51.100.9", ["tunnel_status"]]];
  for (const [ip, steps] of conversation) {
    const session = u.sessionOf(u.newSessionId())!;
    buffer.step(caller(ip), session, "initialize", undefined, tools);
    steps.forEach((tool, i) => buffer.step(caller(ip), { ...session, offset: session.offset + 10 * (i + 1) }, "tools/call", tool, tools));
  }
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
  assert.deepEqual(st.conversations.map((r) => [r.client, r.conversations, r.withTools, r.toolCalls]), [["claude-ai", 1, 1, 2], ["openai-mcp", 1, 0, 0]]);
  assert.deepEqual([st.totals.conversations, st.totals.withTools], [2, 1]);
  assert.deepEqual(st.scripted, [{ client: "canned", calls: 40 }]);
  assert.ok(!JSON.stringify({ ...st, scripted: [] }).includes("canned") && !JSON.stringify(st).includes("Scripttunnelen"), "the scripted client is only in its own row");
  assert.deepEqual(st.perDay.map((r) => [r.visitors, r.calls]), [[2, 3]]);
  assert.deepEqual(st.toolOrders, [{ tools: "mountain_pass_status > mountain_pass_status", conversations: 1 }]);
  assert.equal(s.toolOrderLabel(st.toolOrders[0]!.tools), "mountain_pass_status ×2");
  assert.equal(s.toolOrderLabel("a > a > b > a"), "a ×2 → b → a");
  const json = JSON.stringify(st);
  assert.ok(!json.includes("198.51.100"), "no addresses");
  assert.ok(!/"visitor"/.test(json), "no visitor codes");
  assert.ok(!/"session"/.test(json), "no session codes");

  // A database from before conversation counting still shows everything else.
  await pg.exec("drop view usage_conversations; drop view usage_session_tools; drop table usage_session_steps");
  const older = await s.loadStats(db, 7);
  assert.equal(older.ready, true);
  assert.equal(older.totals.calls, 3);
  assert.deepEqual([older.conversations, older.toolOrders, older.totals.conversations], [[], [], 0]);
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

test("the conversation cards count named apps and put the rest under Others", () => {
  const st = structuredClone(s.STATS_FIXTURE);
  const nb = c.insightCards(st, "nb");
  assert.deepEqual(pick(nb, "conversations"), { big: "402", line: "Siste 7 dager" });
  assert.deepEqual(nb.find((x) => x.id === "conversation-apps")!.rows, [
    { label: "Claude", value: "240" }, { label: "ChatGPT", value: "121" }, { label: "Cursor", value: "30" }, { label: "Andre", value: "11" },
  ]);
  const text = JSON.stringify(c.insightCards(st, "en"));
  assert.ok(text.includes('"Others"') && !text.includes("ua:") && !text.includes("mcpbeat"), "unnamed and small apps are only in Others");
  // Others needs enough on its own, and a card needs two rows.
  st.conversations = [{ client: "claude-ai", conversations: 40, withTools: 20, toolCalls: 30 }, { client: "ua:x", conversations: 9, withTools: 4, toolCalls: 4 }];
  const few = c.insightCards(st, "en");
  assert.equal(pick(few, "conversations").big, "24");
  assert.equal(few.find((x) => x.id === "conversation-apps"), undefined);
  st.conversations = [{ client: "claude-ai", conversations: 9, withTools: 4, toolCalls: 4 }];
  assert.equal(c.insightCards(st, "en").find((x) => x.id === "conversations"), undefined, "under 5 is no card");
  for (const card of nb.filter((x) => x.id.startsWith("conversation"))) for (const f of ["wide", "square"] as const) assertFits(c.cardSvg(card, f, "nb"), c.SIZE[f][0]);
});

const pick = (cards: { id: string; big: string; line: string }[], id: string) => {
  const card = cards.find((x) => x.id === id)!;
  return { big: card.big, line: card.line };
};

test("the rise card needs enough calls on both days", () => {
  const st = structuredClone(s.STATS_FIXTURE);
  const riser = (recent: typeof st.recent) => c.insightCards({ ...st, recent }, "en").find((x) => x.id === "riser");
  assert.equal(riser(st.recent)!.line, "Haukelifjell got 3.1× as many questions today as yesterday");
  assert.equal(riser([{ day: "today", kind: "pass", name: "A", calls: 40 }, { day: "yesterday", kind: "pass", name: "A", calls: 4 }]), undefined);
  assert.equal(riser([{ day: "today", kind: "pass", name: "A", calls: 6 }, { day: "yesterday", kind: "pass", name: "A", calls: 5 }]), undefined);
  assert.equal(c.insightCards({ ...st, items: [], clients: [], intents: [], recent: [], conversations: [], totals: { ...st.totals, calls: 3 } }, "nb").length, 0);
});

test("card pictures escape text and keep long names inside the frame", () => {
  assert.deepEqual(c.wrapText("Kvalsund bru - Hammerfest", 400, 40), ["Kvalsund bru -", "Hammerfest"]);
  assert.deepEqual(c.wrapText("Vinterdriftsberedskapsoppfølging", 100, 40), ["Vinterdriftsberedskapsoppfølging"], "a word is never split");
  assert.deepEqual(c.wrapText("Tyin–Årdal", 120, 40), ["Tyin–", "Årdal"], "breaks after a dash between words, no hyphen added");
  const card = { id: "x", kicker: "A <b> & c", big: "Kvalsund bru - Hammerfest Rv94 med en svært lang strekning over fjellet", line: "x" };
  for (const f of ["wide", "square"] as const) {
    const svg = c.cardSvg(card, f, "nb");
    assert.ok(svg.includes("A &lt;b&gt; &amp; c") && !svg.includes("<b>"));
    assert.ok(svg.includes("Statens vegvesen (NLOD)") && svg.includes("vegmcp.no"));
    const [w, h] = c.SIZE[f];
    assert.ok(svg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"`));
    assertFits(svg, w);
  }
});

/** Every left-aligned text ends inside the frame, measured with the card's own font widths. */
function assertFits(svg: string, w: number) {
  for (const m of svg.matchAll(/<text x="([\d.]+)"[^>]*font-size="(\d+)" font-weight="(\d+)"[^>]*>([^<]*)</g)) {
    if (m[0].includes('text-anchor="end"') || m[0].includes('text-anchor="middle"')) continue;
    const body = m[4].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
    const right = Number(m[1]) + c.textWidth(body, Number(m[2]), Number(m[3]));
    assert.ok(right <= w - 60, `"${body}" fits (${Math.round(right)} of ${w})`);
  }
}

const passes = (await import("../agent/lib/passes")).PASSES;

test("every pass name stays whole on every card, longest first", () => {
  const names = [...passes.map((p) => p.name), "Kvalsund bru - Hammerfest"].sort((a, b) => b.length - a.length);
  const roadOf = (_k: string, name: string) => passes.find((p) => p.name === name)?.road;
  for (const name of names) {
    const st = structuredClone(s.STATS_FIXTURE);
    st.items = [{ kind: "pass", name, calls: 50, visitorDays: 5 }, ...names.filter((n) => n !== name).slice(0, 2).map((n) => ({ kind: "pass", name: n, calls: 10, visitorDays: 2 }))];
    for (const lang of ["nb", "en"] as const) {
      for (const card of c.insightCards(st, lang, { roadOf })) {
        if (!JSON.stringify(card).includes(JSON.stringify(name).slice(1, -1))) continue;
        for (const f of ["wide", "square"] as const) {
          const svg = c.cardSvg(card, f, lang);
          const texts = [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]!.replace(/&amp;/g, "&"));
          for (const word of name.split(/\s+/)) {
            for (const part of word.split(/(?<=–)/)) assert.ok(texts.some((t) => t.includes(part)), `${f} ${lang} ${card.id}: "${part}" of ${name} is whole`);
          }
          assert.ok(!texts.some((t) => /\w-$/.test(t)), `${f} ${lang} ${card.id}: no hyphen added at a line end`);
          assertFits(svg, c.SIZE[f][0]);
        }
      }
    }
  }
});

test("cards show the road's sign in its Norwegian colours", () => {
  const sign = (road: string) => c.signSvg(road, 0, 0, 40);
  assert.match(sign("Rv7"), /data-sign="rv"[^]*fill="#00784a"[^]*fill="#ffffff"[^]*>Rv7</);
  assert.match(sign("E134"), /data-sign="e"[^]*fill="#00784a"/);
  assert.match(sign("Fv5627"), /data-sign="fv"[^]*fill="#1a1a1a"[^]*fill="#1a1a1a" text-anchor="middle">Fv5627</);
  assert.equal(sign("Kv12"), "", "no sign for a road without one");
  const st = structuredClone(s.STATS_FIXTURE);
  const cards = c.insightCards(st, "nb", { roadOf: (k, n) => ({ "pass|Hardangervidda": "Rv7", "pass|Haukelifjell": "E134", "tunnel|Oslofjordtunnelen": "Rv23" } as Record<string, string>)[`${k}|${n}`] });
  assert.equal(cards.find((x) => x.id === "top-pass")!.road, "Rv7");
  assert.deepEqual(cards.find((x) => x.id === "top-three")!.rows!.map((r) => r.road), ["Rv7", "E134", undefined]);
  assert.equal(cards.find((x) => x.id === "top-tunnel")!.road, "Rv23");
  const road = cards.find((x) => x.id === "top-road")!;
  assert.ok(road.bigSign && c.cardSvg(road, "wide", "nb").includes('data-sign="e"'), "the E6 card shows E6 as its sign");
});

test("the road along the bottom is a real graph where there are numbers", () => {
  const st = structuredClone(s.STATS_FIXTURE);
  const profile = { elevation: [800, 1000, 1251, 900], lowestM: 800, highestM: 1251, road: "Rv7" };
  const cards = c.insightCards(st, "nb", { profileOf: (n) => (n === "Hardangervidda" ? profile : undefined) });
  const top = cards.find((x) => x.id === "top-pass")!;
  assert.deepEqual(top.graph, { kind: "profile", elevation: profile.elevation, lowestM: 800, highestM: 1251 });
  assert.equal(top.road, "Rv7", "the road number falls back to the profile's");
  const svg = c.cardSvg(top, "wide", "nb");
  assert.match(svg, /data-graph="profile">1\s251 moh\.</, "the highest point is labelled");
  assert.ok(c.cardSvg(top, "square", "en").includes("1,251 m above sea level"));
  const total = cards.find((x) => x.id === "total")!;
  assert.deepEqual(total.graph, { kind: "daily", values: [401, 588, 640] }, "calls per day, oldest first");
  assert.ok(c.cardSvg(total, "wide", "nb").includes('data-graph="daily">Spørsmål per dag<'));
  assert.equal(c.insightCards({ ...st, perDay: st.perDay.slice(0, 1) }, "nb").find((x) => x.id === "total")!.graph, undefined, "one day is no graph");
  const plain = c.cardSvg(cards.find((x) => x.id === "intent")!, "wide", "nb");
  assert.ok(!plain.includes("data-graph") && !plain.includes("stroke-dasharray"), "no road line pretends to be a graph");
  assert.deepEqual(c.profileNames(st), ["Hardangervidda", "Haukelifjell"]);
});
