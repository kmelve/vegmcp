import { test, mock } from "node:test";
import assert from "node:assert/strict";
import type { RoadMessage } from "../agent/lib/situations";
import type { WebTunnelRow } from "../agent/lib/web-source";
process.env.VEGMCP_DEMO = "1";

const datex = await import("../agent/lib/datex");
const web = await import("../agent/lib/web-source");
const q = await import("../agent/lib/queries");

// Dec 29-30, 2026: the Mac mini's read of vegvesen.no's tunnel list stopped for about a day, and
// tunnel_status failed for every call. Past 6 hours it now answers from the list's names and
// Statens vegvesen's DATEX closures, and says plainly that every other tunnel is unknown.
const NOW = new Date("2026-12-30T07:00:00Z");
const H = 60 * 60_000;
const rows: WebTunnelRow[] = [
  { id: "laerdal", name: "Lærdalstunnelen", road: "E16", status: "Åpen", notes: [], url: "https://www.vegvesen.no/trafikk/tunneler/laerdal" },
  { id: "oslofjord", name: "Oslofjordtunnelen", road: "E134", status: "Stengt", notes: ["Stengt for vedlikehold."], url: "https://www.vegvesen.no/trafikk/tunneler/oslofjord" },
  { id: "hvaler", name: "Hvalertunnelen", road: "Fv108", status: "Åpen", notes: [], url: "https://www.vegvesen.no/trafikk/tunneler/hvaler" },
];
const closure: RoadMessage = {
  id: "m1",
  recordType: "RoadOrCarriagewayOrLaneManagement",
  effect: "closed",
  roads: ["E16"],
  locationText: "E16 Lærdalstunnelen i Aurland/Lærdal, Vestland",
  text: "Lærdalstunnelen er stengt på grunn av trafikkuhell.",
  start: "2026-12-30T06:00:00Z",
  end: "2026-12-30T09:00:00Z",
  points: [],
};
const raw = (ageMs: number) => ({ tunnels: rows, tunnelsFetchedAt: NOW.getTime() - ageMs });
const pick = (ageMs: number, read = true, msgs: RoadMessage[] | undefined = [closure]) =>
  datex.pilotTunnels(raw(ageMs), read, msgs, NOW.getTime(), web.toWebTunnels, web.PILOT_MAX_AGE_MS);

test("the tunnel list is used as read while fresh, with DATEX on top up to 6 hours, and as names only after that", () => {
  const fresh = pick(10 * 60_000);
  assert.equal(fresh.tunnels?.length, 3);
  assert.equal(fresh.tunnelsFallback, undefined);
  const hours = pick(3 * H);
  assert.deepEqual(hours.tunnelsFallback, { closedByMessage: 1 });
  const day = pick(20 * H);
  assert.equal(day.tunnels?.length, 3, "the names are kept to match DATEX closures to");
  assert.deepEqual(day.tunnelsFallback, { closedByMessage: 0, statusUnknown: true });
  // With no DATEX messages, or no list, there is nothing to answer from.
  assert.deepEqual(datex.pilotTunnels(raw(20 * H), true, undefined, NOW.getTime(), web.toWebTunnels, web.PILOT_MAX_AGE_MS), {});
  assert.deepEqual(datex.pilotTunnels(null, true, [closure], NOW.getTime(), web.toWebTunnels, web.PILOT_MAX_AGE_MS), {});
});

async function answer(ageMs: number, input: { tunnel?: string } = {}) {
  const t = pick(ageMs);
  mock.timers.enable({ apis: ["Date"], now: NOW });
  try {
    datex.setCacheForTests({ fetchedAt: NOW.getTime(), messages: [closure], demo: false, web: { passes: [], ...t } });
    return (await q.tunnelStatus(input)) as any;
  } finally {
    mock.timers.reset();
  }
}

test("a day-old list: closed where DATEX names the tunnel, unknown otherwise, never open", async () => {
  const out = await answer(20 * H);
  const by = Object.fromEntries(out.tunnels.map((t: any) => [t.name, t]));
  assert.equal(by["Lærdalstunnelen"].state, "closed");
  assert.equal(by["Lærdalstunnelen"].closedBy, "datex");
  assert.equal(by["Lærdalstunnelen"].messages[0].text, closure.text, "Vegvesen's text, as written");
  assert.equal(by["Hvalertunnelen"].state, "unknown", "no message is not the same as open");
  assert.match(by["Hvalertunnelen"].summary, /Status unknown.*doesn't mean it is open/);
  assert.deepEqual(by["Hvalertunnelen"].messages, []);
  // A closure on the old list isn't repeated as if it held now, but what the list said is there.
  assert.equal(by["Oslofjordtunnelen"].state, "unknown");
  assert.deepEqual(by["Oslofjordtunnelen"].lastListed, { text: "Stengt. Stengt for vedlikehold.", at: new Date(NOW.getTime() - 20 * H).toISOString() });
  assert.ok(!out.tunnels.some((t: any) => t.state === "open"));
  assert.equal(out.tunnels[0].name, "Lærdalstunnelen", "the known closure comes first");
  // A client that polls can tell this from a normal answer without reading the text.
  assert.equal(out.stale, true);
  assert.equal(out.statusUnknown, true);
  assert.equal(out.coverage, "datex_closures_only");
  assert.match(out.staleNote, /hasn't been read since 2026-12-29T11:00:00\.000Z, 20 hours ago/);
  assert.match(out.staleNote, /unknown, not open/);
  assert.match(out.staleNote, /One tunnel is closed by such a message now/);
  assert.match(out.staleNote, /https:\/\/www\.vegvesen\.no\/trafikk\//);
  // Asking for one tunnel still works.
  assert.equal((await answer(20 * H, { tunnel: "hvaler" })).tunnels[0].state, "unknown");
});

test("a fresh list answers as before, with no stale fields", async () => {
  const out = await answer(10 * 60_000);
  const by = Object.fromEntries(out.tunnels.map((t: any) => [t.name, t]));
  assert.equal(by["Lærdalstunnelen"].state, "closed");
  assert.equal(by["Oslofjordtunnelen"].state, "closed");
  assert.equal(by["Hvalertunnelen"].state, "open");
  assert.equal(by["Hvalertunnelen"].lastListed, undefined);
  for (const k of ["stale", "statusUnknown", "coverage", "staleNote"]) assert.equal(out[k], undefined, k);
});

test("trip_check says the tunnel statuses are unknown too, and calls none open", async () => {
  mock.timers.enable({ apis: ["Date"], now: NOW });
  try {
    datex.setCacheForTests({ fetchedAt: NOW.getTime(), messages: [closure], demo: false, web: { passes: [], ...pick(20 * H) } });
    const out: any = await q.tripCheck({ roads: ["E16", "Fv108"], departure: NOW.toISOString() });
    assert.deepEqual(out.tunnels.map((t: any) => [t.name, t.state]), [["Lærdalstunnelen", "closed"], ["Hvalertunnelen", "unknown"]]);
    assert.equal(out.tunnelsStatusUnknown, true);
    assert.match(out.tunnelsNote, /unknown, not open/);
  } finally {
    mock.timers.reset();
  }
});
