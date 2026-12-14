import { test } from "node:test";
import assert from "node:assert/strict";
const road = await import("../web/src/lib/scene-road");
const { SPAN, viewBoxFor } = await import("../web/src/lib/scene-wide");

test("the road runs past both sides of every view, pass and tunnel alike", () => {
  for (const anchor of ["mid", "right"] as const) {
    const [x, , w] = viewBoxFor(anchor).split(" ").map(Number);
    assert.ok(road.ROAD_START < x, `${anchor}: the road starts at ${road.ROAD_START}, inside the view from ${x}`);
    assert.ok(road.ROAD_END > x + w, `${anchor}: the road ends at ${road.ROAD_END}, inside the view to ${x + w}`);
  }
  assert.ok(road.ROAD_START <= SPAN.x && road.ROAD_END >= SPAN.x + SPAN.width);
});

test("the road has no kinks where its pieces join, and stays on the ground", () => {
  for (let i = 1; i < road.SEGS.length; i++) {
    const [p, q] = [road.SEGS[i - 1], road.SEGS[i]];
    assert.deepEqual(p[3], q[0], `piece ${i} doesn't start where piece ${i - 1} ends`);
    const s1 = (p[3][1] - p[2][1]) / (p[3][0] - p[2][0]);
    const s2 = (q[1][1] - q[0][1]) / (q[1][0] - q[0][0]);
    assert.ok(Math.abs(s1 - s2) < 1e-9, `a kink at x = ${p[3][0]}`);
  }
  for (let x = road.ROAD_START; x <= road.ROAD_END; x += 20) {
    const y = road.roadY(x);
    assert.ok(y > 196 && y < 246, `the road is at y = ${y.toFixed(1)} at x = ${x}, off the ground or under the fade`);
  }
});

test("traffic keeps its speed on the long road and covers it", () => {
  const copies = road.trip(18, -3);
  assert.ok(copies.length >= 4);
  for (const c of copies) assert.ok(Math.abs(road.ROAD_LENGTH / c.dur - road.CANVAS_LENGTH / 18) < 0.5);
  // Copies are spread over the whole loop.
  const gaps = copies.slice(1).map((c, i) => copies[i].begin - c.begin);
  for (const g of gaps) assert.ok(Math.abs(g - copies[0].dur / copies.length) < 0.01);
});

test("a car that crossed the canvas at a time still crosses it then", () => {
  // At time t the first copy is where the old car was: begin -3, 18 s across the canvas.
  const [c] = road.trip(18, -3);
  const t = 5;
  const old = (t + 3) / 18; // share of the canvas behind it
  const now = ((t - c.begin) % c.dur) / c.dur; // share of the long road behind it
  const x0 = road.along(-20), x1 = road.along(1340);
  assert.ok(Math.abs(now - (x0 + old * (x1 - x0))) < 0.002);
});

test("marker posts stand where the canvas had them, across the strip", () => {
  const posts = road.postsBetween(-1320, 2640);
  assert.ok(posts.includes(60) && posts.includes(60 + 11 * 108));
  assert.ok(posts[0] >= -1320 && posts[0] < -1320 + 108);
});
