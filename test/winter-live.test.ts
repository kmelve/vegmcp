import { test } from "node:test";
import assert from "node:assert/strict";
import { rankPasses, roundHours, partOf, busiestPart, daylight, gapKm, wltpFor, osloMidnight } from "../web/src/lib/winter";
import { winterLive } from "../web/src/content/winter-live";
import { winter } from "../web/src/content/winter";
import { LANGS } from "../web/src/content/langs";

const row = (name: string, closings: number, convoys: number) => ({ name, slug: name.toLowerCase(), closings, closedHours: null, convoys, convoyHours: null });

test("the busiest passes come first, and passes that never closed or had convoys are left out", () => {
  const out = rankPasses([row("A", 1, 9), row("B", 4, 0), row("C", 0, 0), row("D", 1, 12)], 3);
  assert.deepEqual(out.map((r) => r.name), ["B", "D", "A"]);
});

test("hours round to halves under 3 and whole hours above, never to zero", () => {
  assert.equal(roundHours(0.1), 0.5);
  assert.equal(roundHours(1.3), 1.5);
  assert.equal(roundHours(7.4), 7);
});

test("parts of the day and the busiest one", () => {
  assert.deepEqual([0, 5, 6, 11, 12, 17, 18, 23].map(partOf), ["night", "night", "morning", "morning", "afternoon", "afternoon", "evening", "evening"]);
  assert.equal(busiestPart({ night: 9, morning: 5, afternoon: 3, evening: 7 }), "night");
  assert.equal(busiestPart({ night: 2, morning: 2, afternoon: 2, evening: 2 }), null);
  assert.equal(busiestPart({ night: 3, morning: 0, afternoon: 0, evening: 0 }), null, "too few closings to say");
});

test("Oslo's midnight in winter and in summer", () => {
  assert.equal(osloMidnight(new Date("2026-12-25T12:00:00Z")).toISOString(), "2026-12-24T23:00:00.000Z");
  assert.equal(osloMidnight(new Date("2026-07-01T12:00:00Z")).toISOString(), "2026-06-30T22:00:00.000Z");
});

test("daylight on Christmas Day: short in the south, none in Troms, midnight sun in June", () => {
  const xmas = new Date("2026-12-25T12:00:00Z");
  const south = daylight(59.81, 7.2, xmas);
  assert.ok(south.rise && south.rise >= "09:15" && south.rise <= "09:50", south.rise ?? "none");
  assert.ok(south.set && south.set >= "15:15" && south.set <= "15:45", south.set ?? "none");
  assert.ok(south.lightMinutes > south.sunMinutes);
  const north = daylight(69.95, 21.45, xmas);
  assert.equal(north.rise, null);
  assert.equal(north.sunMinutes, 0);
  assert.ok(north.lightMinutes > 120 && north.lightMinutes < 360, String(north.lightMinutes));
  assert.equal(daylight(69.95, 21.45, new Date("2026-06-21T12:00:00Z")).sunMinutes, 24 * 60);
});

test("charger to charger and the rated range to plan for", () => {
  assert.equal(gapKm([6.4, 31.2], 87.5), 125);
  // 125 km at 62 % of rated range, arriving with 20 % left: 252 km, rounded up to 260.
  assert.equal(wltpFor(125), 260);
});

test("the data parts have their copy in every language, and the guide never calls itself a draft", () => {
  for (const l of LANGS) {
    const w = winterLive[l];
    assert.ok(w.recordLead("11. desember 2026", 24).includes("24"), l);
    assert.ok(w.partLine(w.part.night).endsWith("."), l);
    assert.match(w.atLeast(260), /260 km/, l);
    assert.equal(w.span(252), l === "nb" ? "4 t 12 min" : w.span(252), l);
    assert.doesNotMatch(JSON.stringify(winter[l]), /\b(utkast|draft|wersja robocza|juodraštis)\b/i, l);
  }
});
