import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { dayNote, earlierDayOf, hasRelativeDay, osloDay } from "../agent/lib/message-day";
import { latestMessage, type RoadEvent } from "../web/src/lib/roads";

describe("message day", () => {
  it("finds i dag, i morgen and the like, not weekday hours or words that merely contain them", () => {
    for (const t of ["Stengt i dag fra kl. 20", "Åpner I morgen kl. 06", "Kolonne i kveld.", "Stengt idag", "Stengt i natt"]) assert.ok(hasRelativeDay(t), t);
    for (const t of ["Mandag – fredag: 06:00-09:00", "Fredag stengt", "Stengt i dagene fremover", "Vinterstengt", "", null]) assert.ok(!hasRelativeDay(t), String(t));
  });

  it("uses the day in Oslo, not UTC", () => {
    assert.equal(osloDay("2026-12-13T23:30:00Z"), "2026-12-14");
    assert.equal(osloDay("2026-12-13T22:59:00Z"), "2026-12-13");
  });

  it("notes an earlier day only when the text has a relative day", () => {
    const now = new Date("2026-12-14T12:00:00Z");
    assert.equal(earlierDayOf("Stengt i dag", "2026-12-12T09:00:00Z", now), "2026-12-12T09:00:00.000Z");
    assert.equal(earlierDayOf("Stengt i dag", "2026-12-14T06:00:00Z", now), null);
    assert.equal(earlierDayOf("Stengt i dag", "2026-12-13T23:30:00Z", now), null); // 00:30 in Oslo: today
    assert.equal(earlierDayOf("Stengt", "2026-12-12T09:00:00Z", now), null);
    assert.equal(earlierDayOf("Stengt i dag", undefined, now), null);
    assert.equal(earlierDayOf("Stengt i dag", "not a date", now), null);
  });

  it("writes the tool note in English with the weekday", () => {
    const now = new Date("2026-12-14T12:00:00Z");
    assert.match(dayNote("Stengt i dag", "2026-12-12T09:00:00Z", now) ?? "", /^Written on Saturday 12 December \(Oslo time\)/);
    assert.match(dayNote("Stengt i dag", "2026-12-12T09:00:00Z", now, true) ?? "", /^First seen on Saturday/);
    assert.equal(dayNote("Stengt", "2026-12-12T09:00:00Z", now), undefined);
  });
});

describe("latestMessage", () => {
  const ev = (at: string, event: RoadEvent["event"], text: string | null): RoadEvent => ({ at, event, fromState: null, toState: "closed", text });

  it("dates the message from the start of its newest run of the same text", () => {
    const events = [
      ev("2026-12-14T10:00:00Z", "status_changed", "Stengt i dag"),
      ev("2026-12-13T10:00:00Z", "status_changed", "Stengt i dag"),
      ev("2026-12-12T10:00:00Z", "messages_changed", "Stengt i dag"),
      ev("2026-12-11T10:00:00Z", "messages_changed", "Kolonne"),
      ev("2026-12-10T10:00:00Z", "first_seen", null),
    ];
    assert.deepEqual(latestMessage(events), { text: "Stengt i dag", since: "2026-12-12T10:00:00Z", fromStart: false });
  });

  it("says when the message was already there when the log started", () => {
    const events = [ev("2026-12-12T10:00:00Z", "status_changed", "A"), ev("2026-12-11T10:00:00Z", "first_seen", "A")];
    assert.deepEqual(latestMessage(events), { text: "A", since: "2026-12-11T10:00:00Z", fromStart: true });
  });

  it("is null with no text", () => {
    assert.equal(latestMessage([ev("2026-12-11T10:00:00Z", "first_seen", null)]), null);
  });
});
