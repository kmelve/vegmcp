import { test } from "node:test";
import assert from "node:assert/strict";
import { chargersFrom, fastChargersNear, kwOf, positionOf, resetNobilCache } from "../agent/lib/nobil";
import { routesWith, findRoute, ROUTES, routeCopy, todayGroups, wayName, worstState } from "../web/src/content/routes";
import { riskFrom } from "../web/src/lib/route";

// A NOBIL v3 search answer in the shape the API docs give (csmd, attr.st, attr.conn by connector number).
const conn = (kw: string) => ({ "4": { attrtypeid: "4", attrvalid: "32", trans: "CCS/Combo" }, "5": { attrtypeid: "5", attrvalid: "x", trans: kw } });
const answer = {
  Provider: "NOBIL.no",
  chargerstations: [
    { csmd: { id: 1, name: "Fast near", Municipality: "Hol", Position: "(60.50,8.20)", Number_charging_points: 4 }, attr: { st: { "2": { attrvalid: "1", trans: "Public" }, "24": { attrvalid: "1", attrval: "true" } }, conn: { "1": conn("150 kW DC"), "2": conn("50 kW - 500VDC max 125A"), "3": conn("22 kW - 400V 3-phase max 32A") } } },
    { csmd: { id: 2, name: "Slow only", Municipality: "Hol", Position: "(60.51,8.21)", Number_charging_points: 2 }, attr: { st: { "2": { attrvalid: "1" } }, conn: { "1": conn("7,4 kW - 230V 1-phase max 32A") } } },
    { csmd: { id: 3, name: "Private fast", Municipality: "Ål", Position: "(60.52,8.22)", Number_charging_points: 2 }, attr: { st: { "2": { attrvalid: "2", trans: "Visitors" } }, conn: { "1": conn("150 kW DC") } } },
    { csmd: { id: 4, name: "Fast far", Municipality: "Ål", Position: "(60.80,8.50)", Number_charging_points: 6 }, attr: { conn: { "1": conn("300 kW DC") } } },
    { csmd: { id: 5, name: "No position" }, attr: { conn: { "1": conn("150 kW DC") } } },
  ],
};

test("kW and positions read from NOBIL's text", () => {
  assert.equal(kwOf("150 kW DC"), 150);
  assert.equal(kwOf("7,4 kW - 230V 1-phase max 32A"), 7.4);
  assert.equal(kwOf("230V 1-phase max 16A"), null);
  assert.deepEqual(positionOf("(59.87447,10.49982)"), { lat: 59.87447, lon: 10.49982 });
  assert.equal(positionOf("59.8,10.4"), null);
});

test("only public fast chargers come back, nearest first", () => {
  const out = chargersFrom(answer, { lat: 60.5, lon: 8.2 });
  assert.deepEqual(out.map((c) => c.name), ["Fast near", "Fast far"]);
  assert.equal(out[0].maxKw, 150);
  assert.equal(out[0].fastPoints, 2);
  assert.equal(out[0].points, 4);
  assert.equal(out[0].open24h, true);
  assert.equal(out[0].km, 0);
  assert.equal(out[1].open24h, null);
  assert.ok(out[1].km > 30 && out[1].km < 40);
});

test("no key means no call and no chargers", async () => {
  const before = process.env.NOBIL_API_KEY;
  delete process.env.NOBIL_API_KEY;
  let called = false;
  const got = await fastChargersNear({ lat: 60.5, lon: 8.2 }, 40, 6, (async () => { called = true; return new Response("{}"); }) as typeof fetch);
  assert.equal(got, null);
  assert.equal(called, false);
  if (before) process.env.NOBIL_API_KEY = before;
});

test("a key sends one near search and the answer is cached", async () => {
  const before = process.env.NOBIL_API_KEY;
  process.env.NOBIL_API_KEY = "test-key";
  resetNobilCache();
  const bodies: string[] = [];
  const fetcher = (async (_url: string, init?: RequestInit) => { bodies.push(String(init?.body)); return new Response(JSON.stringify(answer)); }) as typeof fetch;
  const a = await fastChargersNear({ lat: 60.5, lon: 8.2 }, 40, 6, fetcher);
  const b = await fastChargersNear({ lat: 60.5, lon: 8.2 }, 40, 6, fetcher);
  assert.equal(bodies.length, 1);
  const sent = new URLSearchParams(bodies[0]);
  assert.equal(sent.get("type"), "near");
  assert.equal(sent.get("apiversion"), "3");
  assert.equal(sent.get("distance"), "40000");
  assert.equal(sent.get("long"), "8.2");
  assert.deepEqual(a, b);
  assert.equal(a?.length, 2);
  if (before) process.env.NOBIL_API_KEY = before; else delete process.env.NOBIL_API_KEY;
  resetNobilCache();
});

test("NOBIL failing gives null, not an error", async () => {
  process.env.NOBIL_API_KEY = "test-key";
  resetNobilCache();
  const got = await fastChargersNear({ lat: 61, lon: 8 }, 40, 6, (async () => { throw new Error("down"); }) as typeof fetch);
  assert.equal(got, null);
  delete process.env.NOBIL_API_KEY;
});

test("the Oslo to Bergen route has its four crossings, and pass pages find it", () => {
  const r = findRoute("oslo-bergen");
  assert.ok(r);
  assert.deepEqual(r.crossings.map((c) => `${c.road} ${c.pass}`), ["E16 Filefjell", "Rv52 Hemsedalsfjellet", "Rv7 Hardangervidda", "E134 Haukelifjell"]);
  assert.deepEqual(routesWith("Haukelifjell", "E134").map((x) => x.slug), ["oslo-bergen", "oslo-haugesund"]);
  assert.deepEqual(routesWith("Dovrefjell", "E6").map((x) => x.slug), ["oslo-trondheim"]);
  assert.deepEqual(routesWith("Vikafjellet", "Rv13").map((x) => x.slug), ["bergen-sogndal"]);
  assert.deepEqual(routesWith("Sognefjellet", "Fv55"), []);
  assert.equal(findRoute("nowhere"), null);
  for (const route of ROUTES) for (const l of ["nb", "en"] as const) assert.ok(route.guide[l].length && route.name[l] && route.crossings.every((c) => c.via[l]));
  // Every route offers a choice, and its slugs are unique.
  for (const route of ROUTES) assert.ok(route.crossings.length >= 2, route.slug);
  assert.equal(new Set(ROUTES.map((r) => r.slug)).size, ROUTES.length);
});

test("route copy counts the roads in words", () => {
  assert.match(routeCopy.nb.lead(2), /^Begge vegene/);
  assert.match(routeCopy.nb.lead(4), /^Alle fire vegene/);
  assert.match(routeCopy.en.lead(2), /^Both roads/);
  assert.match(routeCopy.en.description("Oslo to Trondheim", 2), /both roads\.$/);
});

test("Statens vegvesen's risk for one pass out of a status answer", () => {
  const data = { passes: [{ name: "Haukelifjell", road: "E134", forecast: { hours: 6, closureRiskPercent: 20, convoyRiskPercent: 45 } }, { name: "Filefjell", road: "E16" }] };
  assert.deepEqual(riskFrom(data, "Haukelifjell", "E134"), { hours: 6, closure: 20, convoy: 45 });
  assert.equal(riskFrom(data, "Filefjell", "E16"), null);
  assert.equal(riskFrom(null, "Filefjell", "E16"), null);
});

test("the pass page charger section has words in every language", async () => {
  const { passChargers } = await import("../web/src/content/chargers");
  for (const lang of ["nb", "en", "pl", "lt"] as const) {
    const c = passChargers[lang];
    assert.ok(c.h && c.none && c.open24h && c.credit.includes("CC BY 4.0"), lang);
    assert.match(c.source, /\[NOBIL\]\(https:\/\/info\.nobil\.no\/api\)/, lang);
    assert.match(c.lead(40, "middle"), /40/, lang);
    assert.notEqual(c.lead(40, "ends"), c.lead(40, "middle"), lang);
    assert.match(c.row({ maxKw: 150, fastPoints: 2, km: 6.4 }), /150/, lang);
  }
});

test("a way with no pass is named by its road and label, and is as open as its worst tunnel", () => {
  const r = findRoute("bergen-sogndal")!;
  const tunnelWay = r.crossings.find((c) => !c.pass)!;
  assert.equal(wayName(tunnelWay, "nb"), "E16 gjennom tunnelene");
  assert.equal(wayName(tunnelWay, "en"), "E16 through the tunnels");
  assert.deepEqual(tunnelWay.tunnels?.map((t) => t.name), ["Gudvangatunnelen", "Flenjatunnelen", "Lærdalstunnelen"]);
  assert.equal(wayName({ pass: "Vikafjellet", road: "Rv13" }, "nb"), "Rv13 Vikafjellet");
  assert.equal(worstState(["open", "caution", "open"]), "caution");
  assert.equal(worstState(["open", "closed", "convoy"]), "closed");
  assert.equal(worstState(["open", "unknown"]), "unknown");
  assert.equal(worstState([]), "unknown");
});
test("the route's top sentence keeps open with a warning apart from real problems", () => {
  const xs = [
    { pass: "Dovrefjell", road: "E6", state: "open" },
    { pass: "Kvikne", road: "Rv3", state: "caution" },
    { pass: "Haukelifjell", road: "E134", state: "closed" },
    { pass: "Nowhere", road: "Fv1", state: "something_new" },
  ];
  const g = todayGroups(xs, (x) => `${x.road} ${x.pass}`, (s) => s);
  assert.deepEqual(g, { open: ["E6 Dovrefjell"], warning: ["Rv3 Kvikne"], trouble: ["E134 Haukelifjell (closed)"], unknown: ["Fv1 Nowhere"] });
  const nb = routeCopy.nb.today(g);
  assert.match(nb, /^Åpen nå: E6 Dovrefjell\. Rv3 Kvikne er åpen, men Statens vegvesen har et varsel der\. E134 Haukelifjell \(closed\) har problemer\./);
  assert.doesNotMatch(nb, /Kvikne[^.]*problemer/);
  assert.match(routeCopy.en.today(g), /Rv3 Kvikne is open, but Statens vegvesen has a warning out\./);
  // Only warnings, nothing fully open: no "problems" at all.
  const warnOnly = routeCopy.en.today({ open: [], warning: ["Rv3 Kvikne", "E6 Dovrefjell"], trouble: [], unknown: [] });
  assert.equal(warnOnly, "Rv3 Kvikne and E6 Dovrefjell are open, but Statens vegvesen has warnings out.");
  assert.equal(routeCopy.nb.today({ open: [], warning: [], trouble: ["E6 Dovrefjell (stengt)"], unknown: [] }), "E6 Dovrefjell (stengt) er ikke åpen nå.");
});
