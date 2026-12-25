import { test } from "node:test";
import assert from "node:assert/strict";
import { bandOf, oddsFrom, openChance, shareFrom, trackFor, MIN_TRACK_HOURS } from "../web/src/lib/odds";
import { oddsCopy } from "../web/src/content/odds";
import { itemFrom } from "../web/src/lib/board";
import { LANGS } from "../web/src/content/langs";

test("closure risk falls in the bands the track record is counted in", () => {
  assert.deepEqual([0, 9, 10, 29, 30, 59, 60, 100].map(bandOf), [0, 0, 1, 1, 2, 2, 3, 3]);
});

test("the track record is given only with enough logged hours in the band", () => {
  const rows = [{ band: 1 as const, hours: 400, closed: 36 }, { band: 2 as const, hours: MIN_TRACK_HOURS - 1, closed: 3 }];
  assert.deepEqual(trackFor(rows, 20), rows[0]);
  assert.equal(trackFor(rows, 40), null);
  assert.equal(trackFor(rows, undefined), null);
  assert.equal(trackFor(rows, 70), null);
});

test("shares count caution as open and closed at times as closed, and need a day of log", () => {
  const s = shareFrom({ open: 200, caution: 40, convoy: 50, intermittent_closures: 5, closed: 5, unknown: 3 }, "2026-12-11T00:00:00.000Z")!;
  assert.deepEqual(s, { open: 80, convoy: 17, closed: 3, hours: 300, since: "2026-12-11T00:00:00.000Z" });
  assert.equal(shareFrom({ open: 10 }, "2026-12-24T00:00:00.000Z"), null);
});

test("the chance it doesn't close is 100 minus Statens vegvesen's closure risk", () => {
  assert.equal(openChance({ hours: 6, closure: 35, convoy: 60 }), 65);
  assert.equal(openChance({ hours: 6, convoy: 60 }), null);
  assert.equal(openChance(null), null);
  const o = oddsFrom({ hours: 6, closure: 20 }, [{ band: 1, hours: 400, closed: 36 }], null);
  assert.equal(o.track?.closed, 36);
});

test("the live read keeps Statens vegvesen's risk", () => {
  const body = { passes: [{ name: "Haukelifjell", road: "E134", state: "open", forecast: { hours: 6, closureRiskPercent: 0, convoyRiskPercent: 1 } }] };
  assert.deepEqual(itemFrom(body, "pass", "Haukelifjell", "E134")?.risk, { hours: 6, closure: 0, convoy: 1 });
});

test("odds copy says what the numbers rest on", () => {
  const nb = oddsCopy.nb;
  assert.equal(nb.soon({ hours: 6, closure: 35, convoy: 60 }, 65), "Statens vegvesen anslår 35 % sjanse for stenging og 60 % for kolonnekjøring. Det gir 65 % sjanse for at den ikke stenger.");
  assert.equal(nb.track({ band: 1, hours: 400, closed: 36 }), "Når Statens vegvesen har gitt 10–29 % sjanse for stenging, har en fjellovergang stengt innen 6 timer i 9 % av 400 timer vi har logget, talt for alle fjellovergangene vi følger.");
  assert.equal(oddsCopy.en.share({ open: 81, convoy: 14, closed: 5, hours: 336, since: "2026-12-11T12:00:00.000Z" }, "Haukelifjell"), "Since 11 December (14 days), Haukelifjell has been open 81% of the time, in convoy 14% and closed 5%.");
  for (const l of LANGS) assert.match(oddsCopy[l].lead, /2026/, l);
});

test("big hour counts get the language's thousands separator", () => {
  const row = { band: 0 as const, hours: 13329, closed: 266 };
  assert.match(oddsCopy.nb.track(row), /av 13\u00a0329 timer/);
  assert.match(oddsCopy.en.track(row), /of 13,329 hours/);
  assert.match(oddsCopy.pl.track(row), /łącznie: 13\u00a0329/);
  assert.match(oddsCopy.lt.track(row), /iš viso: 13\u00a0329/);
});

test("at 0 % closure risk the page doesn't claim a 100 % chance", () => {
  for (const l of LANGS) {
    const t = oddsCopy[l].soon({ hours: 6, closure: 0, convoy: 2 }, 100);
    assert.doesNotMatch(t, /100/, l);
  }
  assert.equal(oddsCopy.nb.soon({ hours: 6, closure: 0, convoy: 2 }, 100), "Statens vegvesen anslår 0 % sjanse for stenging og 2 % for kolonnekjøring. Det er det laveste tallet de gir, men en stenging kan likevel komme på kort varsel.");
  assert.match(oddsCopy.en.soon({ hours: 6, closure: 35, convoy: 60 }, 65), /65% chance it doesn't close/);
});
