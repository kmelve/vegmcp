import { test } from "node:test";
import assert from "node:assert/strict";

process.env.VEGMCP_DEMO = "1";
const q = await import("../agent/lib/queries");
const { normaliseRoad } = await import("../agent/lib/roads");

const AT = "2026-12-09T10:00:00+01:00";

test("normalises road numbers", () => {
  assert.equal(normaliseRoad("E 16"), "E16");
  assert.equal(normaliseRoad("RV7"), "Rv7");
  assert.equal(normaliseRoad("riksveg 7"), "Rv7");
  assert.equal(normaliseRoad("fylkesvei 55"), "Fv55");
  assert.equal(normaliseRoad("Fv.55"), "Fv55");
  assert.equal(normaliseRoad("hello"), null);
});

test("pass status reads convoy, winter closure and closure", async () => {
  const r = await q.passStatus({ at: AT });
  const by = Object.fromEntries(r.passes.map((p) => [p.id, p.state]));
  assert.equal(by.hardangervidda, "convoy");
  assert.equal(by.sognefjellet, "winter_closed");
  assert.equal(by.haukelifjell, "closed");
  assert.equal(by.dovrefjell, "caution");
  assert.equal(by.filefjell, "caution");
  assert.equal(by.saltfjellet, "open");
  assert.equal(r.passes[0].state === "open", false, "problems are listed first");
  assert.match(r.source, /Statens vegvesen/);
  assert.ok(r.demo);
});

test("single pass lookup by loose name", async () => {
  const r = await q.passStatus({ pass: "Hardangervidda", at: AT });
  assert.equal(r.passes.length, 1);
  assert.match(r.passes[0].messages[0].text, /Kolonnekjøring/);
  assert.equal((r.passes[0] as { cause?: string }).cause, "weather");
});

test("a lookup of one closed pass gives the cause and their line about reopening; the full list doesn't", async () => {
  const one = (await q.passStatus({ pass: "Haukelifjell", at: AT })).passes[0] as { cause?: string; reopening?: string };
  assert.equal(one.cause, "weather");
  assert.equal(one.reopening, "Ny vurdering kl. 12:00.");
  const all = await q.passStatus({ at: AT });
  assert.ok(all.passes.every((p) => !("cause" in p) && !("reopening" in p)));
  assert.ok(!("cause" in (await q.passStatus({ pass: "Saltfjellet", at: AT })).passes[0]));
});

test("convoy message ends at 18:00, so the pass is open after that", async () => {
  const r = await q.passStatus({ pass: "hardangervidda", at: "2026-12-09T19:00:00+01:00" });
  assert.equal(r.passes[0].state, "open");
});

test("road messages filter by road and effect", async () => {
  const r = await q.roadMessages({ roads: ["E6"], at: AT });
  assert.equal(r.total, 1);
  assert.equal(r.messages[0].effect, "lane_restriction", "roadworks with manual direction");
  const closed = await q.roadMessages({ effects: ["closed"], at: AT });
  assert.deepEqual(closed.messages.map((m) => m.roads[0]), ["E134"]);
});

test("near filter uses coordinates", async () => {
  const r = await q.roadMessages({ near: { lat: 61.17, lon: 8.22, radiusKm: 10 }, at: AT });
  assert.deepEqual(r.messages.map((m) => m.roads[0]), ["E16"]);
});

test("trip check over Hardangervidda flags the convoy", async () => {
  const r = await q.tripCheck({ roads: ["E18", "rv 7"], departure: "2026-12-09T08:00:00+01:00", arrival: "2026-12-09T15:00:00+01:00" });
  assert.deepEqual(r.roads, ["E18", "Rv7"]);
  assert.match(r.verdict, /could stop or delay/);
  assert.equal(r.passes.find((p) => p.name === "Hardangervidda")?.state, "convoy");
});

test("trip check rejects bad input", async () => {
  await assert.rejects(q.tripCheck({ roads: ["nowhere"] }), /Could not read the road/);
  await assert.rejects(q.passStatus({ pass: "Atlantis" }), /Unknown pass/);
});

test("message text stays Norwegian and carries the terms note", async () => {
  const r = await q.roadMessages({ roads: ["Rv7"], at: AT });
  assert.equal(r.messageLanguage, "nb");
  assert.match(r.terms, /must not be translated/);
  assert.match(r.messages[0].text, /Kolonnekjøring på grunn av snøfokk/);
});
