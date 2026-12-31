// trip_check with places: the ways over the mountains ranked, only what lies on the trip, and the
// same notice counted once. Snapshots like the ones the live tool gave on Dec 31, 2026.
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import type { RoadMessage } from "../agent/lib/situations";
import type { WebPassRow, WebTunnelRow } from "../agent/lib/web-source";
process.env.VEGMCP_DEMO = "1";

const datex = await import("../agent/lib/datex");
const web = await import("../agent/lib/web-source");
const q = await import("../agent/lib/queries");

const NOW = new Date("2026-12-31T09:00:00Z");
const pass = (id: string, name: string, road: string, lat: number, lon: number, status = "Åpen", risk?: [number, number]) => ({
  row: { id, name, road, status, notes: [], lat, lon } as WebPassRow,
  risk,
});
const PASSES = [
  pass("1", "Filefjell", "E16", 61.17, 8.22, "Åpen", [6, 12]),
  pass("2", "Hemsedalsfjellet", "Rv52", 61.0, 8.45, "Åpen", [1, 3]),
  pass("3", "Hardangervidda", "Rv7", 60.42, 7.6, "Åpen", [30, 55]),
  pass("4", "Haukelifjell", "E134", 59.81, 7.2, "Stengt"),
  pass("5", "Dovrefjell", "E6", 62.27, 9.57, "Åpen", [2, 2]),
  pass("6", "Kvikne", "Rv3", 62.55, 10.3, "Åpen", [12, 20]),
  pass("7", "Saltfjellet", "E6", 66.55, 15.32, "Stengt"),
  pass("8", "Kvænangsfjellet", "E6", 69.95, 21.45, "Kolonnekjøring"),
  pass("9", "Vikafjellet", "Rv13", 60.93, 6.55, "Åpen", [2, 4]),
];
const tunnel = (id: string, name: string, status = "Åpen"): WebTunnelRow => ({ id, name, road: "E16", status, notes: [], url: `https://www.vegvesen.no/trafikk/tunneler/${id}` });
const TUNNELS = (laerdal = "Åpen") => [tunnel("1", "Lærdalstunnelen", laerdal), tunnel("2", "Gudvangatunnelen"), tunnel("3", "Flenjatunnelen")];
const message = (id: string, effect: RoadMessage["effect"], road: string, place: string, text: string, lat: number, lon: number, recordType = "MaintenanceWorks"): RoadMessage =>
  ({ id, recordType, effect, roads: [road], locationText: place, text, points: [{ lat, lon }] });
const WORKS = "Vegarbeid. Vegen er stengt i korte perioder.";
const MESSAGES = [
  message("a1", "closed", "E6", "E6 Soknedal", WORKS, 62.95, 10.2),
  message("a2", "intermittent_closures", "E6", "E6 Soknedal", WORKS, 62.95, 10.2),
  message("b", "obstruction", "E6", "E6 Dovre", "Fare for elg på vegen.", 62.0, 9.25, "AnimalPresenceObstruction"),
  message("c", "closed", "E6", "E6 Alta", "Stengt på grunn av skred.", 69.97, 23.3),
  message("d", "closed", "E16", "E16 (avkjøringsveg) Sønsterud", "Stengt.", 60.1, 10.2),
];

async function trip(input: Parameters<typeof q.tripCheck>[0], opts: { tunnels?: WebTunnelRow[] | null; messages?: RoadMessage[] } = {}): Promise<any> {
  mock.timers.enable({ apis: ["Date"], now: NOW });
  try {
    const passes = web.toWebPasses(PASSES.map((p) => p.row)).map((p, i) => {
      const risk = PASSES[i].risk;
      return risk ? { ...p, forecast: { hours: 6, closureRiskPercent: risk[0], convoyRiskPercent: risk[1] } } : p;
    });
    const tunnels = opts.tunnels === null ? {} : { tunnels: web.toWebTunnels(opts.tunnels ?? TUNNELS()), tunnelsFetchedAt: NOW.getTime() };
    datex.setCacheForTests({ fetchedAt: NOW.getTime(), messages: [...(opts.messages ?? MESSAGES), ...web.webPassesToMessages(passes)], demo: false, datex: { fetchedAt: NOW.getTime() }, web: { passes, ...tunnels } });
    return await q.tripCheck(input);
  } finally {
    mock.timers.reset();
  }
}

test("Oslo to Bergen ranks the four ways and names a pick, in both directions", async () => {
  for (const [from, to] of [["Oslo", "Bergen"], ["bergen", "oslo"]]) {
    const r = await trip({ from, to });
    assert.equal(r.route, "oslo-bergen");
    assert.deepEqual(r.ways.map((w: any) => [w.rank, w.way, w.state]), [[1, "Rv52 Hemsedalsfjellet", "open"], [2, "E16 Filefjell", "open"], [3, "Rv7 Hardangervidda", "open"], [4, "E134 Haukelifjell", "closed"]]);
    assert.equal(r.pick, "Rv52 Hemsedalsfjellet");
    assert.equal(r.pickBasis, "risk");
    assert.equal(r.riskHours, 6);
    assert.match(r.verdict, /^Rv52 Hemsedalsfjellet \(open\) has the lowest risk right now: 1% for a closure and 3% for convoy driving in the next 6 hours\./);
    assert.match(r.rankingNote, /not by driving time/);
    assert.deepEqual(r.passes.map((p: any) => p.name).sort(), ["Filefjell", "Hardangervidda", "Haukelifjell", "Hemsedalsfjellet"]);
    assert.deepEqual(r.tunnels.map((t: any) => t.name), ["Lærdalstunnelen"]);
    // The closed off-ramp is listed, not counted; Haukelifjell's own status is the one closure.
    assert.match(r.verdict, /1 message on these roads could stop or delay the trip/);
    assert.match(r.verdict, /1 more notice is about ramps or animals: listed, not counted\./);
    assert.ok(r.messages.some((m: any) => m.place === "E16 (avkjøringsveg) Sønsterud"));
  }
});

test("a closed or unread Lærdalstunnelen takes both ways through it out of the running", async () => {
  const shut = await trip({ from: "Oslo", to: "Bergen" }, { tunnels: TUNNELS("Stengt") });
  assert.equal(shut.pick, "Rv7 Hardangervidda");
  assert.equal(shut.pickBasis, "only");
  assert.equal(shut.ways.find((w: any) => w.way === "Rv52 Hemsedalsfjellet").state, "closed");
  const unread = await trip({ from: "Oslo", to: "Bergen" }, { tunnels: null });
  assert.equal(unread.ways.find((w: any) => w.way === "E16 Filefjell").state, "unknown");
  assert.match(unread.verdict, /of the ways with a known status/);
  assert.deepEqual(unread.notChecked, ["tunnels on these roads"]);
  // A tunnel the list no longer names is unknown too, never left out.
  const gone = await trip({ from: "Bergen", to: "Sogndal" }, { tunnels: [tunnel("1", "Lærdalstunnelen")] });
  assert.equal(gone.ways.find((w: any) => w.road === "E16").state, "unknown");
  assert.deepEqual(gone.notChecked, ["Gudvangatunnelen (E16)", "Flenjatunnelen (E16)"]);
});

test("a departure after the risk's six hours gets the status now and no pick", async () => {
  const r = await trip({ from: "Oslo", to: "Bergen", departure: "2027-01-01T08:00:00+01:00" });
  assert.equal(r.pick, null);
  assert.equal(r.pickBasis, "later");
  assert.match(r.verdict, /^No pick: the departure is more than 6 hours away/);
  assert.ok(r.ways.every((w: any) => w.closureRiskPercent === undefined));
});

test("Trondheim to Oslo gives only Dovrefjell and Kvikne, and one notice for the works", async () => {
  const r = await trip({ from: "Trondheim", to: "Oslo", roads: ["E6", "Rv3"] });
  assert.deepEqual(r.passes.map((p: any) => p.name).sort(), ["Dovrefjell", "Kvikne"]);
  assert.equal(r.pick, "E6 Dovrefjell");
  assert.deepEqual(r.messages.map((m: any) => m.place), ["E6 Soknedal", "E6 Dovre"]);
  assert.equal(r.messages[0].effect, "closed");
  assert.match(r.verdict, /1 message on these roads could stop or delay the trip\. Check it before you leave\./);
});

test("other towns keep only what lies between them", async () => {
  const r = await trip({ from: "Trondheim", to: "Lillehammer" });
  assert.equal(r.ways, undefined);
  assert.ok(r.passes.some((p: any) => p.name === "Dovrefjell"));
  assert.ok(!r.passes.some((p: any) => p.name === "Saltfjellet"));
  assert.match(r.scopeNote, /between Trondheim and Lillehammer/);
  const roads = await trip({ from: "Trondheim", to: "Lillehammer", roads: ["E6"] });
  assert.deepEqual(roads.passes.map((p: any) => p.name), ["Dovrefjell"]);
});

test("roads only still covers all of Norway, and says so", async () => {
  const r = await trip({ roads: ["E6"] });
  assert.deepEqual(r.passes.map((p: any) => p.name).sort(), ["Dovrefjell", "Kvænangsfjellet", "Saltfjellet"]);
  assert.match(r.scopeNote, /all of Norway.*Give from and to/);
  const odd = await trip({ from: "Otta", to: "Oslo", roads: ["E6"] });
  assert.match(odd.scopeNote, /No coordinates for Otta/);
});

test("a question with nothing to go on is an input error", async () => {
  await assert.rejects(trip({}), /from and to.*or the roads/);
  await assert.rejects(trip({ from: "Oslo" }), /both from and to/);
  await assert.rejects(trip({ from: "Oslo", to: "Otta" }), /No coordinates for "Otta".*Bergen/);
  await assert.rejects(trip({ from: "Oslo", to: "oslo" }), /same place/);
});
