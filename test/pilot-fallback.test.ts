import { test } from "node:test";
import assert from "node:assert/strict";
import type { RoadMessage } from "../agent/lib/situations";
import type { WebTunnel } from "../agent/lib/web-source";
process.env.VEGMCP_DEMO = "1";

const { tunnelsWithMessages, TUNNEL_FALLBACK_MAX_MS } = await import("../agent/lib/datex");
const { tunnelClosingMessage } = await import("../agent/lib/pass-messages");
const { tunnelFallbackNote } = await import("../agent/lib/queries");

const at = new Date("2026-12-16T02:20:00Z");
const msg = (over: Partial<RoadMessage>): RoadMessage => ({
  id: "m1",
  recordType: "RoadOrCarriagewayOrLaneManagement",
  effect: "closed",
  roads: ["E134"],
  locationText: "E134 Oslofjordtunnelen",
  text: "Oslofjordtunnelen er stengt på grunn av trafikkuhell.",
  start: "2026-12-16T01:00:00Z",
  end: "2026-12-16T06:00:00Z",
  points: [],
  ...over,
});
const tunnel = (over: Partial<WebTunnel> = {}): WebTunnel => ({
  id: "oslofjord",
  name: "Oslofjordtunnelen",
  road: "E134",
  status: "Åpen",
  notes: [],
  url: "https://www.vegvesen.no/trafikk/tunneler/oslofjord",
  roadId: "E134",
  effect: null,
  ...over,
});

test("a DATEX closure in force that names the tunnel on its road closes it", () => {
  assert.equal(tunnelClosingMessage(tunnel(), [msg({})], at)?.id, "m1");
});

test("a closure on another road, not in force, not closing, or not naming the tunnel does not count", () => {
  assert.equal(tunnelClosingMessage(tunnel(), [msg({ roads: ["Rv23"] })], at), undefined);
  assert.equal(tunnelClosingMessage(tunnel(), [msg({ start: "2026-12-16T05:00:00Z" })], at), undefined);
  assert.equal(tunnelClosingMessage(tunnel(), [msg({ effect: "convoy" as RoadMessage["effect"] })], at), undefined);
  // On the same road and nearby, but about another place: nearness alone is not enough.
  assert.equal(tunnelClosingMessage(tunnel(), [msg({ locationText: "E134 Drammen", text: "Stengt ved Drammen." })], at), undefined);
});

test("very short tunnel names never match", () => {
  assert.equal(tunnelClosingMessage(tunnel({ name: "Ås" }), [msg({ text: "Ås stengt", locationText: "E134 Ås" })], at), undefined);
});

test("tunnelsWithMessages closes open tunnels a message names and leaves closed ones as they are", () => {
  const closed = tunnel({ id: "other", name: "Hvaler", status: "Stengt", effect: "closed", notes: ["Stengt for vedlikehold"] });
  const { tunnels, closedByMessage } = tunnelsWithMessages([tunnel(), closed], [msg({})], at);
  assert.equal(closedByMessage, 1);
  assert.equal(tunnels[0].status, "Stengt");
  assert.equal(tunnels[0].effect, "closed");
  assert.equal(tunnels[0].notes[0], "Oslofjordtunnelen er stengt på grunn av trafikkuhell.");
  assert.deepEqual(tunnels[1], closed);
});

test("an open tunnel with no message stays open", () => {
  const { tunnels, closedByMessage } = tunnelsWithMessages([tunnel()], [], at);
  assert.equal(closedByMessage, 0);
  assert.equal(tunnels[0].status, "Åpen");
});

test("the fallback is only used for a tunnel list up to 6 hours old", () => {
  assert.equal(TUNNEL_FALLBACK_MAX_MS, 6 * 60 * 60_000);
});

test("the fallback note says the list's time and age, the overlay, and where to check", () => {
  const fetchedAt = Date.parse("2026-12-16T01:28:46Z");
  const note = tunnelFallbackNote(fetchedAt, 1, at.getTime());
  assert.match(note, /2026-12-16T01:28:46\.000Z, 51 minutes old/);
  assert.match(note, /One tunnel is shown closed/);
  assert.match(note, /https:\/\/www\.vegvesen\.no\/trafikk\//);
  assert.match(tunnelFallbackNote(fetchedAt, 0, fetchedAt + 3 * 60 * 60_000), /3 hours old/);
  assert.doesNotMatch(tunnelFallbackNote(fetchedAt, 0, at.getTime()), /shown closed because/);
});
