import { test } from "node:test";
import assert from "node:assert/strict";

const datex = await import("../agent/lib/datex");
const s = await import("../agent/lib/situations");
const w = await import("../agent/lib/web-source");
const q = await import("../agent/lib/queries");

// A road works closure on Rv52 Hemsedalsfjellet in the shape of a DATEX II 3.1 situation record:
// closed 09:00 to 11:00 Monday to Saturday and 20:00 to 06:00 Monday to Friday, Nov 30 to Dec 16, 2026.
function situation(periods: string, id = "NPRA_HBT_30-11-2026.1") {
  return `<?xml version="1.0"?><d2:payload xmlns:d2="http://datex2.eu/schema/3/messageContainer" xmlns:sit="http://datex2.eu/schema/3/situation" xmlns:com="http://datex2.eu/schema/3/common" xmlns:loc="http://datex2.eu/schema/3/locationReferencing" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <sit:situation id="${id}"><sit:situationRecord xsi:type="sit:MaintenanceWorks" id="${id}_1">
    <sit:validity><com:validityStatus>definedByValidityTimeSpec</com:validityStatus>
      <com:validityTimeSpecification>
        <com:overallStartTime>2026-11-30T00:00:00+01:00</com:overallStartTime>
        <com:overallEndTime>2026-12-16T23:59:00+01:00</com:overallEndTime>
        ${periods}
      </com:validityTimeSpecification></sit:validity>
    <sit:generalPublicComment><sit:comment><com:values><com:value lang="no">Vegarbeid, vegen er stengt.</com:value></com:values></sit:comment></sit:generalPublicComment>
    <sit:roadOrCarriagewayOrLaneManagementType>roadClosed</sit:roadOrCarriagewayOrLaneManagementType>
    <loc:roadName>Rv52</loc:roadName>
    <loc:locationDescription><com:values><com:value lang="no">Hemsedalsfjellet</com:value></com:values></loc:locationDescription>
  </sit:situationRecord></sit:situation></d2:payload>`;
}

const day = (from: string, to: string, days: string[]) => `<com:validPeriod>
  <com:recurringTimePeriodOfDay xsi:type="com:TimePeriodByHour"><com:startTimeOfPeriod>${from}</com:startTimeOfPeriod><com:endTimeOfPeriod>${to}</com:endTimeOfPeriod></com:recurringTimePeriodOfDay>
  <com:recurringDayWeekMonthPeriod>${days.map((d) => `<com:applicableDay>${d}</com:applicableDay>`).join("")}</com:recurringDayWeekMonthPeriod>
</com:validPeriod>`;
const MON_SAT = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MON_FRI = MON_SAT.slice(0, 5);
const at = (iso: string) => new Date(iso);

test("reads recurring hours and days from a DATEX validity", async () => {
  const [m] = await datex.parseSituationXml(situation(day("09:00:00", "11:00:00", MON_SAT)));
  assert.equal(m.effect, "closed");
  assert.deepEqual(m.periods, [{ times: [{ from: { minutes: 540, offsetMinutes: null }, to: { minutes: 660, offsetMinutes: null } }], days: [1, 2, 3, 4, 5, 6] }]);
  // Friday Dec 11, 2026, Norwegian time (UTC+1).
  assert.equal(s.activeAt(m, at("2026-12-11T09:30:00+01:00")), true, "inside the closure");
  assert.equal(s.activeAt(m, at("2026-12-11T12:12:00+01:00")), false, "inside the opening hours");
  assert.equal(s.activeAt(m, at("2026-12-11T11:00:00+01:00")), false, "the closure ends at 11:00");
  assert.equal(s.activeAt(m, at("2026-12-13T09:30:00+01:00")), false, "not on Sunday");
  assert.equal(s.activeAt(m, at("2026-12-17T09:30:00+01:00")), false, "not after the works end");
});

test("a closure past midnight belongs to the evening it starts", async () => {
  const [m] = await datex.parseSituationXml(situation(day("20:00:00", "06:00:00", MON_FRI)));
  assert.equal(s.activeAt(m, at("2026-12-11T23:00:00+01:00")), true, "Friday night");
  assert.equal(s.activeAt(m, at("2026-12-12T05:00:00+01:00")), true, "early Saturday, from Friday evening");
  assert.equal(s.activeAt(m, at("2026-12-12T23:00:00+01:00")), false, "Saturday night");
  assert.equal(s.activeAt(m, at("2026-12-14T05:00:00+01:00")), false, "early Monday, from Sunday evening");
  assert.equal(s.activeAt(m, at("2026-12-11T12:00:00+01:00")), false, "midday");
});

test("several periods add up, and times with a zone keep it", async () => {
  const [m] = await datex.parseSituationXml(situation(day("09:00:00", "11:00:00", MON_SAT) + day("13:30:00Z", "15:00:00Z", MON_SAT)));
  assert.equal(s.activeAt(m, at("2026-12-11T10:00:00+01:00")), true);
  assert.equal(s.activeAt(m, at("2026-12-11T15:00:00+01:00")), true, "14:30 to 16:00 Norwegian time");
  assert.equal(s.activeAt(m, at("2026-12-11T13:00:00+01:00")), false);
});

test("a time window sees the recurring hours", async () => {
  const [m] = await datex.parseSituationXml(situation(day("09:00:00", "11:00:00", MON_SAT)));
  assert.equal(s.activeDuring(m, at("2026-12-11T11:30:00+01:00"), at("2026-12-11T14:00:00+01:00")), false);
  assert.equal(s.activeDuring(m, at("2026-12-11T07:00:00+01:00"), at("2026-12-11T09:10:00+01:00")), true);
  assert.equal(s.activeDuring(m, at("2026-12-11T15:00:00+01:00"), at("2026-12-12T10:00:00+01:00")), true, "the next morning");
});

test("a message without recurring hours holds from start to end", async () => {
  const [m] = await datex.parseSituationXml(situation(""));
  assert.equal(m.periods, undefined);
  assert.equal(s.activeAt(m, at("2026-12-11T12:12:00+01:00")), true);
});

test("Hemsedalsfjellet in its opening hours: lookup by name reads the road works hours", async (t) => {
  const messages = await datex.parseSituationXml(situation(day("09:00:00", "11:00:00", MON_SAT)));
  datex.setCacheForTests({ fetchedAt: Date.now(), messages, demo: false });
  t.after(() => datex.resetCache());
  const open = await q.passStatus({ pass: "Hemsedalsfjellet", at: "2026-12-11T12:12:00+01:00" });
  assert.equal(open.passes[0].state, "open");
  const closed = await q.passStatus({ pass: "Hemsedalsfjellet", at: "2026-12-11T10:00:00+01:00" });
  assert.equal(closed.passes[0].state, "closed");
});

test("lookup by name gives the pass feed's status, as the list does", async (t) => {
  // The feed says open; a closure message with no hours would say closed all day.
  const messages = await datex.parseSituationXml(situation(""));
  const passes = w.toWebPasses([{ id: "79213072", name: "Hemsedalsfjellet", road: "Rv. 52", status: "Åpen", notes: [] }]);
  datex.setCacheForTests({ fetchedAt: Date.now(), messages, demo: false, web: { passes } });
  t.after(() => datex.resetCache());
  const one = await q.passStatus({ pass: "Hemsedalsfjellet" });
  const all = await q.passStatus({});
  assert.equal(one.passes[0].id, "hemsedalsfjellet");
  assert.equal(one.passes[0].state, "open");
  assert.equal(all.passes.find((p) => p.id === "hemsedalsfjellet")!.state, one.passes[0].state);
});
