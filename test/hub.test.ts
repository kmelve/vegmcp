import { test } from "node:test";
import assert from "node:assert/strict";
import { countGroups, groupOf, hubRows, riskShown } from "../web/src/lib/hub";
import { hubAnswer, hubCopy, placeName } from "../web/src/content/hub";
import { LANGS } from "../web/src/content/langs";
import type { RoadItem } from "../web/src/lib/roads";

const item = (name: string, road: string, state: string): RoadItem =>
  ({ kind: "pass", itemId: name, slug: name.toLowerCase(), name, road, state, since: "", seenAt: "", lat: null, lon: null }) as RoadItem;

test("states fall in the groups the count line names", () => {
  assert.equal(groupOf("open"), "open");
  assert.equal(groupOf("caution"), "warning");
  assert.equal(groupOf("convoy"), "restricted");
  assert.equal(groupOf("intermittent_closures"), "restricted");
  assert.equal(groupOf("closed"), "closed");
  assert.equal(groupOf("winter_closed"), "closed");
  assert.equal(groupOf("something new"), "unknown");
  assert.deepEqual(countGroups([{ state: "open" }, { state: "caution" }, { state: "winter_closed" }]), { open: 1, warning: 1, restricted: 0, closed: 1, unknown: 0 });
});

test("hub rows take the live status and risk, and the logged state where the live read has none", () => {
  const items = [item("Haukelifjell", "E134", "open"), item("Valdresflye", "Fv51", "winter_closed")];
  const status = { passes: [{ name: "Haukelifjell", road: "E134", state: "convoy", forecast: { hours: 6, closureRiskPercent: 20, convoyRiskPercent: 70 } }] };
  const rows = hubRows(items, status);
  assert.equal(rows[0].state, "convoy");
  assert.equal(rows[0].live, true);
  assert.deepEqual(rows[0].risk, { hours: 6, closure: 20, convoy: 70 });
  assert.equal(rows[1].state, "winter_closed");
  assert.equal(rows[1].live, false);
  assert.equal(riskShown(rows[0].risk), true);
  assert.equal(riskShown({ hours: 6, closure: 0, convoy: 5 }), false);
  assert.deepEqual(hubRows(items, null).map((r) => r.state), ["open", "winter_closed"]);
});

test("the count line counts open passes with a warning as open, and leaves out empty groups", () => {
  const c = { open: 40, warning: 5, restricted: 0, closed: 10, unknown: 0 };
  assert.equal(hubCopy.nb.count(c, "08:15"), "Kl. 08:15 er 45 av 55 fjelloverganger vi følger åpne. 5 av dem har et varsel fra Statens vegvesen. 10 er stengt eller vinterstengt.");
  assert.equal(hubCopy.en.count(c, "08:15"), "At 08:15 Norway time, 45 of the 55 mountain passes we follow are open. 5 of them have a warning from Statens vegvesen. 10 are closed or closed for winter.");
  assert.equal(hubCopy.nb.count({ open: 3, warning: 0, restricted: 0, closed: 0, unknown: 0 }, "08:15"), "Kl. 08:15 er 3 av 3 fjelloverganger vi følger åpne.");
  for (const l of LANGS) assert.match(hubCopy[l].count(c, "08:15"), /45/, l);
});

test("each answer starts with yes, no or partly, then risk, charger and the time", () => {
  const a = hubAnswer("nb", { state: "caution", name: "Haukelifjell", road: "E134", risk: { hours: 6, closure: 35, convoy: 60 }, shown: true, nearest: { name: "Haukeliseter", place: "Vinje", km: 4.2, maxKw: 150 }, searched: true, radiusKm: 40, time: "08:15" });
  assert.equal(a, "Ja, E134 Haukelifjell er åpen, men Statens vegvesen har et varsel der. Statens vegvesen anslår 35 % sjanse for stenging og 60 % for kolonnekjøring de neste 6 timene. Nærmeste hurtiglader vi finner er Haukeliseter i Vinje, opptil 150 kW og 4,2 km unna i luftlinje. Sjekket kl. 08:15.");
  const b = hubAnswer("en", { state: "winter_closed", name: "Valdresflye", road: "Fv51", risk: null, shown: false, nearest: null, searched: true, radiusKm: 40, time: "08:15" });
  assert.equal(b, "No, Fv51 Valdresflye is closed for winter. NOBIL shows no public fast chargers within 40 km of the pass. Checked at 08:15 Norway time.");
  const c = hubAnswer("en", { state: "open", name: "Dovrefjell", road: "E6", risk: null, shown: false, nearest: null, searched: false, radiusKm: 40, time: "08:15" });
  assert.equal(c, "Yes, E6 Dovrefjell is open. Checked at 08:15 Norway time.");
  for (const l of LANGS) for (const s of ["open", "caution", "convoy", "intermittent_closures", "closed", "winter_closed", "unknown"]) assert.ok(hubCopy[l].answer(s, "X", "E1").length > 5, `${l} ${s}`);
});

test("municipality names from NOBIL read as names", () => {
  assert.equal(placeName("ULLENSVANG"), "Ullensvang");
  assert.equal(placeName("ØYSTRE SLIDRE"), "Øystre Slidre");
  assert.equal(placeName("NORD-AURDAL"), "Nord-Aurdal");
  assert.equal(placeName(""), "");
});
