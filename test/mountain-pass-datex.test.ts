import { test } from "node:test";
import assert from "node:assert/strict";

const mp = await import("../agent/lib/mountain-pass-datex");
const datex = await import("../agent/lib/datex");
const q = await import("../agent/lib/queries");

// Small documents in the shape of Vegvesen's DATEX II 3.6 mountain pass samples (Nov 30, 2026):
// one value per status slot and two forecast values per hour, by location id.
const NS = `xmlns="http://datex2.eu/schema/3/common" xmlns:ns2="http://datex2.eu/schema/3/messageContainer" xmlns:ns6="http://datex2.eu/schema/3/roadTrafficData" xmlns:ns7="http://datex2.eu/schema/3/trafficStatusValueExtension" xmlns:ns8="http://datex2.eu/schema/3/locationReferencing" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"`;

function value(id: string, o: { forecast?: boolean; status: string; time: string; p?: number; heavy?: boolean; situations?: string[]; group?: boolean }) {
  const ref = o.group
    ? `<ns8:predefinedLocationGroupReference targetClass="loc:PredefinedLocationGroup" id="${id}" version="1"/>`
    : `<ns8:predefinedLocationReference targetClass="loc:PredefinedLocation" id="${id}" version="1"/>`;
  return `<ns6:physicalQuantity xsi:type="ns6:SinglePhysicalQuantity">
    <ns6:forecast>${o.forecast ? "true" : "false"}</ns6:forecast>
    <ns6:pertinentLocation xsi:type="ns8:LocationByReference">${ref}</ns6:pertinentLocation>
    <ns6:basicData xsi:type="ns6:TrafficStatus">
      <ns6:measurementOrCalculationTime><ns6:timeValue>${o.time}</ns6:timeValue></ns6:measurementOrCalculationTime>
      <ns6:trafficStatus><ns6:trafficStatusValue>_extended</ns6:trafficStatusValue><ns6:_trafficStatusValueExtension><ns6:trafficStatusValueExtended>
        <ns7:operationalStatus>${o.status}</ns7:operationalStatus>
        ${o.p != null ? `<ns7:forecastProbability>${o.p}</ns7:forecastProbability>` : ""}
        ${(o.situations ?? []).map((s) => `<ns7:situationReference targetClass="sit:Situation" id="${s}"/>`).join("")}
        ${o.heavy ? "<ns7:forVehiclesWithCharacteristicsOf><vehicleType>heavyGoodsVehicle</vehicleType></ns7:forVehiclesWithCharacteristicsOf>" : ""}
      </ns6:trafficStatusValueExtended></ns6:_trafficStatusValueExtension></ns6:trafficStatus>
    </ns6:basicData>
  </ns6:physicalQuantity>`;
}

const NOW = new Date("2026-12-11T07:20:00Z");
const T = "2026-12-11T07:15:00Z";
const hour = (h: number) => new Date(Date.UTC(2026, 11, 11, 7 + h)).toISOString();

const DATA = `<ns2:messageContainer ${NS}><ns2:payload xsi:type="ns6:ElaboratedDataPublication">
  ${value("81833493", { status: "open", time: T })}
  ${value("81833493", { status: "open", time: T, heavy: true })}
  ${[0, 1, 2].map((h) => value("81833493", { forecast: true, status: "closed", time: hour(h), p: [10, 62, 30][h] })).join("")}
  ${[0, 1, 2].map((h) => value("81833493", { forecast: true, status: "convoyService", time: hour(h), p: 20 })).join("")}
  ${value("81833493", { forecast: true, status: "closed", time: hour(8), p: 95 })}
  ${value("79210537", { status: "closed", time: T, situations: ["NPRA_HBT_01-11-2026.1"] })}
  ${value("79210537", { status: "closed", time: T, heavy: true, situations: ["NPRA_HBT_01-11-2026.1"] })}
  ${value("91192878", { status: "convoyService", time: T, situations: ["NPRA_HBT_11-12-2026.7"] })}
  ${value("91192878", { status: "closed", time: T, heavy: true })}
  ${value("91192878", { forecast: true, status: "closed", time: T })}
  ${value("1014458848", { status: "open", time: T, group: true })}
  ${value("1014458848", { status: "open", time: T, heavy: true, group: true })}
</ns2:payload></ns2:messageContainer>`;

function location(id: string, name: string, roadName: string, roadNumber: string, posList: string, group = false) {
  const linear = `<ns8:supplementaryPositionalDescription><ns8:locationDescription><values><value lang="no">${name}</value></values></ns8:locationDescription>
    <ns8:roadInformation><ns8:roadName>${roadName}</ns8:roadName><ns8:roadNumber>${roadNumber}</ns8:roadNumber></ns8:roadInformation></ns8:supplementaryPositionalDescription>
    <ns8:gmlLineString srsDimension="2" srsName="urn:ogc:def:crs:OGC::CRS84"><ns8:posList>${posList}</ns8:posList></ns8:gmlLineString>`;
  return group
    ? `<ns8:predefinedLocationReference xsi:type="ns8:PredefinedLocationGroup" id="${id}" version="1">
        <ns8:predefinedLocationGroupName><values><value lang="no">${name}</value></values></ns8:predefinedLocationGroupName>
        <ns8:locationGroup xsi:type="ns8:LocationGroupByList"><ns8:locationContainedInGroup xsi:type="ns8:LinearLocation">${linear}</ns8:locationContainedInGroup></ns8:locationGroup>
      </ns8:predefinedLocationReference>`
    : `<ns8:predefinedLocationReference xsi:type="ns8:PredefinedLocation" id="${id}" version="1">
        <ns8:predefinedLocationName><values><value lang="no">${name}</value></values></ns8:predefinedLocationName>
        <ns8:location xsi:type="ns8:LinearLocation">${linear}</ns8:location>
      </ns8:predefinedLocationReference>`;
}

const LOCATIONS = `<ns2:messageContainer ${NS}><ns2:payload xsi:type="ns8:PredefinedLocationsPublication">
  ${location("81833493", "Hardangervidda", "Rv", "7", "7.40 60.40 7.60 60.42 7.80 60.45")}
  ${location("79210537", "Sognefjellet", "Fv", "55", "7.90 61.50 8.00 61.56 8.10 61.60")}
  ${location("91192878", "Dovrefjell", "E", "6", "9.50 62.20 9.57 62.27 9.60 62.30")}
  ${location("1014458848", "Kvikne", "Rv", "3", "10.20 62.50 10.30 62.55", true)}
</ns2:payload></ns2:messageContainer>`;

// DATEX 3.1 traffic messages for the same situations.
const SITUATIONS = `<?xml version="1.0"?><d2:payload xmlns:d2="http://datex2.eu/schema/3/messageContainer" xmlns:sit="http://datex2.eu/schema/3/situation" xmlns:com="http://datex2.eu/schema/3/common" xmlns:loc="http://datex2.eu/schema/3/locationReferencing" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <sit:situation id="NPRA_HBT_01-11-2026.1"><sit:situationRecord xsi:type="sit:RoadOrCarriagewayOrLaneManagement" id="NPRA_HBT_01-11-2026.1_1">
    <sit:roadOrCarriagewayOrLaneManagementType>closedPermanentlyForTheWinter</sit:roadOrCarriagewayOrLaneManagementType>
    <sit:generalPublicComment><sit:comment><com:values><com:value lang="no">Vinterstengt.</com:value></com:values></sit:comment></sit:generalPublicComment>
    <loc:roadNumber>55</loc:roadNumber>
  </sit:situationRecord></sit:situation>
  <sit:situation id="NPRA_HBT_11-12-2026.7"><sit:situationRecord xsi:type="sit:NetworkManagement" id="NPRA_HBT_11-12-2026.7_1">
    <sit:generalNetworkManagementType>convoyService</sit:generalNetworkManagementType>
    <sit:generalPublicComment><sit:comment><com:values><com:value lang="no">Kolonnekjøring på grunn av snøfokk.</com:value></com:values></sit:comment></sit:generalPublicComment>
    <loc:roadNumber>6</loc:roadNumber>
  </sit:situationRecord></sit:situation>
</d2:payload>`;

async function parse(xml: string) {
  const { XMLParser } = await import("fast-xml-parser");
  return new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", removeNSPrefix: true, parseTagValue: false, trimValues: true }).parse(xml);
}

test("reads status slots, the 6-hour forecast and the operator's flag", async () => {
  const data = mp.parsePassData(await parse(DATA), NOW);
  assert.equal(data.size, 4);
  const vidda = data.get("81833493")!;
  assert.equal(vidda.status, "open");
  assert.equal(vidda.heavyVehicleStatus, "open");
  assert.equal(vidda.closureRisk, 62, "highest closure risk in the next 6 hours");
  assert.equal(vidda.convoyRisk, 20);
  const dovre = data.get("91192878")!;
  assert.equal(dovre.status, "convoyService");
  assert.equal(dovre.heavyVehicleStatus, "closed");
  assert.equal(dovre.possibly, "closed", "a forecast value without a probability is the operator's warning");
  assert.deepEqual(dovre.situationIds, ["NPRA_HBT_11-12-2026.7"]);
  assert.equal(data.get("1014458848")!.status, "open", "location groups are read too");
});

test("reads names, roads and a centre point from the location feed", async () => {
  const locs = mp.parsePassLocations(await parse(LOCATIONS));
  assert.equal(locs.size, 4);
  const vidda = locs.get("81833493")!;
  assert.equal(vidda.name, "Hardangervidda");
  assert.equal(vidda.road, "Rv 7");
  assert.deepEqual([vidda.lat, vidda.lon], [60.42, 7.6], "GML posList is lon lat; the middle point is the centre");
  assert.equal(locs.get("1014458848")!.name, "Kvikne");
});

test("joins status with traffic messages: winter closures and Norwegian text", async () => {
  const data = mp.parsePassData(await parse(DATA), NOW);
  const locs = mp.parsePassLocations(await parse(LOCATIONS));
  const messages = await datex.parseSituationXml(SITUATIONS);
  const rows = mp.toDatexPassRows(data, locs, messages);
  const by = Object.fromEntries(rows.map((r) => [r.name, r]));
  assert.equal(by.Sognefjellet.status, "Vinterstengt");
  assert.deepEqual(by.Sognefjellet.notes, ["Vinterstengt."]);
  assert.equal(by.Dovrefjell.status, "Kolonnekjøring");
  assert.deepEqual(by.Dovrefjell.notes, ["Kolonnekjøring på grunn av snøfokk."]);
  assert.equal(by.Dovrefjell.heavyVehicles, "Stengt");
  assert.equal(by.Hardangervidda.status, "Åpen");
  assert.deepEqual(by.Hardangervidda.forecast, { hours: 6, closureRiskPercent: 62, convoyRiskPercent: 20 });
  assert.ok(rows.every((r) => r.source === "datex"));
});

test("serves passes from the DATEX feed, and says so", async (t) => {
  const env = { ...process.env };
  t.after(() => {
    process.env = env;
    datex.resetCache();
  });
  process.env.DATEX_USERNAME = "test-user";
  process.env.DATEX_PASSWORD = "test-password";
  process.env.VEGMCP_PASS_SOURCE = "datex";
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VEGMCP_SOURCE;
  delete process.env.VEGMCP_DEMO;
  datex.resetCache();
  // The fixture's forecast is for Dec 11 from 07:00 UTC, so read it as if it were that morning.
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const asked: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    asked.push(String(url));
    const body = /GetMountainPassData/.test(url) ? DATA : /GetMountainPassLocations/.test(url) ? LOCATIONS : SITUATIONS;
    return new Response(body, { status: 200, headers: { "content-type": "application/xml" } });
  });
  const r = await q.passStatus({});
  const by: Record<string, any> = Object.fromEntries(r.passes.map((p: any) => [p.id, p]));
  assert.equal(by.sognefjellet.state, "winter_closed");
  assert.equal(by.dovrefjell.state, "convoy");
  assert.equal(by.dovrefjell.heavyVehicles, "Stengt");
  assert.equal(by.hardangervidda.forecast.closureRiskPercent, 62);
  assert.ok(asked.some((u) => u.includes("datex-server-get-v3-6") && u.includes("GetMountainPassData")));
  assert.ok(asked.some((u) => u.includes("datex-server-get-v3-1") && u.includes("GetSituation")));
  assert.match(String(r.pilot), /DATEX mountain pass feed/);
  assert.ok(r.passesFetchedAt);
  await assert.rejects(q.tunnelStatus({}), /Tunnel status isn't available/, "tunnels still need the pilot");
});

test("stays off in production unless turned on", async (t) => {
  const env = { ...process.env };
  t.after(() => {
    process.env = env;
    datex.resetCache();
  });
  process.env.DATEX_USERNAME = "test-user";
  process.env.DATEX_PASSWORD = "test-password";
  process.env.VERCEL_ENV = "production";
  delete process.env.VEGMCP_PASS_SOURCE;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VEGMCP_SOURCE;
  delete process.env.VEGMCP_DEMO;
  datex.resetCache();
  const asked: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    asked.push(String(url));
    return new Response(SITUATIONS, { status: 200 });
  });
  await q.passStatus({});
  assert.ok(!asked.some((u) => u.includes("v3-6")), "no 3.6 request in production by default");
});

test("answers from the last read while a new read of the feed runs", async (t) => {
  const env = { ...process.env };
  t.after(() => {
    process.env = env;
    datex.resetCache();
  });
  process.env.DATEX_USERNAME = "test-user";
  process.env.DATEX_PASSWORD = "test-password";
  process.env.VEGMCP_PASS_SOURCE = "datex";
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VEGMCP_SOURCE;
  delete process.env.VEGMCP_DEMO;
  datex.resetCache();
  let hold: Promise<void> | undefined;
  let release = () => {};
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls++;
    if (hold) await hold;
    const body = /GetMountainPassData/.test(url) ? DATA : /GetMountainPassLocations/.test(url) ? LOCATIONS : SITUATIONS;
    return new Response(body, { status: 200, headers: { "content-type": "application/xml" } });
  });
  const first = await datex.getMessages();
  const before = calls;
  // Two minutes later Vegvesen is slow: the answer still comes at once, from the last read.
  datex.ageCacheForTests(120_000);
  hold = new Promise((r) => (release = () => r()));
  const second = await datex.getMessages();
  assert.equal(second, first);
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(calls > before, "a new read started");
  release();
  hold = undefined;
  // Once the new read is in, the next answer uses it.
  await new Promise((r) => setTimeout(r, 20));
  const third = await datex.getMessages();
  assert.notEqual(third, first);
});

test("answers from the last good DATEX copy when the message feed fails, and says how old it is", async (t) => {
  const env = { ...process.env };
  t.after(() => {
    process.env = env;
    datex.resetCache();
  });
  process.env.DATEX_USERNAME = "test-user";
  process.env.DATEX_PASSWORD = "test-password";
  process.env.VEGMCP_PASS_SOURCE = "datex";
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VEGMCP_SOURCE;
  delete process.env.VEGMCP_DEMO;
  datex.resetCache();
  let down = false;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (down && /GetSituation/.test(url)) return new Response("busy", { status: 503 });
    const body = /GetMountainPassData/.test(url) ? DATA : /GetMountainPassLocations/.test(url) ? LOCATIONS : SITUATIONS;
    return new Response(body, { status: 200, headers: { "content-type": "application/xml" } });
  });
  const good = await datex.getMessages();
  assert.ok(good.messages.length > 0);
  // 20 minutes later DATEX's message feed answers 503; the pass feed still works.
  datex.ageCacheForTests(20 * 60_000);
  down = true;
  const snap = await datex.getMessages();
  assert.deepEqual(snap.messages, good.messages, "the last good messages, not the pass list's");
  assert.ok(snap.datex && "error" in snap.datex && snap.datex.lastGoodAt, "error kept, with the copy's time");
  const r: any = await q.passStatus({});
  assert.equal(r.messagesFromLastGoodCopy, true);
  assert.match(r.datexUnavailable, /answered with an error \(HTTP 503\)/);
  assert.match(r.datexUnavailable, /last copy we read from it, at .+ Norwegian time \(20 minutes old\)/);
  assert.match(r.datexUnavailable, /vehicle recovery/);
  assert.match(r.datexUnavailable, /https:\/\/www\.vegvesen\.no\/trafikk\//);
  assert.match(r.source, /DATEX/);
  // Seven hours on, the copy is too old to answer from: say only the pass list was read.
  datex.ageCacheForTests(7 * 3_600_000);
  const old: any = await q.passStatus({});
  assert.equal(old.messagesFromLastGoodCopy, undefined);
  assert.match(old.datexUnavailable, /no copy from the last 6 hours, so only the mountain pass list was read/);
  assert.match(old.datexUnavailable, /An empty answer here does not mean there are none/);
});

test("names DATEX failures in plain words", () => {
  assert.equal(q.datexFailure("TimeoutError: The operation was aborted due to timeout"), "didn't answer in time");
  assert.equal(q.datexFailure("Error: DATEX refused the credentials (HTTP 401)."), "refused our login");
  assert.equal(q.datexFailure("Error: DATEX request failed: HTTP 502 (text/html)"), "answered with an error (HTTP 502)");
  assert.equal(q.datexFailure("TypeError: fetch failed (ECONNRESET)"), "couldn't be read");
  const at = Date.parse("2026-12-13T11:00:00Z");
  assert.match(q.datexUnavailableNote("TimeoutError: x", at, at + 150 * 60_000), /about 3 hours old/);
});

test("keeps no last good copy without Blob, or when DATEX failed", async () => {
  const env = { ...process.env };
  delete process.env.BLOB_READ_WRITE_TOKEN;
  try {
    assert.equal(await datex.saveLastGoodMessages({ fetchedAt: 1, messages: [], demo: false, datex: { fetchedAt: 1 } }), false);
    process.env.BLOB_READ_WRITE_TOKEN = "test";
    assert.equal(await datex.saveLastGoodMessages({ fetchedAt: 1, messages: [], demo: false, datex: { error: "x" } }), false);
    assert.equal(await datex.saveLastGoodMessages({ fetchedAt: 1, messages: [], demo: true, datex: { fetchedAt: 1 } }), false);
  } finally {
    process.env = env;
  }
});

const wp = (id: string, status: string, extra: Record<string, unknown> = {}) =>
  ({ id, name: id, road: "Rv77", roadId: "Rv77", status, notes: [], effect: null, url: "", ...extra }) as any;
const effectOf = (p: any) => (p.status.startsWith("Stengt") ? "closed" : null);
const withEffect = (p: any) => ({ ...p, effect: effectOf(p) });

test("when the pass feed fails, closed wins between the older reads", () => {
  const at = new Date("2026-12-14T21:05:00Z"); // 22:05 Oslo
  const copy = [withEffect(wp("a", "Åpen", { source: "datex" })), withEffect(wp("b", "Stengt", { source: "datex" })), withEffect(wp("c", "Åpen", { source: "datex" }))];
  const pilot = [withEffect(wp("a", "Stengt")), withEffect(wp("b", "Åpen")), withEffect(wp("c", "Åpen")), withEffect(wp("d", "Åpen"))];
  const by = Object.fromEntries(datex.mergeFallbackPasses(copy, pilot, [], at).map((p) => [p.id, p]));
  assert.equal(by.a.status, "Stengt", "the site says closed: closed wins");
  assert.equal(by.a.closedBy, "other_read");
  assert.equal(by.b.status, "Stengt", "the feed copy says closed: it stays closed");
  assert.equal(by.c.status, "Åpen");
  assert.equal(by.d.status, "Åpen", "a pass only the pilot lists is kept");
});

test("when the pass feed fails, a DATEX closure message in force now closes a pass an older read shows open", () => {
  const msg = {
    id: "u1",
    recordType: "MaintenanceWorks",
    effect: "closed",
    roads: ["Rv77"],
    locationText: "Umbukta",
    text: "Vegarbeid, vegen er stengt, gyldig mellom 22:00 og 06:00 hver dag.",
    periods: [{ times: [{ from: { minutes: 1320, offsetMinutes: null }, to: { minutes: 360, offsetMinutes: null } }] }],
    points: [],
  } as any;
  const umbukta = withEffect(wp("umbukta", "Åpen", { name: "Umbukta" }));
  const [late] = datex.mergeFallbackPasses([], [umbukta], [msg], new Date("2026-12-14T21:05:00Z"));
  assert.equal(late.status, "Stengt");
  assert.equal(late.effect, "closed");
  assert.equal(late.closedBy, "message");
  assert.equal(late.notes[0], msg.text, "Vegvesen's text, as written");
  const [noon] = datex.mergeFallbackPasses([], [umbukta], [msg], new Date("2026-12-15T11:00:00Z"));
  assert.equal(noon.status, "Åpen", "outside the hours the message doesn't close it");
  // A closure elsewhere on the same road, far from the pass, doesn't close it.
  const far = { ...msg, locationText: "Mo i Rana", text: "Stengt.", points: [{ lat: 66.3, lon: 14.1 }] };
  const [kept] = datex.mergeFallbackPasses([], [{ ...umbukta, lat: 66.1, lon: 15.7 }], [far], new Date("2026-12-14T21:05:00Z"));
  assert.equal(kept.status, "Åpen");
});

test("when the pass feed times out, answers from its last good read and says how old it is", async (t) => {
  const env = { ...process.env };
  t.after(() => {
    process.env = env;
    datex.resetCache();
  });
  process.env.DATEX_USERNAME = "test-user";
  process.env.DATEX_PASSWORD = "test-password";
  process.env.VEGMCP_PASS_SOURCE = "datex";
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VEGMCP_SOURCE;
  delete process.env.VEGMCP_DEMO;
  datex.resetCache();
  let down = false;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (down && /GetMountainPassData/.test(url)) throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    const body = /GetMountainPassData/.test(url) ? DATA : /GetMountainPassLocations/.test(url) ? LOCATIONS : SITUATIONS;
    return new Response(body, { status: 200, headers: { "content-type": "application/xml" } });
  });
  const good = await datex.getMessages();
  const goodAt = good.fetchedAt;
  datex.ageCacheForTests(12 * 60_000);
  down = true;
  const snap = await datex.getMessages();
  assert.ok(snap.passFeed && "error" in snap.passFeed);
  assert.equal((snap.passFeed as any).lastGoodAt, goodAt - 12 * 60_000);
  assert.ok(snap.web!.passes.some((p) => p.source === "datex"), "passes from the last good feed read, not none");
  const r: any = await q.passStatus({});
  assert.equal(r.passesFromLastGoodCopy, true);
  assert.match(r.passFeedUnavailable, /didn't answer in time/);
  assert.match(r.passFeedUnavailable, /last feed read, at .+ Norwegian time \(12 minutes old\)/);
  assert.match(r.passFeedUnavailable, /we show the pass as closed/);
  // Past half an hour the copy is too old, and with no pilot there is nothing to answer from.
  datex.ageCacheForTests(40 * 60_000);
  await assert.rejects(datex.getMessages());
});

test("a read the server paused in the middle of is left behind, so the next request reads afresh", async (t) => {
  const env = { ...process.env };
  t.after(() => {
    process.env = env;
    datex.resetCache();
  });
  process.env.DATEX_USERNAME = "test-user";
  process.env.DATEX_PASSWORD = "test-password";
  process.env.VEGMCP_PASS_SOURCE = "datex";
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VEGMCP_SOURCE;
  delete process.env.VEGMCP_DEMO;
  datex.resetCache();
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  let hang = true;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (hang) return new Promise<Response>(() => {});
    const body = /GetMountainPassData/.test(url) ? DATA : /GetMountainPassLocations/.test(url) ? LOCATIONS : SITUATIONS;
    return new Response(body, { status: 200, headers: { "content-type": "application/xml" } });
  });
  void datex.getMessages();
  await new Promise((r) => setImmediate(r));
  // The instance sleeps for a minute with that read hanging; then a request wakes it.
  t.mock.timers.tick(60_000);
  hang = false;
  const snap = await datex.getMessages();
  assert.ok(snap.passFeed && "fetchedAt" in snap.passFeed, "a fresh read, not the hung one");
});

test("the pass feed note names each read and its age", () => {
  const now = Date.parse("2026-12-15T07:20:00Z");
  const n = q.passFeedUnavailableNote({ error: "TimeoutError: x", lastGoodAt: now - 9 * 60_000, pilotAt: now - 27 * 60_000 }, now);
  assert.match(n, /last feed read, at .*08:11 Norwegian time \(9 minutes old\), and vegvesen\.no.s pass list, read at .*07:53 Norwegian time \(27 minutes old\)/);
  assert.match(q.passFeedUnavailableNote({ error: "HTTP 503", pilotAt: now - 60_000 }, now), /\(1 minute old\)/);
});
