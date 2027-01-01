import { test } from "node:test";
import assert from "node:assert/strict";

const w = await import("../agent/lib/web-source");
const datex = await import("../agent/lib/datex");
const q = await import("../agent/lib/queries");

// Rows as vegvesen.no/trafikk's pass list showed them on Dec 9, 2026, around 19:10 UTC.
const ROWS = [
  { id: "81833493", name: "Hardangervidda", road: "Rv. 7", status: "Åpen", notes: ["Neste 6t: Høy risiko"] },
  { id: "915906244", name: "Haukelifjell", road: "E134", status: "Åpen", notes: [] },
  { id: "79213072", name: "Hemsedalsfjellet", road: "Rv. 52", status: "Stengt", notes: [] },
  { id: "91146625", name: "Valdresflye", road: "Fv. 51", status: "Stengt", notes: [] },
  { id: "79089974", name: "Aurlandsfjellet", road: "Fv. 5627", status: "Vinterstengt", notes: [] },
  { id: "761980521", name: "Hol - Aurland", road: "Fv. 50", status: "Stengt i perioder", notes: ["Neste 6t: Lav risiko"] },
  { id: "737621248", name: "Umbukta", road: "E12", status: "Åpen", notes: ["Stenger i dag kl. 21:00"] },
  { id: "91162008", name: "Hjerkinn", road: "Fv. 29", status: "Åpen", notes: [] },
  { id: "1017193000", name: "Gardli - Bygdin", road: "Fv. 51", status: "Stengt", notes: [] },
  { id: "79213072", name: "Hemsedalsfjellet", road: "Rv. 52", status: "Stengt", notes: [] }, // duplicate
];

test("maps page statuses to effects", () => {
  assert.equal(w.statusEffect("Stengt", []), "closed");
  assert.equal(w.statusEffect("Vinterstengt", []), "winter_closed");
  assert.equal(w.statusEffect("Stengt i perioder", []), "intermittent_closures");
  assert.equal(w.statusEffect("Kolonnekjøring", []), "convoy");
  assert.equal(w.statusEffect("Åpen", []), null);
  assert.equal(w.statusEffect("Åpen", ["Neste 6t: Lav risiko"]), null);
  assert.equal(w.statusEffect("Åpen", ["Neste 6t: Høy risiko"]), "weather");
  assert.equal(w.statusEffect("Åpen", ["Stenger i dag kl. 21:00"]), "other");
});

test("dedupes rows and keeps Norwegian text as shown", () => {
  const passes = w.toWebPasses(ROWS);
  assert.equal(passes.length, 9);
  const msgs = w.webPassesToMessages(passes);
  const umbukta = msgs.find((m) => m.locationText === "Umbukta")!;
  assert.equal(umbukta.text, "Åpen. Stenger i dag kl. 21:00");
  assert.deepEqual(umbukta.roads, ["E12"]);
  assert.ok(!msgs.some((m) => m.locationText === "Haukelifjell"), "open with nothing to report gives no message");
});

test("pass status works on the pilot source and says so", async () => {
  const passes = w.toWebPasses(ROWS);
  datex.setCacheForTests({ fetchedAt: Date.now(), messages: w.webPassesToMessages(passes), demo: false, web: { passes } });
  const r = await q.passStatus({});
  const by = Object.fromEntries(r.passes.map((p) => [p.id, p.state]));
  assert.equal(by.hemsedalsfjellet, "closed");
  assert.equal(by.valdresflya, "closed");
  assert.equal(by.aurlandsfjellet, "winter_closed");
  assert.equal(by.hardangervidda, "caution");
  assert.equal(by.haukelifjell, "open");
  assert.equal(by["vegvesen-91162008"], "open", "Hjerkinn on Fv29 keeps its own id, not Dovrefjell's");
  assert.equal(by["vegvesen-1017193000"], "closed", "Gardli - Bygdin on Fv51 keeps its own id, not Valdresflye's");
  assert.equal(new Set(r.passes.map((p: { id: string }) => p.id)).size, r.passes.length, "every pass has a unique id");
  assert.equal(r.passes.length, 9, "lists every pass the page shows, not only the curated ones");
  assert.equal(r.passes[0].state, "closed", "problems first");
  assert.ok(r.passes.some((p) => p.name === "Umbukta"));
  assert.match(String(r.pilot), /Pilot: mountain pass and tunnel status read every 15 minutes/);
  assert.match(r.source, /vegvesen\.no\/trafikk/);
  assert.equal(r.messageLanguage, "nb");
});

test("pilot source: list and trip check cover every pass", async () => {
  const l = await q.listPasses();
  assert.equal(l.passes.length, 9);
  assert.ok(l.passes.some((p) => p.id === "hardangervidda"), "curated ids are kept");
  const t = await q.tripCheck({ roads: ["E12"] });
  assert.equal(t.passes.length, 1);
  assert.equal(t.passes[0].name, "Umbukta");
});

test("pilot source finds passes outside the curated list", async () => {
  const r = await q.passStatus({ pass: "Umbukta" });
  assert.equal(r.passes[0].name, "Umbukta");
  assert.equal(r.passes[0].state, "caution");
  assert.equal(r.passes[0].messages[0].text, "Åpen. Stenger i dag kl. 21:00");
  datex.resetCache();
});

test("pilot source refuses to run on Vercel", async () => {
  process.env.VERCEL = "1";
  try {
    await assert.rejects(w.loadWebPassRows(), /never on Vercel/);
  } finally {
    delete process.env.VERCEL;
  }
});

test("settleList scrolls until the row count stops growing", async () => {
  const counts = [40, 70, 95, 107, 107, 107, 107, 107];
  let i = 0, waits = 0;
  const page = {
    evaluate: async () => counts[Math.min(i++, counts.length - 1)],
    waitForTimeout: async () => { waits++; },
  };
  assert.equal(await w.settleList(page, { waitMs: 0 }), 107);
  assert.equal(i, 7); // 4 growing reads, then 3 unchanged
  const stuck = { evaluate: async () => waits++, waitForTimeout: async () => {} };
  waits = 0;
  await w.settleList(stuck, { maxRounds: 5, waitMs: 0 });
  assert.equal(waits, 5); // capped
});

test("passCentres reads lon/lat centre points and addCentres attaches them by id", async () => {
  const { passCentres, addCentres } = await import("../agent/lib/web-source");
  const geo = { type: "FeatureCollection", features: [
    { id: 81833493, properties: { senter: { type: "Point", coordinates: [7.65247798, 60.41384285] } } },
    { id: 1, properties: { senter: { type: "Point", coordinates: [0, 0] } } },
    { id: 2, properties: {} },
  ] };
  const c = passCentres(geo);
  assert.deepEqual(c.get("81833493"), [60.41384285, 7.65247798]);
  assert.equal(c.has("1"), false);
  const rows = addCentres([
    { id: "81833493", name: "Hardangervidda", road: "Rv. 7", status: "Åpen", notes: [] },
    { id: "9", name: "X", road: "Fv. 1", status: "Åpen", notes: [] },
  ], c);
  assert.equal(rows[0].lat, 60.41384285);
  assert.equal(rows[0].lon, 7.65247798);
  assert.equal("lat" in rows[1], false);
  assert.equal(passCentres(null).size, 0);
});

test("the tunnel extractor reads tunnel cards the same way as pass cards", async () => {
  const { EXTRACT_TUNNELS, WEB_TUNNEL_URL } = await import("../agent/lib/web-source");
  assert.match(EXTRACT_TUNNELS, /\/trafikk\/tunneler\//);
  assert.match(WEB_TUNNEL_URL, /layers=tun$/);
});

test("tunnel status, trip check tunnels and pass positions on the pilot source", async () => {
  // Made-up rows in the shape of the pilot snapshot; names and roads as vegvesen.no shows them.
  const passes = w.toWebPasses([{ id: "81833493", name: "Hardangervidda", road: "Rv. 7", status: "Åpen", notes: [], lat: 60.41, lon: 7.65 }]);
  const tunnels = w.toWebTunnels([
    { id: "1", name: "Oslofjordtunnelen", road: "E134", status: "Stengt", notes: ["Stengt for vedlikehold"], url: "", lat: 59.67, lon: 10.6 },
    { id: "2", name: "Lærdalstunnelen", road: "E16", status: "Åpen", notes: [], url: "https://www.vegvesen.no/trafikk/tunneler/2" },
    { id: "2", name: "Lærdalstunnelen", road: "E16", status: "Åpen", notes: [], url: "" }, // duplicate
  ]);
  assert.equal(tunnels.length, 2);
  datex.setCacheForTests({ fetchedAt: Date.now(), messages: w.webPassesToMessages(passes), demo: false, web: { passes, tunnels, tunnelsFetchedAt: Date.now() } });

  const all = await q.tunnelStatus({});
  assert.equal(all.tunnels[0].name, "Oslofjordtunnelen", "closures first");
  assert.equal(all.tunnels[0].state, "closed");
  assert.equal(all.tunnels[0].messages[0].text, "Stengt. Stengt for vedlikehold", "Norwegian text as shown");
  assert.equal(all.tunnels[0].page, "https://www.vegvesen.no/trafikk/tunneler/1");
  assert.equal(all.tunnels[0].lat, 59.67);
  assert.equal((await q.tunnelStatus({ tunnel: "lærdal" })).tunnels[0].road, "E16");
  assert.equal((await q.tunnelStatus({ roads: ["E 134"] })).tunnels.length, 1);
  await assert.rejects(q.tunnelStatus({ tunnel: "nowhere" }), /No tunnel called/);

  const trip = await q.tripCheck({ roads: ["E134", "Rv7"] });
  assert.deepEqual(trip.tunnels?.map((t) => t.name), ["Oslofjordtunnelen"]);
  const hv = (await q.passStatus({})).passes.find((p: { name: string }) => p.name === "Hardangervidda") as { lat?: number };
  assert.equal(hv.lat, 60.41, "pass positions from the snapshot come through");
});

test("open passes with notes other than a forecast read as caution, not 'no messages'", () => {
  assert.equal(w.statusEffect("Åpen", ["Glatt veg - værrelatert."]), "other");
  assert.equal(w.statusEffect("Åpen", ["Vegarbeid.|Manuell dirigering."]), "other");
  assert.equal(w.statusEffect("Åpen", ["Neste 6t: Lav risiko"]), null);
  assert.equal(w.statusEffect("Åpen", []), null);
  assert.equal(w.statusEffect("Åpen", ["  "]), null);
  const [p] = w.toWebPasses([{ id: "81833493", name: "Hardangervidda", road: "Rv. 7", status: "Åpen", notes: ["Glatt veg - værrelatert."] }]);
  assert.equal(p.effect, "other");
});

test("status and notes join without a doubled full stop and keep Vegvesen's text", () => {
  assert.equal(
    w.joinNotes("Stengt", ["Ny vurdering 11.12.2026 10:00 Uvær, vegen er stengt.", "Nattestengt."]),
    "Stengt. Ny vurdering 11.12.2026 10:00 Uvær, vegen er stengt. Nattestengt.",
  );
  assert.equal(w.joinNotes("Åpen", []), "Åpen");
  assert.equal(w.joinNotes("Åpen", ["Fartsgrense 50 km/t"]), "Åpen. Fartsgrense 50 km/t");
});

test("passLines takes the ends and three points of each pass's stretch from the map data's lines", async () => {
  const { passLines, addCentres } = await import("../agent/lib/web-source");
  // Made-up lines in lon/lat. Pass 1 runs east to west as a LineString; pass 2 is two parts given
  // out of order in a MultiLineString kept in a property; pass 3 has only a centre point.
  const geo = { type: "FeatureCollection", features: [
    { id: 1, geometry: { type: "LineString", coordinates: [[8.0, 61.0], [7.75, 61.01], [7.5, 61.02], [7.25, 61.01], [7.0, 61.0]] }, properties: {} },
    { id: 2, geometry: null, properties: { strekning: { type: "MultiLineString", coordinates: [
      [[10.5, 62.0], [10.6, 62.05], [10.7, 62.1]],
      [[10.2, 61.9], [10.3, 61.93], [10.4, 61.96], [10.5, 62.0]],
    ] } } },
    { id: 3, properties: { senter: { type: "Point", coordinates: [9, 60] } } },
    { id: 4, geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] } },
  ] };
  const lines = passLines(geo);
  const one = lines.get("1")!;
  assert.equal(one.length, 5);
  assert.deepEqual(one[0], { lat: 61, lon: 7 }, "starts in the west");
  assert.deepEqual(one[4], { lat: 61, lon: 8 });
  const two = lines.get("2")!;
  assert.deepEqual(two[0], { lat: 61.9, lon: 10.2 });
  assert.deepEqual(two[two.length - 1], { lat: 62.1, lon: 10.7 });
  assert.ok(two.every((p, i) => i === 0 || p.lon >= two[i - 1].lon), "points run from one end to the other");
  assert.equal(lines.has("3"), false);
  assert.equal(lines.has("4"), false, "outside Norway");
  assert.equal(passLines(null).size, 0);

  const rows = addCentres([{ id: "1", name: "A", road: "Fv. 1", status: "Åpen", notes: [] }, { id: "3", name: "B", road: "Fv. 2", status: "Åpen", notes: [] }], new Map(), lines);
  assert.equal(rows[0].points?.length, 5);
  assert.equal("points" in rows[1], false);
});

test("a pass asked for by its exact name is that pass, not one that shares a nickname", async () => {
  const at = { lat: 62.22, lon: 9.55 };
  const passes = w.toWebPasses([...ROWS, { id: "91192878", name: "Dovrefjell", road: "E6", status: "Åpen", notes: [] }]).map((p) => ({ ...p, ...at }));
  datex.setCacheForTests({ fetchedAt: Date.now(), messages: w.webPassesToMessages(passes), demo: false, web: { passes } });
  const status = async (pass: string) => (await q.passStatus({ pass })).passes.map((p) => [p.name, p.road, p.state]);
  assert.deepEqual(await status("Hjerkinn"), [["Hjerkinn", "Fv29", "open"]]);
  assert.deepEqual(await status("Gardli - Bygdin"), [["Gardli - Bygdin", "Fv51", "closed"]]);
  assert.equal((await status("Kongsvoll"))[0][0], "Dovrefjell", "a nickname no pass is listed under still works");
  const noWeather = (async () => new Response("", { status: 503 })) as typeof fetch;
  assert.equal((await q.crossingWindow({ pass: "Hjerkinn" }, undefined, noWeather)).pass.name, "Hjerkinn");
  assert.equal(((await q.heavyVehicles({ pass: "Hjerkinn" }, undefined, noWeather)) as { pass: { name: string } }).pass.name, "Hjerkinn");
});
