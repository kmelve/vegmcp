import { test, mock } from "node:test";
import assert from "node:assert/strict";
import type { WebTunnel } from "../agent/lib/web-source";
process.env.VEGMCP_DEMO = "1";

const datex = await import("../agent/lib/datex");
const s = await import("../agent/lib/situations");
const pm = await import("../agent/lib/pass-messages");
const q = await import("../agent/lib/queries");

// Lærdalstunnelen, December 2026: Statens vegvesen publishes the night closure as its own record
// beside the daytime one (one lane, manual direction), each with its own hours.
const record = (id: string, text: string, mgmt: string, from: string, to: string, days: string[]) => `
  <sit:situationRecord xsi:type="sit:MaintenanceWorks" id="${id}">
    <sit:validity><com:validityStatus>definedByValidityTimeSpec</com:validityStatus>
      <com:validityTimeSpecification>
        <com:overallStartTime>2026-11-16T06:00:00+01:00</com:overallStartTime>
        <com:overallEndTime>2029-01-01T23:59:00+01:00</com:overallEndTime>
        <com:validPeriod>
          <com:recurringTimePeriodOfDay xsi:type="com:TimePeriodByHour"><com:startTimeOfPeriod>${from}</com:startTimeOfPeriod><com:endTimeOfPeriod>${to}</com:endTimeOfPeriod></com:recurringTimePeriodOfDay>
          <com:recurringDayWeekMonthPeriod>${days.map((d) => `<com:applicableDay>${d}</com:applicableDay>`).join("")}</com:recurringDayWeekMonthPeriod>
        </com:validPeriod>
      </com:validityTimeSpecification></sit:validity>
    <sit:generalPublicComment><sit:comment><com:values><com:value lang="no">${text}</com:value></com:values></sit:comment></sit:generalPublicComment>
    <sit:roadOrCarriagewayOrLaneManagementType>${mgmt}</sit:roadOrCarriagewayOrLaneManagementType>
    <loc:roadNumber>E16</loc:roadNumber>
    <loc:locationDescription><com:values><com:value lang="no">E16 Lærdalstunnelen i Aurland/Lærdal, Vestland</com:value></com:values></loc:locationDescription>
  </sit:situationRecord>`;
const NIGHTS = ["monday", "tuesday", "wednesday", "thursday", "friday", "sunday"];
const EVERY_DAY = [...NIGHTS, "saturday"];
const NIGHT_TEXT = "Nattestengt tunnel 18:00 - 06:00. Manuell dirigering mellom 06:00 - 18:00.";
const xml = (records: string) => `<?xml version="1.0"?><d2:payload xmlns:d2="http://datex2.eu/schema/3/messageContainer" xmlns:sit="http://datex2.eu/schema/3/situation" xmlns:com="http://datex2.eu/schema/3/common" xmlns:loc="http://datex2.eu/schema/3/locationReferencing" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <sit:situation id="NPRA_HBT_LAERDAL">${records}</sit:situation></d2:payload>`;
const laerdal = () =>
  datex.parseSituationXml(
    xml(
      record("night", NIGHT_TEXT, "overnightClosures", "18:00:00", "06:00:00", NIGHTS) +
        record("day", "Vent på ledebil. Vegarbeid, ett stengt kjørefelt.", "singleAlternateLineTraffic", "06:00:00", "18:00:00", EVERY_DAY),
    ),
  );
const tunnel = (over: Partial<WebTunnel> = {}): WebTunnel => ({
  id: "78731474",
  name: "Lærdalstunnelen",
  road: "E16",
  status: "Åpen",
  notes: [],
  url: "https://www.vegvesen.no/trafikk/tunneler/78731474",
  roadId: "E16",
  effect: null,
  ...over,
});
// Wednesday Dec 16, 2026, Norwegian time (UTC+1).
const NIGHT = new Date("2026-12-16T23:00:00+01:00");
const AFTERNOON = new Date("2026-12-16T15:00:00+01:00");

test("a night closure with its own hours is a closure while it's in force, not 'closed at times'", async () => {
  const ms = await laerdal();
  const night = ms.find((m) => m.text === NIGHT_TEXT)!;
  assert.equal(night.effect, "closed");
  assert.equal(s.activeAt(night, NIGHT), true);
  assert.equal(s.activeAt(night, AFTERNOON), false);
  assert.equal(ms.find((m) => m.text !== NIGHT_TEXT)!.effect, "lane_restriction");
});

test("short closures inside a window, and a night closure with no hours of its own, stay intermittent", () => {
  const p = [{ times: [{ from: { minutes: 540, offsetMinutes: null }, to: { minutes: 900, offsetMinutes: null } }] }];
  assert.equal(s.closedInItsHours("intermittent_closures", {}, "Vegarbeid, periodevis stengt.", p), "intermittent_closures");
  assert.equal(s.closedInItsHours("intermittent_closures", {}, "Nattestengt tunnel 22:00 - 06:00.", []), "intermittent_closures");
  assert.equal(s.closedInItsHours("lane_restriction", {}, "Nattestengt.", p), "lane_restriction");
});

test("at night the tunnel list's 'Åpen' gives way to the DATEX closure, with its text and when it lifts", async () => {
  const { tunnels, closedByMessage } = datex.tunnelsWithMessages([tunnel()], await laerdal(), NIGHT);
  assert.equal(closedByMessage, 1);
  assert.equal(tunnels[0].effect, "closed");
  assert.equal(tunnels[0].datexClosure?.text, NIGHT_TEXT);
  assert.equal(tunnels[0].datexClosure?.reopens, new Date("2026-12-17T06:00:00+01:00").toISOString());
});

test("in the afternoon the tunnel is open, and the night closure is named as the next one", async () => {
  const ms = await laerdal();
  assert.equal(datex.tunnelsWithMessages([tunnel()], ms, AFTERNOON).closedByMessage, 0);
  const next = pm.tunnelNextClosure(tunnel(), ms, AFTERNOON);
  assert.equal(next?.message.text, NIGHT_TEXT);
  assert.equal(next?.from.toISOString(), new Date("2026-12-16T18:00:00+01:00").toISOString());
  // Saturday night has no closure in the record, and 12 hours ahead doesn't reach Sunday evening.
  assert.equal(pm.tunnelNextClosure(tunnel(), ms, new Date("2026-12-19T15:00:00+01:00")), undefined);
});

test("closure times come back on the minute they start or lift, whenever the question is asked", async () => {
  const ms = await laerdal();
  const odd = new Date("2026-12-16T12:34:13.742+01:00");
  assert.equal(pm.tunnelNextClosure(tunnel(), ms, odd)?.from.toISOString(), new Date("2026-12-16T18:00:00+01:00").toISOString());
  const night = new Date("2026-12-16T23:07:41.5+01:00");
  assert.equal(datex.tunnelsWithMessages([tunnel()], ms, night).tunnels[0].datexClosure?.reopens, new Date("2026-12-17T06:00:00+01:00").toISOString());
});

test("tunnel_status shows the DATEX closure at night and the next closure in the afternoon, with the source", async () => {
  const ms = await laerdal();
  for (const [when, check] of [
    [NIGHT, (t: any) => {
      assert.equal(t.state, "closed");
      assert.equal(t.closedBy, "datex");
      assert.equal(t.messages[0].text, NIGHT_TEXT);
      assert.match(t.messages[0].source, /DATEX/);
    }],
    [AFTERNOON, (t: any) => {
      assert.equal(t.state, "open");
      assert.equal(t.nextClosure.text, NIGHT_TEXT);
      assert.match(t.nextClosure.source, /DATEX/);
    }],
  ] as const) {
    mock.timers.enable({ apis: ["Date"], now: when });
    try {
      datex.setCacheForTests({ fetchedAt: when.getTime(), messages: ms, demo: false, web: { passes: [], tunnels: [tunnel()], tunnelsFetchedAt: when.getTime() } });
      const out = await q.tunnelStatus({ tunnel: "Lærdal" });
      check(out.tunnels[0]);
    } finally {
      mock.timers.reset();
    }
  }
});

test("a tunnel the list shows closed is left as the list has it", async () => {
  const closed = tunnel({ status: "Stengt", effect: "closed", notes: ["Stengt for vedlikehold."] });
  const { tunnels } = datex.tunnelsWithMessages([closed], await laerdal(), NIGHT);
  assert.deepEqual(tunnels[0], closed);
});

// Closure warnings across the tools: a planned closure is named before it starts.
test("the next closure gets one plain line in Norwegian time, and the summary says it", async () => {
  const ms = await laerdal();
  const next = pm.tunnelNextClosure(tunnel(), ms, AFTERNOON)!;
  assert.equal(next.until?.toISOString(), new Date("2026-12-17T06:00:00+01:00").toISOString());
  assert.match(q.plannedLine(next, AFTERNOON), /^Closes at 18:00 today, until 06:00 tomorrow \(Norwegian time\)/);
  mock.timers.enable({ apis: ["Date"], now: AFTERNOON });
  try {
    datex.setCacheForTests({ fetchedAt: AFTERNOON.getTime(), messages: ms, demo: false, web: { passes: [], tunnels: [tunnel()], tunnelsFetchedAt: AFTERNOON.getTime() } });
    const out: any = await q.tunnelStatus({ tunnel: "Lærdal" });
    assert.match(out.tunnels[0].summary, /Closes at 18:00 today/);
    assert.equal(out.tunnels[0].nextClosure.from, new Date("2026-12-16T18:00:00+01:00").toISOString());
    assert.match(out.plannedNote, /planned/);
  } finally {
    mock.timers.reset();
  }
});

test("a closing time on vegvesen.no's list that differs from DATEX is pointed out, and a matching one isn't", async () => {
  const next = pm.tunnelNextClosure(tunnel(), await laerdal(), AFTERNOON);
  assert.match(q.closingTimeMismatch("Åpen | Stenger i dag kl. 09:00", next) ?? "", /Stenger i dag kl\. 09:00.*18:00 Norwegian time/);
  assert.equal(q.closingTimeMismatch("Åpen | Stenger i dag kl. 18:00", next), null);
  assert.equal(q.closingTimeMismatch("Åpen", next), null);
});

test("road_messages lists tonight's closure under upcoming in the afternoon, apart from what holds now", async () => {
  const ms = await laerdal();
  datex.setCacheForTests({ fetchedAt: AFTERNOON.getTime(), messages: ms, demo: false });
  const out: any = await q.roadMessages({ roads: ["E16"], at: AFTERNOON.toISOString() });
  assert.ok(!out.messages.some((m: any) => m.text === NIGHT_TEXT));
  const up = out.upcoming.find((m: any) => m.text === NIGHT_TEXT);
  assert.equal(up.startsAt, new Date("2026-12-16T18:00:00+01:00").toISOString());
  assert.equal(up.endsAt, new Date("2026-12-17T06:00:00+01:00").toISOString());
});

test("trip_check names a tunnel closure that starts during the trip, and not one after it", async () => {
  const ms = await laerdal();
  datex.setCacheForTests({ fetchedAt: AFTERNOON.getTime(), messages: ms, demo: false, web: { passes: [], tunnels: [tunnel()], tunnelsFetchedAt: AFTERNOON.getTime() } });
  const during: any = await q.tripCheck({ roads: ["E16"], departure: AFTERNOON.toISOString(), arrival: "2026-12-16T21:00:00+01:00" });
  assert.match(during.tunnels[0].closesDuringTrip.line, /Closes at 18:00 today.*during this trip/);
  assert.match(during.verdict, /Planned closures start during the trip at: Lærdalstunnelen/);
  const before: any = await q.tripCheck({ roads: ["E16"], departure: AFTERNOON.toISOString(), arrival: "2026-12-16T17:00:00+01:00" });
  assert.equal(before.tunnels[0].closesDuringTrip, undefined);
});

test("a pass gets nextClosure for planned convoy hours on its road", () => {
  const convoy = {
    id: "convoy-1",
    recordType: "MaintenanceWorks",
    effect: "convoy" as const,
    roads: ["Rv7"],
    locationText: "Rv7 Hardangervidda",
    text: "Kolonnekjøring på grunn av vegarbeid.",
    start: "2026-12-16T19:00:00+01:00",
    end: "2026-12-17T07:00:00+01:00",
    points: [],
  };
  const row = { id: "1", name: "Hardangervidda", road: "Rv. 7", status: "Åpen", notes: [] };
  const next = pm.passNextClosure(row as any, [convoy], AFTERNOON);
  assert.equal(next?.from.toISOString(), new Date(convoy.start).toISOString());
  assert.match(q.plannedLine(next!, AFTERNOON), /^Convoy driving starts at 19:00 today, until 07:00 tomorrow/);
  assert.equal(pm.passNextClosure(row as any, [convoy], new Date("2026-12-16T05:00:00+01:00")), undefined);
});
