// What a pass page does when a part fails: shows the last good one with its time, or says so, and
// is never cached (web/src/lib/road-page.ts, crossing.ts, heavy.ts, agent/lib/last-good.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { setBlobJsonForTests } from "../agent/lib/blob-json";
import { KEEP_EVERY_MS, keepPart, lastPart, PART_MAX_MS, resetLastGood } from "../agent/lib/last-good";

const { ageCrossing, fixtureCrossing, stillHolds } = await import("../web/src/lib/crossing");
const { itemFrom } = await import("../web/src/lib/board");
const { callToolPatiently, resetPatience } = await import("../web/src/lib/live");
const { CACHE_NONE, CACHE_SHORT, CACHE_WHOLE, cacheFor, failedParts } = await import("../web/src/lib/road-page");
const H = 3_600_000;

test("windows from an earlier fetch lose every hour and window that is over", () => {
  const then = Date.parse("2026-12-31T06:00:00Z");
  const now = then + 5.5 * H;
  const c = fixtureCrossing(then);
  const aged = ageCrossing(c, then, now)!;
  assert.equal(aged.hours.length, c.hours.length - 5, "the hour we are in stays");
  assert.ok(aged.best.every((p) => Date.parse(p.leaveTo) > now));
  assert.ok(aged.best.length < c.best.length);
  assert.equal(aged.keptFrom, "2026-12-31T06:00:00.000Z");
  assert.equal(ageCrossing(c, then, then + 50 * H), null);
});

test("kept windows are dropped when the pass has another status now, or an unknown one", () => {
  const kept = { ...fixtureCrossing(), state: "open", keptFrom: "2026-12-31T06:00:00.000Z" };
  assert.equal(stillHolds(kept, "open"), kept);
  assert.equal(stillHolds(kept, "closed"), null);
  assert.equal(stillHolds(kept, undefined), null);
  const live = { ...kept, keptFrom: undefined };
  assert.equal(stillHolds(live, "closed"), live, "live ones were ranked just now");
});

test("a part is written at most every 30 minutes, and read back until it is too old", async () => {
  const files = new Map<string, unknown>();
  let writes = 0;
  setBlobJsonForTests({ read: async (p) => files.get(p) ?? null, write: async (p, v) => { writes++; files.set(p, v); } });
  resetLastGood();
  const now = Date.now();
  keepPart("crossing", "haukelifjell", { a: 1 }, now);
  keepPart("crossing", "haukelifjell", { a: 2 }, now + KEEP_EVERY_MS - 1);
  keepPart("crossing", "../x", { a: 3 }, now);
  assert.equal(writes, 1);
  assert.deepEqual((await lastPart<{ a: number }>("crossing", "haukelifjell", now + 5 * H))?.data, { a: 1 });
  assert.equal(await lastPart("crossing", "haukelifjell", now + PART_MAX_MS.crossing + 1), null);
  assert.equal(await lastPart("heavy", "haukelifjell", now), null);
  setBlobJsonForTests(null);
  assert.equal(await lastPart("crossing", "haukelifjell", now), null, "no store, no copy");
});

test("a page with a missing part is never stored, one with older parts only briefly", () => {
  const noon = Date.parse("2026-12-31T11:00:00Z");
  const whole: any = { live: { state: "open", readAt: "2026-12-31T10:50:00Z" }, weather: {}, crossing: fixtureCrossing(), heavy: { road: {}, northern: false }, climb: { profile: {} }, chargerSearch: { chargers: [], from: "ends" }, share: null, track: [], closures: { events: [], since: "2026-12-11T08:22:00Z", whole: true } };
  const wants = { place: true, chargers: true };
  assert.deepEqual(failedParts("pass", whole, wants), []);
  assert.equal(cacheFor([], whole, noon), CACHE_WHOLE);
  assert.equal(CACHE_NONE, "private, no-store");
  const failed = (over: object, w = wants) => failedParts("pass", { ...whole, ...over }, w);
  const hollow = failed({ live: null, crossing: null, heavy: null, climb: { gap: "unavailable" }, weather: null, chargerSearch: null });
  assert.deepEqual(hollow, ["status", "weather", "crossing", "heavy", "climb", "chargers"]);
  assert.deepEqual(failed({ heavy: { road: null, northern: false } }), ["heavy"]);
  for (const part of hollow) assert.equal(cacheFor([part], whole, noon), CACHE_NONE, part);
  assert.deepEqual(failed({ closures: null }), ["closures"], "a failed read of our log must not be kept as no closures");
  assert.deepEqual(failed({ closures: null, live: { state: "winter_closed" } }), []);
  // Everything shows, but not for long.
  const kept = { ...whole, crossing: { ...whole.crossing, keptFrom: "2026-12-31T09:00:00Z" } };
  assert.deepEqual(failedParts("pass", kept, wants), []);
  assert.equal(cacheFor([], kept, noon), CACHE_SHORT);
  assert.equal(cacheFor([], { ...whole, live: { state: "open", readAt: "2026-12-31T10:39:00Z" } }, noon), CACHE_SHORT, "read 21 minutes ago");
  assert.equal(cacheFor([], { ...whole, live: { state: "open", readAt: "2026-12-31T22:49:00Z" } }, Date.parse("2026-12-31T22:50:00Z")), CACHE_SHORT, "23:50 in Oslo: today ends first");
  // Nothing to show is not a failure.
  assert.deepEqual(failed({ climb: { gap: "no-road-line" }, chargerSearch: null, weather: null, crossing: null, heavy: { road: null, northern: false } }, { place: false, chargers: false }), []);
  assert.deepEqual(failedParts("tunnel", { ...whole, crossing: null, heavy: null, climb: null }, wants), []);
});

test("the first reader waits for a slow answer when there is no earlier copy, and gets the copy when there is", async () => {
  resetPatience();
  const slow = (ms: number) => () => new Promise((r) => setTimeout(() => r({ ok: true }), ms));
  const none = async () => false;
  assert.deepEqual(await callToolPatiently("pass_profile", {}, 10, none, slow(60), 400), { ok: true }, "slower than the short wait, but no copy to show");
  assert.equal(await callToolPatiently("pass_profile", {}, 10, async () => true, slow(60), 400), null, "the caller shows its copy");
  assert.equal(await callToolPatiently("pass_profile", {}, 200, none, async () => { throw new Error("down"); }, 400), null, "a failure isn't waited for");
  const t = Date.now();
  assert.equal(await callToolPatiently("pass_profile", {}, 10, none, slow(500), 80), null);
  assert.ok(Date.now() - t < 400);
  assert.equal(await callToolPatiently("pass_profile", {}, 10, none, slow(60), 400), null, "after giving up, the next page doesn't wait long again");
  resetPatience();
});

test("every pass and tunnel page sets the header from what loaded", async () => {
  const pages = new URL("../web/src/pages/", import.meta.url);
  const files = (await readdir(pages, { recursive: true })).filter((f) => f.endsWith("[slug].astro") && !/(^|[\\/])(rute|route)[\\/]/.test(f));
  assert.equal(files.length, 8);
  for (const f of files) {
    const src = await readFile(new URL(f, pages), "utf8");
    const [, lang, kind] = src.match(/<Road lang="(\w+)" kind="(\w+)"/)!;
    assert.ok(src.includes(`const data = await loadRoadPage("${kind}", found, "${lang}");\nAstro.response.headers.set("Cache-Control", data.cacheControl);`), f);
    assert.match(src, /data=\{data\}/, f);
  }
});

test("a status carries the time its own source was read", () => {
  const pass = { name: "Haukelifjell", road: "E134", state: "open" };
  assert.equal(itemFrom({ passes: [pass], passesFetchedAt: "2026-12-31T10:00:00Z", dataFetchedAt: "2026-12-31T09:00:00Z" }, "pass", "Haukelifjell", "E134")?.readAt, "2026-12-31T10:00:00Z");
  assert.equal(itemFrom({ passes: [{ ...pass, readAt: "2026-12-31T09:30:00Z" }], passesFetchedAt: "2026-12-31T10:00:00Z" }, "pass", "Haukelifjell", "E134")?.readAt, "2026-12-31T09:30:00Z");
  const t = { tunnelsFetchedAt: "2026-12-31T04:00:00Z", messagesFetchedAt: "2026-12-31T10:00:00Z" };
  assert.equal(itemFrom({ tunnels: [{ name: "T", road: "E16", state: "open" }], ...t }, "tunnel", "T", "E16")?.readAt, t.tunnelsFetchedAt);
  assert.equal(itemFrom({ tunnels: [{ name: "T", road: "E16", state: "closed", closedBy: "datex" }], ...t }, "tunnel", "T", "E16")?.readAt, t.messagesFetchedAt);
});
