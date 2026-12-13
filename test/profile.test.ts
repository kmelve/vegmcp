import { test } from "node:test";
import assert from "node:assert/strict";

import { countySegments, madeUpRoad, segments, toLatLon } from "./profile-fixture";

const { parseLine, roadLine, measureProfile, measurePass, profileBbox, vegnettUrl, loadProfile, resetProfileCache } = await import("../agent/lib/profile");

test("parseLine reads NVDB's latitude-first points", () => {
  const pts = parseLine("LINESTRING Z (61.93460549 7.2511321 336.5,61.93456054 7.25125941 336.08)");
  assert.deepEqual(pts[0], { lat: 61.93460549, lon: 7.2511321, z: 336.5 });
  assert.equal(pts.length, 2);
  assert.equal(parseLine("POINT EMPTY").length, 0);
});

const ends = () => {
  const all = madeUpRoad();
  return { start: toLatLon(all[0]), end: toLatLon(all[all.length - 1]) };
};

test("roadLine follows how the pieces join and turns segments stored against the metering", () => {
  const { start, end } = ends();
  const line = roadLine(segments(), start, end);
  const all = madeUpRoad();
  assert.ok(Math.abs(line.length - all.length) <= 1, `${line.length} vs ${all.length}`);
  assert.ok(line.every((p) => p.z < 800), "the ramp, path and other level are left out");
  for (let i = 1; i < line.length; i++) assert.ok(Math.abs(line[i].z - line[i - 1].z) < 15, `no jump at ${i}`);
  assert.ok(Math.abs(line[0].z - 300) < 0.5 && Math.abs(line[line.length - 1].z - 350) < 0.5);
});

test("measureProfile finds the top, the climbs from each end, the steepest stretch and the hairpins", () => {
  const all = madeUpRoad();
  const start = toLatLon(all[0]);
  const end = toLatLon(all[all.length - 1]);
  const p = measureProfile("madeup", "Rv15", roadLine(segments(), start, end), start, end, new Date("2026-12-13T12:00:00Z"))!;
  assert.ok(p);
  assert.equal(p.hairpins, 3);
  assert.equal(p.startSide, "west");
  assert.equal(p.endSide, "east");
  assert.ok(Math.abs(p.highestM - 628) <= 2, `top ${p.highestM}`);
  assert.ok(Math.abs(p.lowestM - 300) <= 2);
  assert.ok(Math.abs(p.lengthKm - 10.8) < 0.3, `length ${p.lengthKm}`);
  assert.ok(p.windingRatio > 1 && p.windingRatio < 1.2);
  // West side: 328 m up; its steepest 500 m is on the hairpin legs, at 8 %.
  assert.equal(p.sides[0].from, "west");
  assert.ok(Math.abs(p.sides[0].climbM - 328) <= 3);
  assert.ok(p.sides[0].steepestPct >= 7 && p.sides[0].steepestPct <= 8.2, `west steepest ${p.sides[0].steepestPct}`);
  // East side: 278 m up over 4 km (7 %), after 2 km of flat top.
  assert.ok(Math.abs(p.sides[1].climbM - 278) <= 3);
  assert.ok(Math.abs(p.sides[1].steepestPct - 7) < 0.4, `east steepest ${p.sides[1].steepestPct}`);
  assert.ok(Math.abs(p.ascentM - 328) <= 5 && Math.abs(p.descentM - 278) <= 5);
  assert.equal(p.elevation.length, 64);
  assert.equal(p.hairpinsOnShape.length, 3);
  assert.ok(p.hairpinsOnShape.every((i) => i > 0 && i < p.shape.length));
  assert.ok(p.shape.length < 120, `shape kept ${p.shape.length} points`);
  assert.deepEqual(p.shape[0], [0, 0]);
  assert.ok(p.turnCircles >= 1.4 && p.turnCircles < 2.5, `turning ${p.turnCircles}`);
});

test("measureProfile follows the pass's direction and refuses ends far from the road", () => {
  const all = madeUpRoad();
  const start = toLatLon(all[0]);
  const end = toLatLon(all[all.length - 1]);
  const line = roadLine(segments(), start, end);
  const back = measureProfile("madeup", "Rv15", line, end, start)!;
  assert.equal(back.startSide, "east");
  assert.equal(back.sides[0].from, "east");
  assert.ok(Math.abs(back.sides[0].climbM - 278) <= 3);
  assert.equal(measureProfile("madeup", "Rv15", line, { lat: 62.5, lon: 7.2 }, end), null);
});

test("measurePass asks NVDB with an X-Client header, follows pages, and loadProfile keeps the result", async () => {
  const all = madeUpRoad();
  const points = [all[0], all[Math.floor(all.length / 2)], all[all.length - 1]].map(toLatLon);
  const bbox = profileBbox(points)!;
  assert.match(vegnettUrl("RV15", bbox), /vegnett\/api\/v4\/veglenkesekvenser\/segmentert\?vegsystemreferanse=RV15&kartutsnitt=/);
  const segs = segments();
  const urls: string[] = [];
  let client = "";
  const fetcher = (async (url: string, init?: RequestInit) => {
    urls.push(url);
    client = new Headers(init?.headers).get("x-client") ?? "";
    const second = url.includes("start=");
    const body = second
      ? { objekter: segs.slice(10), metadata: { returnert: segs.length - 10 } }
      : { objekter: segs.slice(0, 10), metadata: { returnert: 1000, neste: { start: "abc" } } };
    return new Response(JSON.stringify(body));
  }) as unknown as typeof fetch;
  const p = await measurePass("madeup", "Rv15", points, fetcher);
  assert.equal(urls.length, 2);
  assert.match(client, /^vegmcp/);
  assert.equal(p?.hairpins, 3);

  resetProfileCache();
  let calls = 0;
  const counting = (async (url: string, init?: RequestInit) => {
    calls++;
    return fetcher(url, init);
  }) as unknown as typeof fetch;
  assert.equal(await loadProfile("madeup", "Rv15", points, { fetcher: counting }), null, "without live, nothing is fetched");
  assert.equal(calls, 0);
  const live = await loadProfile("madeup", "Rv15", points, { live: true, fetcher: counting });
  assert.equal(live?.hairpins, 3);
  const again = await loadProfile("madeup", "Rv15", points, { live: true, fetcher: counting });
  assert.equal(again, live);
  assert.equal(calls, 2);
  const down = (async () => new Response("", { status: 503 })) as unknown as typeof fetch;
  resetProfileCache();
  assert.equal(await loadProfile("madeup", "Rv15", points, { live: true, fetcher: down }), null);
  assert.equal(await loadProfile("madeup", "Rv15", [points[0]], { live: true, fetcher }), null, "one point is not a stretch");
});

test("roadLine keeps a pass that crosses a county line in order and leaves out spurs and loops", () => {
  const { start, end } = ends();
  const line = roadLine(countySegments(), start, end);
  const all = madeUpRoad();
  assert.ok(Math.abs(line.length - all.length) <= 1, `${line.length} vs ${all.length}`);
  for (let i = 1; i < line.length; i++) assert.ok(Math.abs(line[i].z - line[i - 1].z) < 15, `no jump at ${i}`);
  const p = measureProfile("madeup", "Rv15", line, start, end)!;
  assert.ok(Math.abs(p.lengthKm - 10.8) < 0.3, `length ${p.lengthKm}`);
  assert.ok(Math.abs(p.lowestM - 300) <= 2, `lowest ${p.lowestM}`);
  assert.equal(p.hairpins, 3);
  assert.ok(p.windingRatio < 1.2);
});

test("roadLine gives nothing when the two ends don't connect", () => {
  const { start, end } = ends();
  const segs = segments().filter((_, i, all) => i !== Math.floor(all.length / 2));
  assert.equal(roadLine(segs, start, end).length, 0);
});
