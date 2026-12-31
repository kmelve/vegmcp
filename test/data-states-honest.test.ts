// The design review of Dec 31, 2026 (product-design skill, references/data-states.md): every answer
// and page says what it couldn't check, puts the data's own time on old data, marks an old status
// where the status is, keeps a section's heading when its source fails, and words one pass or none
// correctly. These tests hold the failed, stale, empty and single-item states to that.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { WebPassRow, WebTunnelRow } from "../agent/lib/web-source";
process.env.VEGMCP_DEMO = "1";

const datex = await import("../agent/lib/datex");
const web = await import("../agent/lib/web-source");
const q = await import("../agent/lib/queries");
const { hubReadAt } = await import("../web/src/lib/hub");
const { hubCopy } = await import("../web/src/content/hub");
const { roadCopy } = await import("../web/src/content/roads");
const { answerText } = await import("../web/src/content/answer");
const { routeCopy } = await import("../web/src/content/routes");
const { copy } = await import("../web/src/content/copy");
const { LANGS } = await import("../web/src/content/langs");

const now = Date.now();
const rows: WebPassRow[] = [{ id: "haukelifjell", name: "Haukelifjell", road: "E 134", status: "Åpen", notes: [] }];
const tunnels: WebTunnelRow[] = [{ id: "laerdal", name: "Lærdalstunnelen", road: "E16", status: "Åpen", notes: [], url: "https://www.vegvesen.no/trafikk/tunneler/laerdal" }];
type Web = NonNullable<import("../agent/lib/datex").Snapshot["web"]>;
const snap = (webPart: Partial<Web>) => ({
  fetchedAt: now,
  messages: [],
  demo: false,
  datex: { fetchedAt: now },
  passFeed: { fetchedAt: now, datexPasses: 1, pilotPasses: 0 },
  web: { passes: web.toWebPasses(rows), tunnels: web.toWebTunnels(tunnels), tunnelsFetchedAt: now, ...webPart },
});
const kvalsund = { reason: "stale" as const, fetchedAt: now - 3 * 3600_000, passes: [{ id: "89521346", name: "Kvalsund bru - Hammerfest", road: "Rv94" }] };

test("trip_check with every source in place says nothing about gaps", async () => {
  datex.setCacheForTests(snap({}));
  const r = (await q.tripCheck({ roads: ["E16", "E134"] })) as any;
  assert.equal(r.verdict, "No closures or convoy driving reported on these roads for this window.");
  assert.equal(r.notChecked, undefined);
  assert.equal(r.tunnelsUnavailable, undefined);
});

test("trip_check with no tunnel list says the tunnels weren't checked, in the verdict and in a field", async () => {
  datex.setCacheForTests(snap({ tunnels: undefined, tunnelsFetchedAt: undefined }));
  const r = (await q.tripCheck({ roads: ["E16"] })) as any;
  assert.match(r.verdict, /^No closures or convoy driving reported on these roads for this window\. Not checked: tunnels on these roads/);
  assert.match(r.verdict, /unknown, not open/);
  assert.deepEqual(r.notChecked, ["tunnels on these roads"]);
  assert.match(r.tunnelsUnavailable, /tunnels on these roads were not checked/);
  assert.equal(r.tunnels, undefined);
});

test("trip_check names a pass whose only source is too old, as unknown", async () => {
  datex.setCacheForTests(snap({ pilotPassesMissing: kvalsund }));
  const r = (await q.tripCheck({ roads: ["Rv94"] })) as any;
  assert.match(r.verdict, /Not checked: Kvalsund bru - Hammerfest \(Rv94\)/);
  const p = r.passes.find((x: any) => x.name === "Kvalsund bru - Hammerfest");
  assert.equal(p.state, "unknown");
  assert.match(p.summary, /Status unknown right now/);
  assert.match(r.pilotPassesMissing, /Kvalsund bru - Hammerfest/);
  // A trip on other roads doesn't name it, but the note still says it's missing.
  const other = (await q.tripCheck({ roads: ["E134"] })) as any;
  assert.equal(other.notChecked, undefined);
  assert.match(other.pilotPassesMissing, /Its status is unknown, not open/);
});

test("trip_check says passes outside the feed weren't checked when vegvesen.no's list couldn't be read", async () => {
  datex.setCacheForTests(snap({ pilotPassesMissing: { reason: "unread", passes: [] } }));
  const r = (await q.tripCheck({ roads: ["E16"] })) as any;
  assert.deepEqual(r.notChecked, ["passes that only vegvesen.no lists"]);
  assert.match(r.pilotPassesMissing, /couldn't be read/);
});

test("mountain_pass_status calls a pass with only a stale source unknown, not an unknown pass", async () => {
  datex.setCacheForTests(snap({ pilotPassesMissing: kvalsund }));
  const r = (await q.passStatus({ pass: "Kvalsund bru - Hammerfest" })) as any;
  assert.equal(r.passes.length, 1);
  assert.equal(r.passes[0].state, "unknown");
  assert.match(r.passes[0].summary, /may be open or closed/);
  assert.match(r.passes[0].summary, /vegvesen\.no\/trafikk/);
  // A name nobody lists is still an input error.
  await assert.rejects(q.passStatus({ pass: "Finnesikkefjellet" }), /Unknown pass/);
});

test("list_mountain_passes says which passes are missing and why", async () => {
  datex.setCacheForTests(snap({ pilotPassesMissing: kvalsund }));
  const r = (await q.listPasses()) as any;
  assert.equal(r.passes.length, 1);
  assert.match(r.pilotPassesMissing, /^1 pass that Statens vegvesen's DATEX pass feed doesn't list \(Kvalsund bru - Hammerfest\) has no status/);
});

const row = (seenAt: string, live: boolean) => ({ item: { seenAt } as any, state: "open", risk: null, live });

test("the pass list's time is the log's when the live read failed", () => {
  const t = Date.parse("2026-12-31T02:00:00Z");
  assert.deepEqual(hubReadAt([row("2026-12-31T01:00:00Z", true)], t), { readAt: "2026-12-31T02:00:00.000Z", fromLog: false });
  assert.deepEqual(hubReadAt([row("2026-12-30T22:00:00Z", false), row("2026-12-30T23:45:00Z", false)], t), { readAt: "2026-12-30T23:45:00.000Z", fromLog: true });
  assert.equal(hubReadAt([], t).fromLog, false);
  for (const l of LANGS) assert.ok(hubCopy[l].fromLog.length > 20, `${l} says the statuses are the log's`);
});

test("the count line words one pass right and starts every sentence with a capital letter", () => {
  const one = { open: 1, warning: 0, restricted: 0, closed: 0, unknown: 0 };
  assert.equal(hubCopy.nb.count(one, "08:15"), "Kl. 08:15 er den ene fjellovergangen vi følger åpen.");
  assert.equal(hubCopy.en.count(one, "08:15"), "At 08:15 Norway time, the one mountain pass we follow is open.");
  assert.equal(hubCopy.en.count({ ...one, open: 0, closed: 1 }, "08:15"), "At 08:15 Norway time, the one mountain pass we follow isn't open. 1 is closed or closed for winter.");
  const mixed = { open: 1, warning: 0, restricted: 0, closed: 2, unknown: 1 };
  assert.equal(hubCopy.nb.count(mixed, "08:15"), "Kl. 08:15 er 1 av 4 fjelloverganger vi følger åpen. 2 er stengt eller vinterstengt. For 1 vet vi ikke status akkurat nå.");
  assert.equal(hubCopy.en.count(mixed, "08:15"), "At 08:15 Norway time, 1 of the 4 mountain passes we follow is open. 2 are closed or closed for winter. For 1 we don't know the status right now.");
});

test("every language has the words for an old status, a failed section and an empty board", () => {
  for (const l of LANGS) {
    const r = roadCopy[l];
    for (const k of ["lastKnown", "crossNone", "chargersNone", "heavyNone"] as const) assert.ok(r[k].length > 3, `${l} ${k}`);
    const old = answerText(l, { kind: "pass", name: "Øse", road: "E6", state: "open", readAt: "2026-12-29T10:00:00Z", now: Date.parse("2026-12-31T10:00:00Z") });
    assert.match(old, /Øse \(E6\).*2026.*vegvesen\.no\/trafikk/, `${l} gives an old status its date and points to the source`);
    assert.match(copy[l].board.none, /\[vegvesen\.no\/trafikk\]\(https:\/\/www\.vegvesen\.no\/trafikk\/\)/, `${l} empty board points to the source as a link`);
  }
  for (const l of ["nb", "en"] as const) {
    const rc = routeCopy[l];
    assert.match(rc.fromLog("2026-12-31T01:00:00Z"), /02:00/, `${l} gives the log's time in Norwegian time`);
    for (const k of ["bestNone", "topNone", "chargersNone", "lastKnown"] as const) assert.ok(rc[k].length > 3, `${l} ${k}`);
  }
});

test("a failed section keeps its heading on pass and route pages, and an old status is grey at the top", () => {
  const road = readFileSync(new URL("../web/src/layouts/Road.astro", import.meta.url), "utf8");
  for (const none of ["r.crossNone", "r.chargersNone", "r.heavyNone"]) assert.ok(road.includes(`{${none}}`), none);
  assert.match(road, /s-\$\{oldStatus \? "stale"/);
  const route = readFileSync(new URL("../web/src/layouts/Route.astro", import.meta.url), "utf8");
  for (const none of ["rc.bestNone", "rc.topNone", "rc.chargersNone", "rc.fromLog(x.fromLog)"]) assert.ok(route.includes(none), none);
});

test("hover only where the device hovers, a pressed state on controls, and no double-tap delay", () => {
  const css = readFileSync(new URL("../web/src/styles/site.css", import.meta.url), "utf8");
  // Every :hover sits inside a hover query.
  const outside = css.split("\n").filter((l) => l.includes(":hover") && !l.includes("@media (hover: hover)"));
  assert.deepEqual(outside, [], "a :hover rule outside @media (hover: hover)");
  for (const sel of [".btn:active", ".copy:active", ".board .star:active", ".roadnav a:active", ".lang-menu a:active"]) assert.ok(css.includes(sel), sel);
  assert.match(css, /\.btn, \.copy, \.roadnav a, \.lang-menu summary, \.lang-menu a, \.board \.star \{ touch-action: manipulation; -webkit-user-select: none; user-select: none;/);
  assert.doesNotMatch(css, /body[^{]*\{[^}]*user-select: none/, "content stays selectable");
});
