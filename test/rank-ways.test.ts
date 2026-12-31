// Which way over the mountains today: the ranking trip_check and the route pages share, the
// sentence built from it, the routes in both directions, and what counts against a trip.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rankWays, wayState, type RankWay } from "../agent/lib/rank-ways";
import { onTheWay, routeBetween, roadsOn, TRIP_ROUTES } from "../agent/lib/trip-routes";
import { findPlace } from "../agent/lib/places";
import { couldStop, isAnimalWarning, isRamp, mergeNotices } from "../agent/lib/trip-messages";
import { pickParts, routeCopy, ROUTES, wayOver } from "../web/src/content/routes";
import type { RoadMessage } from "../agent/lib/situations";

const way = (state: string | null, closure?: number, convoy?: number, tunnels: RankWay["tunnels"] = []): RankWay => ({ state, risk: closure == null && convoy == null ? null : { closure, convoy }, tunnels });
const place = (n: string) => findPlace(n)!;

test("the lowest risk among open ways is the pick, by closure and then convoy driving", () => {
  const r = rankWays([way("open", 9, 20), way("open", 1, 3), way("open", 30, 60), way("closed", 100, 0)]);
  assert.deepEqual(r.order, [1, 0, 2, 3]);
  assert.equal(r.pick, 1);
  assert.equal(r.basis, "risk");
  const tie = rankWays([way("open", 10, 40), way("open", 10, 5)]);
  assert.deepEqual([tie.order, tie.pick], [[1, 0], 1]);
});

test("open roads come first, with a warning or not, then convoy, closed at times, unknown, closed", () => {
  const r = rankWays([way("winter_closed"), way("something_new"), way("intermittent_closures", 0, 0), way("convoy", 0, 0), way("caution", 30, 40), way("open", 2, 4)]);
  assert.deepEqual(r.order, [5, 4, 3, 2, 1, 0]);
  assert.equal(r.pick, 5);
  assert.equal(r.basis, "risk");
  assert.equal(r.someUnknown, true);
});

test("all closed or unknown: no pick", () => {
  const closed = rankWays([way("closed", 100, 0), way("winter_closed")]);
  assert.deepEqual([closed.pick, closed.basis], [null, "all_closed"]);
  const unknown = rankWays([way("closed"), way("unknown", 0, 0)]);
  assert.deepEqual([unknown.pick, unknown.basis, unknown.about], [null, "unknown", [1]]);
  assert.equal(rankWays([]).pick, null);
});

test("a closed tunnel shared by two ways closes both, and an unknown one makes them unknown", () => {
  const four = (tunnel: string) => [way("open", 0, 0, [{ name: "Lærdalstunnelen", state: tunnel }]), way("open", 0, 0, [{ name: "Lærdalstunnelen", state: tunnel }]), way("open", 8, 20), way("closed")];
  const shut = rankWays(four("closed"));
  assert.deepEqual([shut.pick, shut.basis], [2, "only"]);
  assert.deepEqual(shut.ways.find((w) => w.index === 0)!.reasons, [{ code: "status", state: "closed" }, { code: "tunnel_closed", name: "Lærdalstunnelen" }]);
  const unknown = rankWays(four("unknown"));
  assert.deepEqual([unknown.pick, unknown.order[0], unknown.someUnknown], [2, 2, true]);
  assert.equal(wayState({ state: null, tunnels: [{ name: "a", state: "open" }, { name: "b", state: "caution" }] }), "caution");
  assert.equal(wayState({ state: null, tunnels: [] }), "unknown");
});

test("the risk decides between open roads, not whether one has a warning", () => {
  // Oslo to Bergen on 31 December 2026 at 23:31Z: Rv7 had no warning, but far more risk of convoy driving.
  const tunnel = "Vegarbeid. Lysregulering.";
  const tonight = rankWays([
    way("open", 4, 45),
    { ...way("open", 0, 9, [{ name: "Lærdalstunnelen", state: "caution" }]), notices: [tunnel] },
    { ...way("open", 1, 4, [{ name: "Lærdalstunnelen", state: "caution" }]), notices: [tunnel] },
    { ...way("caution", 2, 17), notices: ["Glatt vegbane."] },
  ]);
  assert.deepEqual(tonight.order, [2, 1, 3, 0], "Rv52, E16, E134, and Rv7 last");
  assert.deepEqual([tonight.pick, tonight.basis, tonight.about], [null, "equal", [2, 1]]);
  assert.match(routeCopy.en.pick(pickParts(tonight, (i) => ["Rv7", "E16", "Rv52", "E134"][i], (s) => s)), /Rv52 \(caution\) and E16 \(caution\) have about the same risk\. Rv52 has 1% for a closure and 4% for convoy driving, E16 has 0%/);
  // A clear gap is a pick, warning or not.
  const clear = rankWays([way("open", 45, 60), way("caution", 1, 2)]);
  assert.deepEqual([clear.pick, clear.basis], [1, "risk"]);
  // Convoy driving that is there now isn't made up for by a low forecast.
  assert.equal(rankWays([way("open", 45, 60), way("convoy", 1, 2)]).pick, 0);
});

test("a warning counts by what it says", () => {
  const with_ = (text: string) => rankWays([way("open", 2, 4), { ...way("caution", 1, 0), notices: [text] }]).order;
  assert.deepEqual(with_("Vegarbeid."), [1, 0]);
  assert.deepEqual(with_("Fare for steinsprang."), [0, 1]);
});

test("about equal, a clear lead, and better on closure but worse on convoy driving", () => {
  const equal = rankWays([way("open", 4, 9), way("open", 1, 5), way("open", 40, 60)]);
  assert.deepEqual([equal.pick, equal.basis, equal.about], [null, "equal", [1, 0]]);
  assert.equal(rankWays([way("open", 6, 5), way("open", 1, 5)]).pick, 1);
  assert.equal(rankWays([way("open", 1, 40), way("open", 3, 5)]).pick, 1);
  const mixed = rankWays([way("open", 8, 0), way("open", 1, 40)]);
  assert.deepEqual([mixed.pick, mixed.basis, mixed.about], [null, "mixed", [0, 1]]);
});

test("a missing risk sorts after a known one and is said", () => {
  const r = rankWays([way("open"), way("open", 20, 30), way("open", 2, 3)]);
  assert.deepEqual([r.order, r.pick, r.someWithoutRisk], [[2, 1, 0], 2, true]);
  assert.ok(r.ways[2].reasons.some((x) => x.code === "no_risk"));
  const nothing = rankWays([way("open"), way("open", 20, 30)]);
  assert.deepEqual([nothing.pick, nothing.basis], [null, "no_risk"]);
});

test("leaving later than the risk covers: status now, no pick", () => {
  const now = Date.parse("2026-12-31T10:00:00Z");
  const ways = [way("convoy", 1, 1), way("open", 50, 50), way("open", 1, 1)];
  const later = rankWays(ways, { now, departure: now + 7 * 3600_000 });
  assert.deepEqual([later.pick, later.basis, later.order], [null, "later", [1, 2, 0]]);
  assert.ok(later.ways.every((w) => w.risk === null));
  assert.equal(rankWays(ways, { now, departure: now + 5 * 3600_000 }).pick, 2);
});

test("a published closure during the trip puts a way behind the open ones", () => {
  const r = rankWays([{ ...way("open", 0, 0), closesSoon: "Lærdalstunnelen" }, way("open", 10, 10)]);
  assert.deepEqual([r.order, r.pick, r.basis], [[1, 0], 1, "status"]);
  assert.ok(r.ways[1].reasons.some((x) => x.code === "planned_closure" && x.name === "Lærdalstunnelen"));
});

test("a road with no risk known isn't picked over an open one that has a number", () => {
  const missing = rankWays([way("open"), way("caution", 0, 0)]);
  assert.deepEqual([missing.pick, missing.basis, missing.about], [null, "no_risk", [1, 0]]);
  assert.equal(rankWays([way("open", 60, 60), way("caution", 0, 0)]).pick, 1);
  assert.equal(rankWays([way("open", undefined, 80), way("caution", 0, 0)]).pick, null, "a convoy number alone isn't a closure risk");
  // Next to convoy driving that is there now, an open road is still the better status.
  assert.equal(rankWays([way("open"), way("convoy", 0, 0)]).pick, 0);
});

test("a warning without a number blocks a pick over another open road, and is said", () => {
  const warned = { ...way("open"), possibly: "closed" as const };
  const r = rankWays([warned, way("caution")]);
  assert.deepEqual([r.pick, r.basis], [null, "no_risk"]);
  assert.ok(r.ways[0].reasons.some((x) => x.code === "possibly" && x.state === "closed"));
  const only = pickParts(rankWays([warned, way("closed")]), (i) => ["E16", "Rv7"][i], (s) => s);
  assert.match(routeCopy.en.pick(only), /E16 is the only one.*warns that E16 may close\.$/);
  assert.match(routeCopy.nb.pick(only), /varsler at E16 kan bli stengt\.$/);
});

test("a road in convoy isn't called the best status when a better one only has a planned closure", () => {
  const r = rankWays([{ ...way("open", 1, 1), closesSoon: "Filefjell" }, way("convoy", 50, 100)]);
  assert.deepEqual([r.pick, r.basis, r.someClosing], [1, "status", true]);
  assert.match(routeCopy.en.pick(pickParts(r, (i) => ["E16", "Rv7"][i], (s) => s)), /Rv7 has the best status of the roads without a planned closure/);
});

test("the route page's first sentence, in Norwegian and English", () => {
  const cross = ROUTES[0].crossings;
  const say = (lang: "nb" | "en", ways: RankWay[]) => {
    const words = lang === "nb" ? { caution: "åpen, varsel", convoy: "kolonnekjøring" } : { caution: "open, warning", convoy: "convoy driving" };
    return routeCopy[lang].pick(pickParts(rankWays(ways), (i) => wayOver(cross[i], lang), (s) => (words as Record<string, string>)[s] ?? s));
  };
  const clear = [way("open", 9, 20), way("open", 1, 3), way("open", 30, 60), way("closed")];
  assert.equal(say("en", clear), "Right now, Rv52 over Hemsedalsfjellet has the lowest risk: 1% for a closure and 3% for convoy driving in the next 6 hours.");
  assert.equal(say("nb", clear), "Akkurat nå har Rv52 over Hemsedalsfjellet lavest risiko: 1 % for stenging og 3 % for kolonnekjøring de neste 6 timene.");
  const cases: RankWay[][] = [
    clear,
    [way("closed"), way("closed"), way("closed"), way("closed")],
    [way("unknown"), way("closed"), way("unknown"), way("unknown")],
    [way("open", 1, 1), way("open", 2, 2), way("closed"), way("unknown")],
    [way("open", 8, 0), way("open", 1, 40), way("closed"), way("closed")],
    [way("open"), way("open"), way("convoy"), way("closed")],
    [way("convoy", 10, 100), way("closed"), way("unknown"), way("closed")],
    [way("open"), way("caution", 10, 20), way("closed"), way("closed")],
  ];
  for (const ways of cases) {
    for (const lang of ["nb", "en"] as const) {
      const line = say(lang, ways);
      assert.match(line, /^(Akkurat nå|Right now).*\.$/);
      assert.doesNotMatch(line, /undefined|null|NaN|\btrygg|\bsafe/i);
    }
  }
  assert.equal(say("en", cases[6]), "Right now, E16 over Filefjell (convoy driving) is the only one of the roads we have a status for that isn't closed. The risk is 10% for a closure and 100% for convoy driving in the next 6 hours.");
  assert.match(routeCopy.nb.basisNote, /ikke noe om kjøretid.*neste 6 timene/);
  assert.match(routeCopy.en.basisNote, /nothing about driving time.*next 6 hours/);
});

test("routes are found in both directions, with or without Norwegian letters", () => {
  assert.equal(routeBetween(place("Oslo"), place("Bergen"))?.slug, "oslo-bergen");
  assert.equal(routeBetween(place("bergen"), place("OSLO"))?.slug, "oslo-bergen");
  assert.equal(routeBetween(place("Karmoy"), place("Oslo, Norge"))?.slug, "oslo-haugesund");
  assert.equal(routeBetween(place("Karmøy"), place("Oslo"))?.slug, "oslo-haugesund");
  assert.equal(routeBetween(place("Trondheim"), place("Bergen")), null);
  assert.equal(place("Tromsoe").id, "tromso");
  assert.equal(place("Aalesund").id, "alesund");
  assert.equal(findPlace("Lærdal"), null);
  assert.equal(findPlace(undefined), null);
  // The site's routes are the shared ones, with words for each way.
  assert.deepEqual(ROUTES.map((r) => r.slug), TRIP_ROUTES.map((r) => r.slug));
  for (const r of ROUTES) for (const c of r.crossings) assert.ok(c.via?.nb && c.via.en && (c.pass || c.label), `${r.slug} ${c.road}`);
  assert.deepEqual(roadsOn(TRIP_ROUTES[1]), ["E6", "Rv3"]);
});

test("between Trondheim and Oslo lie Dovrefjell and Kvikne, not the passes further north on the E6", () => {
  const [a, b] = [place("Trondheim"), place("Oslo")];
  const on = (lat: number, lon: number) => onTheWay(a, b, { lat, lon });
  assert.equal(on(62.27, 9.57), true, "Dovrefjell");
  assert.equal(on(62.55, 10.3), true, "Kvikne");
  assert.equal(on(66.55, 15.32), false, "Saltfjellet");
  assert.equal(on(69.95, 21.45), false, "Kvænangsfjellet");
});

const msg = (over: Partial<RoadMessage>): RoadMessage => ({ id: "m", recordType: "MaintenanceWorks", effect: "closed", roads: ["E6"], locationText: "E6 Soknedal", text: "Vegarbeid. Stengt i perioder.", points: [], ...over });

test("one notice under two effects is one, and ramps and animals don't count as stopping the trip", () => {
  const merged = mergeNotices([msg({ id: "a", effect: "intermittent_closures" }), msg({ id: "b", effect: "closed" }), msg({ id: "c", locationText: "E6 Berkåk" })]);
  assert.deepEqual(merged.map((m) => m.id), ["b", "c"], "the worst effect is kept");
  assert.equal(mergeNotices([msg({ text: "" }), msg({ text: "", effect: "convoy" })]).length, 2, "no text, nothing to merge by");
  assert.equal(isRamp(msg({ roads: ["E16"], locationText: "E16 (avkjøringsveg) Sønsterud" })), true);
  assert.equal(isRamp(msg({ locationText: "E6 påkjøringsvei Ringebu" })), true);
  assert.equal(isRamp(msg({ text: "Stengt. Omkjøring via avkjøringsveg." })), false, "only the place says it is a ramp");
  assert.equal(couldStop(msg({ locationText: "E16 (avkjøringsveg) Sønsterud" })), false);
  assert.equal(isAnimalWarning(msg({ effect: "obstruction", recordType: "AnimalPresenceObstruction", text: "Fare for rein på vegen." })), true);
  assert.equal(isAnimalWarning(msg({ effect: "obstruction", recordType: "GeneralObstruction", text: "Løse dyr på vegen." })), true);
  assert.equal(couldStop(msg({ effect: "obstruction", recordType: "EnvironmentalObstruction", text: "Steinskred. Sauer på vegen." })), true);
  assert.equal(couldStop(msg({ effect: "closed", text: "Stengt på grunn av dyr på vegen." })), true, "a closed road counts whatever closed it");
});
