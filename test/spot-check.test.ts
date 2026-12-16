import { test } from "node:test";
import assert from "node:assert/strict";
import { skipWarnings, checkValidityText, compareFeedToSite, inTextWindows, textWindows } from "../agent/lib/spot-check";
import type { RoadMessage } from "../agent/lib/situations";
import type { WebPass } from "../agent/lib/web-source";

// Hemsedalsfjellet's road works text on 11 December 2026, as Vegvesen wrote it.
const HEMSEDAL =
  "Vegarbeid, vegen er stengt, gyldig mellom 09:00 og 11:00 mandag, tirsdag, onsdag, torsdag, fredag og lørdag fra 23.11.2026 til 17.12.2026, gyldig mellom 14:30 og 16:00 mandag, tirsdag, onsdag, torsdag, fredag og lørdag fra 23.11.2026 til 17.12.2026, gyldig mellom 20:00 og 06:00 mandag, tirsdag, onsdag, torsdag og fredag fra 14.12.2026 til 16.12.2026.";

test("textWindows reads Vegvesen's closure hours", () => {
  const ws = textWindows(HEMSEDAL);
  assert.equal(ws.length, 3);
  assert.deepEqual(ws[1], { from: 870, to: 960, days: [1, 2, 3, 4, 5, 6], first: "2026-11-23", last: "2026-12-17" });
  assert.deepEqual(textWindows("Nattestengt, gyldig mellom 20:00 og 08:00 hver dag fra 02.12.2026 til 23.12.2026.")[0].days, null);
  assert.deepEqual(textWindows("Åpen. Vegarbeid."), []);
});

test("inTextWindows reads the hours in Norwegian time", () => {
  const ws = textWindows(HEMSEDAL);
  const at = (iso: string) => inTextWindows(ws, new Date(iso));
  assert.equal(at("2026-12-11T14:00:00Z"), true, "15:00 Oslo, Friday: closed 14:30-16:00");
  assert.equal(at("2026-12-11T15:09:00Z"), false, "16:09 Oslo: open");
  assert.equal(at("2026-12-11T08:30:00Z"), true, "09:30 Oslo");
  assert.equal(at("2026-12-13T14:00:00Z"), false, "Sunday");
  assert.equal(at("2026-12-14T20:00:00Z"), true, "Monday 21:00, night closure");
  assert.equal(at("2026-12-15T04:00:00Z"), true, "Tuesday 05:00, the night that started Monday");
  assert.equal(at("2026-12-14T04:00:00Z"), false, "Monday 05:00: the night started Sunday, before the range");
});

const msg = (offsetMinutes: number | null): RoadMessage => ({
  id: "m1",
  recordType: "MaintenanceWorks",
  effect: "closed",
  roads: ["Rv52"],
  locationText: "Hemsedalsfjellet",
  text: "Vegarbeid, vegen er stengt, gyldig mellom 14:30 og 16:00 mandag, tirsdag, onsdag, torsdag, fredag og lørdag fra 23.11.2026 til 17.12.2026.",
  start: "2026-11-23T00:00:00+01:00",
  end: "2026-12-17T23:59:00+01:00",
  periods: [{ times: [{ from: { minutes: 870, offsetMinutes }, to: { minutes: 960, offsetMinutes } }], days: [1, 2, 3, 4, 5, 6] }],
  points: [],
  situationIds: ["NPRA_HBT_1"],
});

test("checkValidityText flags hours read in the wrong time zone", () => {
  // Read right (Norwegian time): agrees at every hour of the day.
  for (let h = 0; h < 24; h++) assert.deepEqual(checkValidityText([msg(null)], new Date(Date.UTC(2026, 11, 11, h, 15))), [], `hour ${h}`);
  // Read as UTC: an hour late, so 16:15 Oslo (15:15 UTC) counts as closed.
  const f = checkValidityText([msg(0)], new Date("2026-12-11T15:15:00Z"));
  assert.equal(f.length, 1);
  assert.deepEqual([f[0].check, f[0].key, f[0].name, f[0].ours, f[0].theirs], ["validity_clock", "NPRA_HBT_1", "Hemsedalsfjellet", "in force", "not in force"]);
  // Outside the message's own dates the text's hours say nothing.
  assert.deepEqual(checkValidityText([msg(0)], new Date("2026-12-20T15:15:00Z")), []);
  // No hours in the text: nothing to compare.
  assert.deepEqual(checkValidityText([{ ...msg(0), text: "Vegarbeid." }], new Date("2026-12-11T15:15:00Z")), []);
});

const pass = (id: string, status: string, source?: "datex") => ({ id, name: `Pass ${id}`, road: "Rv52", status, notes: [], roadId: "Rv52", effect: null, url: "", ...(source ? { source } : {}) }) as WebPass;

test("compareFeedToSite flags open against closed, not periods or the kind of closure", () => {
  const t = Date.parse("2026-12-11T15:09:00Z");
  const feed = { fetchedAt: t, passes: [pass("1", "Åpen", "datex"), pass("2", "Stengt", "datex"), pass("3", "Stengt", "datex"), pass("4", "Kolonnekjøring", "datex"), pass("5", "Åpen")] };
  const site = { fetchedAt: t - 10 * 60_000, passes: [pass("1", "Stengt"), pass("2", "Stengt i perioder"), pass("3", "Vinterstengt"), pass("4", "Åpen"), pass("5", "Stengt")] };
  const f = compareFeedToSite(feed, site);
  assert.deepEqual(f.map((x) => [x.key, x.ours, x.theirs]), [["1", "Åpen", "Stengt"], ["4", "Kolonnekjøring", "Åpen"]]);
  // A site read more than 20 minutes older than the feed isn't compared.
  assert.deepEqual(compareFeedToSite(feed, { ...site, fetchedAt: t - 25 * 60_000 }), []);
});

test("an unbroken span in the text counts as in force, at any hour", () => {
  // Fv. 4505 in Sandnes on 11 December 2026: the weekday hours ended on 20 November,
  // but the second clause keeps the message in force until 31 December 16:00.
  const text =
    "Kan bli ventetid inntil 20 minutter. Vegarbeid, gyldig mellom 07:00 og 16:00 mandag, tirsdag, onsdag, torsdag og fredag fra 26.10.2026 til 20.11.2026, gyldig mellom 26.10.2026 07:00 og 31.12.2026 16:00.|Manuell dirigering.";
  const ws = textWindows(text);
  assert.equal(ws.length, 2);
  assert.deepEqual(ws[1].span, ["2026-10-26T07:00", "2026-12-31T16:00"]);
  assert.equal(inTextWindows(ws, new Date("2026-12-11T15:53:00Z")), true); // Friday 16:53 in Oslo
  assert.equal(inTextWindows(ws, new Date("2026-12-31T15:30:00Z")), false); // 16:30 in Oslo, after the end
  assert.equal(inTextWindows(ws, new Date("2026-10-26T05:30:00Z")), false); // 06:30 in Oslo, before the start
});

test("a skipped check gives one warning line naming the missing source, not a Sentry issue", () => {
  const run = { findings: [], compared: { feed: 91, messages: 40 }, skipped: [] as Array<"feed_vs_site" | "validity_clock"> };
  assert.deepEqual(skipWarnings(run), []);
  // Disagreements are findings of their own, not a skipped check.
  assert.deepEqual(skipWarnings({ ...run, findings: [{ check: "feed_vs_site", key: "1", name: "Hemsedalsfjellet", ours: "open", theirs: "closed" }] }), []);
  const [w, ...rest] = skipWarnings({ ...run, skipped: ["validity_clock"] });
  assert.equal(rest.length, 0);
  assert.match(w, /^Spot check validity_clock skipped: DATEX messages didn't answer$/);
  const [p] = skipWarnings({ ...run, skipped: ["feed_vs_site"], skipReasons: { feed_vs_site: "the pilot's read of vegvesen.no is out of date" } });
  assert.equal(p, "Spot check feed_vs_site skipped: the pilot's read of vegvesen.no is out of date");
});

// Umbukta on 15 December 2026: road works close it from 22:00 to 06:00. The site was read at
// 05:53 Oslo (closed), the feed at 06:08 (open). Both were right at their own time.
const UMBUKTA: RoadMessage = {
  id: "u1",
  recordType: "MaintenanceWorks",
  effect: "closed",
  roads: ["Rv77"],
  locationText: "Umbukta",
  text: "Vegarbeid, vegen er stengt, gyldig mellom 22:00 og 06:00 hver dag fra 01.12.2026 til 20.12.2026.",
  start: "2026-12-01T00:00:00+01:00",
  end: "2026-12-20T23:59:00+01:00",
  periods: [{ times: [{ from: { minutes: 1320, offsetMinutes: null }, to: { minutes: 360, offsetMinutes: null } }] }],
  points: [],
  situationIds: ["NPRA_UMB_1"],
};
const umbukta = (status: string, source?: "datex") => ({ ...pass("umb", status, source), name: "Umbukta", road: "Rv77", roadId: "Rv77" }) as WebPass;

test("compareFeedToSite skips a pass whose closure hours start or end between the two reads", () => {
  const feedAt = Date.parse("2026-12-15T05:08:00Z"); // 06:08 Oslo
  const siteAt = Date.parse("2026-12-14T04:53:00Z") + 86_400_000; // 05:53 Oslo
  const feed = { fetchedAt: feedAt, passes: [umbukta("Åpen", "datex")] };
  const site = { fetchedAt: siteAt, passes: [umbukta("Stengt")] };
  assert.equal(compareFeedToSite(feed, site).length, 1, "without the messages it looks like a disagreement");
  assert.deepEqual(compareFeedToSite(feed, site, [UMBUKTA]), [], "the 06:00 end falls between the reads");
  // At 03:08 nothing changes between the reads, so the same disagreement counts.
  const night = { fetchedAt: Date.parse("2026-12-15T02:08:00Z"), passes: [umbukta("Åpen", "datex")] };
  assert.equal(compareFeedToSite(night, { fetchedAt: Date.parse("2026-12-15T01:53:00Z"), passes: [umbukta("Stengt")] }, [UMBUKTA]).length, 1);
});

test("compareFeedToSite skips a pass whose status Vegvesen set after the site read, and a site read far newer", () => {
  const feedAt = Date.parse("2026-12-15T05:08:00Z");
  const siteAt = feedAt - 15 * 60_000;
  const set = (since: string) => ({ ...umbukta("Åpen", "datex"), statusSince: since }) as WebPass;
  const site = { fetchedAt: siteAt, passes: [umbukta("Stengt")] };
  assert.deepEqual(compareFeedToSite({ fetchedAt: feedAt, passes: [set("2026-12-15T05:01:00Z")] }, site), [], "set at 06:01, after the 05:53 site read");
  assert.equal(compareFeedToSite({ fetchedAt: feedAt, passes: [set("2026-12-15T03:00:00Z")] }, site).length, 1, "set long before both reads");
  assert.deepEqual(compareFeedToSite({ fetchedAt: feedAt, passes: [umbukta("Åpen", "datex")] }, { ...site, fetchedAt: feedAt + 25 * 60_000 }), []);
});
