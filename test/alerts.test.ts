import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// "One message when it opens" (agent/lib/alerts.ts): the parts that need no database. It is off by
// default at every entry point, and its emails and pages say the same in four languages.
// test/alerts-db.test.ts has the rest. No real address is used and nothing is sent.
const a = await import("../agent/lib/alerts");
const m = await import("../agent/lib/alert-mails");
const w = await import("../web/src/lib/alerts");
const { alertsCopy } = await import("../web/src/content/alerts");
const { copy } = await import("../web/src/content/copy");
const { LANGS, PAGE_PATH } = await import("../web/src/content/langs");

const ON = { VEGMCP_ALERTS: "on", VEGMCP_MAIL_KEY: "test-key", VEGMCP_MAIL_FROM: "vegmcp <alerts@example.com>", DATABASE_URL: "postgres://unused.invalid/db" };
const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const never = () => assert.fail("must not be called");
const offDeps = { db: never, send: never, pass: never } as unknown as import("../web/src/lib/alerts").AlertDeps;
const post = (fields: Record<string, string>, headers: Record<string, string> = { origin: "https://vegmcp.no" }) =>
  new Request("https://vegmcp.no/varsel/", { method: "POST", headers: { "x-forwarded-for": "192.0.2.1", ...headers }, body: new URLSearchParams(fields) });

test("off by default, and with any one of the four variables missing", async () => {
  assert.equal(a.alertsConfig({}), null);
  assert.ok(a.alertsConfig(ON));
  const envs = [{}, { ...ON, VEGMCP_ALERTS: "1" }, ...Object.keys(ON).map((k) => ({ ...ON, [k]: undefined }))];
  for (const env of envs) {
    assert.equal(a.alertsConfig(env), null);
    assert.equal(await a.runAlerts({ env, withDb: never as never, send: never as never }), null, "the job opens no database");
    assert.equal(w.showAlertForm("closed", env), false, "no form");
    assert.deepEqual(await w.answerAlert(new Request("https://vegmcp.no/varsel/?r=sent"), offDeps, env), { off: true });
    for (const act of ["request", "confirm", "stop"]) assert.deepEqual(await w.answerAlert(post({ do: act, t: "x".repeat(43) }), offDeps, env), { off: true }, act);
  }
});

test("the page is a 404 when off, and the tables aren't in the history log's schema", () => {
  assert.match(src("web/src/pages/varsel.astro"), /"off" in answer\) return new Response\("Not found\\n", \{ status: 404/);
  assert.doesNotMatch(src("agent/lib/history.ts"), /opening_alert/);
  assert.match(src("agent/schedules/road-history.ts"), /runAlerts\(\)/);
});

test("the form shows on closed and convoy passes only", () => {
  for (const s of ["closed", "intermittent_closures", "convoy"]) assert.equal(w.showAlertForm(s, ON), true, s);
  for (const s of ["open", "caution", "winter_closed", "unknown"]) assert.equal(w.showAlertForm(s, ON), false, s);
});

test("the layout check's made-up site draws the pages but takes no form", async () => {
  const env = { VEGMCP_WEB_FIXTURES: "1" };
  assert.equal(w.showAlertForm("closed", env), true);
  assert.equal(w.showAlertForm("closed", { ...env, DATABASE_URL: "x" }), false, "never with a real database");
  const r = await w.answerAlert(new Request("http://localhost:4321/varsel/?do=confirm&lang=pl"), offDeps, env);
  assert.ok("page" in r && r.page.view === "ask-confirm" && r.page.status === 200);
  assert.deepEqual(await w.answerAlert(post({ do: "request" }), offDeps, env), { off: true });
});

test("token pages: no analytics, no other sites, not cached, not indexed, no referrer", () => {
  const page = src("web/src/pages/varsel.astro") + src("web/src/layouts/Alert.astro");
  assert.doesNotMatch(page, /_vercel\/insights|fonts\.googleapis|<script/);
  assert.match(w.ALERT_HEADERS["Cache-Control"], /no-store/);
  assert.match(w.ALERT_HEADERS["X-Robots-Tag"], /noindex/);
  assert.equal(w.ALERT_HEADERS["Referrer-Policy"], "no-referrer");
  assert.doesNotMatch(src("web/src/lib/sitemap.ts"), /varsel/);
});

test("the form works without JavaScript and has a trap, a type and a label for each field", () => {
  const form = src("web/src/components/OpensAlert.astro");
  assert.match(form, /<form method="post" action=\{ALERT_PATH\}>/);
  assert.match(form, /type="email" autocomplete="email"/);
  assert.match(form, /name=\{TRAP\}/);
  assert.match(form, /for="alert-email"[\s\S]*for="alert-hours"/);
  assert.doesNotMatch(form, /<script/);
});

test("a post from another site or a filled trap stores and sends nothing", async () => {
  const deps = { ...offDeps, minMs: 0 };
  const other = await w.answerAlert(post({ do: "request", pass: "haukelifjell", lang: "en" }, { origin: "https://evil.example" }), deps, ON);
  assert.deepEqual(other, { redirect: "/varsel/?r=cross-site&lang=en&p=haukelifjell" });
  const bot = await w.answerAlert(post({ do: "request", pass: "haukelifjell", email: "a@example.com", [w.TRAP]: "x" }), deps, ON);
  assert.deepEqual(bot, { redirect: "/varsel/?r=sent&lang=nb&p=haukelifjell" });
  // A slug that isn't one never reaches the address we send the browser to.
  const odd = await w.answerAlert(post({ do: "request", pass: "//evil.example", [w.TRAP]: "x" }), deps, ON);
  assert.deepEqual(odd, { redirect: "/varsel/?r=sent&lang=nb" });
});

test("addresses: tidied, or refused", () => {
  assert.equal(a.cleanEmail("  Kari.Test+pass@Example.COM "), "Kari.Test+pass@example.com");
  for (const bad of ["", "a", "a@b", "a@@example.com", "a b@example.com", "a@example.com,b@example.com", "a@example.com\nbcc: b@example.com", "Kari <a@example.com>", ".a@example.com", "a@-example.com", "a@example.com/x", `${"a".repeat(65)}@example.com`, null, 5])
    assert.equal(a.cleanEmail(bad), null, String(bad));
  assert.equal(a.watchHours("72"), 72);
  assert.equal(a.watchHours("9999"), 24);
});

test("the Resend sender: one address, plain text, a key per email, and no address in its answer", async () => {
  let seen: { url: string; init: RequestInit } | undefined;
  const reply = (status: number, body: unknown) => (async (url: string, init: RequestInit) => ((seen = { url, init }), new Response(JSON.stringify(body), { status }))) as unknown as typeof fetch;
  const mail = { to: "a@example.com", subject: "s", text: "t", key: "k1" };
  const cfg = { key: "test-key", from: "alerts@example.com" };
  assert.deepEqual(await a.resendSender(cfg, reply(200, { id: "1" }))(mail), { ok: true, status: 200 });
  assert.equal(seen!.url, "https://api.resend.com/emails");
  assert.deepEqual(JSON.parse(String(seen!.init.body)), { from: "alerts@example.com", to: ["a@example.com"], subject: "s", text: "t" });
  assert.equal((seen!.init.headers as Record<string, string>)["idempotency-key"], "k1");
  assert.deepEqual(await a.resendSender(cfg, reply(422, { message: "a@example.com is bad" }))(mail), { ok: false, status: 422 });
  // Already sent under this key: done. Still being sent: try again later.
  assert.equal((await a.resendSender(cfg, reply(409, { name: "invalid_idempotent_request" }))(mail)).ok, true);
  assert.equal((await a.resendSender(cfg, reply(409, { name: "concurrent_idempotent_requests" }))(mail)).ok, false);
  assert.deepEqual(await a.resendSender(cfg, (async () => { throw new Error("a@example.com"); }) as unknown as typeof fetch)(mail), { ok: false, status: 0 });
});

test("an error from the database is reported by its code only", () => {
  const e = a.safeError(Object.assign(new Error("Key (email)=(a@example.com) already exists"), { code: "23505", detail: "a@example.com" }));
  assert.equal(e.message, "opening alerts: 23505");
  assert.doesNotMatch(JSON.stringify(e) + String(e.stack), /example\.com/);
});

test("emails in four languages: links, source, the 175 line and when the status was read", () => {
  const pass = { name: "Haukelifjell", road: "E134", slug: "haukelifjell" };
  const at = new Date("2026-12-31T13:22:00Z");
  const token = "T".repeat(43);
  assert.deepEqual([...m.ALERT_LANGS], [...LANGS]);
  for (const l of LANGS) {
    assert.equal(m.PASS_PATH[l], PAGE_PATH[l].pass);
    assert.deepEqual(m.STATE_WORDS[l], copy[l].board.states);
    const confirm = m.confirmMail(l, pass, token, at);
    const open = m.openMail(l, pass, { state: "caution", readAt: at });
    const ended = m.endedMail(l, pass, { state: "closed", readAt: at });
    const unknown = m.endedMail(l, pass, null);
    for (const x of [confirm, open, ended, unknown]) {
      assert.match(x.subject, /Haukelifjell \(E134\)/);
      for (const must of ["Statens vegvesen", "NLOD", "https://www.vegvesen.no/trafikk/", "175"]) assert.ok(x.text.includes(must), `${l}: ${must}`);
      assert.doesNotMatch(x.text, /undefined|\[object/);
    }
    for (const act of ["confirm", "stop"]) assert.ok(confirm.text.includes(`https://vegmcp.no/varsel/?do=${act}&t=${token}&lang=${l}\n`), `${l}: ${act}`);
    assert.ok(open.text.includes(copy[l].board.states.caution) && open.text.includes("14:22") && open.text.includes("15"), `${l}: status, Oslo time and how late`);
    assert.ok(open.text.includes(`https://vegmcp.no${PAGE_PATH[l].pass}haukelifjell`));
    assert.ok(ended.text.includes(copy[l].board.states.closed));
    assert.ok(!unknown.text.includes("14:22"), `${l}: no read time without a fresh read`);
  }
  assert.match(m.endedMail("nb", pass, null).text, /vi vet ikke om den er åpen/);
});

test("the page and form have every text in every language", () => {
  const keys = Object.keys(alertsCopy.nb.views).sort();
  for (const l of LANGS) {
    const t = alertsCopy[l];
    assert.deepEqual(Object.keys(t.views).sort(), keys);
    for (const v of Object.values(t.views)) assert.ok(v.h && v.p);
    const leads = ["closed", "intermittent_closures", "convoy"].map((s) => t.lead("Haukelifjell", s));
    assert.equal(new Set(leads).size, 3);
    assert.match(t.how, /15/);
  }
});

test("the docs name every variable, and the live privacy page doesn't promise a feature that is off", async () => {
  const { privacy } = await import("../web/src/content/privacy");
  for (const f of ["README.md", "docs/opening-alerts.md"]) for (const v of Object.keys(ON)) assert.ok(src(f).includes(v), `${f}: ${v}`);
  assert.doesNotMatch(JSON.stringify(privacy), /Resend/);
  // The SQL in the docs is the SQL the code runs.
  assert.ok(src("docs/opening-alerts.md").includes(a.ALERTS_SCHEMA.trim()));
});
