import { test } from "node:test";
import assert from "node:assert/strict";

const { AREAS, HERE, km, kmLabel, order, readArea, readStars, roughly, toggleStar } = await import("../web/src/lib/near");

test("km is the straight-line distance", () => {
  const oslo = AREAS.find((a) => a.id === "oslo")!;
  const bergen = AREAS.find((a) => a.id === "bergen")!;
  const d = km(oslo, bergen);
  assert.ok(d > 300 && d < 310, `Oslo to Bergen ${d}`);
  assert.equal(km(oslo, oslo), 0);
});

test("a shared location is kept to one decimal", () => {
  assert.deepEqual(roughly(60.39123, 5.32456), { lat: 60.4, lon: 5.3 });
  assert.deepEqual(readArea(JSON.stringify({ id: HERE, lat: 61.234, lon: 7.89 })), { id: HERE, lat: 61.2, lon: 7.9 });
});

test("readArea takes only known places and sane locations", () => {
  assert.deepEqual(readArea(JSON.stringify({ id: "bergen" })), { id: "bergen", lat: 60.391, lon: 5.322 });
  assert.equal(readArea(JSON.stringify({ id: "atlantis" })), null);
  assert.equal(readArea(JSON.stringify({ id: HERE, lat: 200, lon: 5 })), null);
  assert.equal(readArea(JSON.stringify({ id: HERE })), null);
  assert.equal(readArea("not json"), null);
  assert.equal(readArea(null), null);
});

test("readStars keeps well-formed keys once", () => {
  assert.deepEqual(readStars(JSON.stringify(["pass:strynefjellet", "pass:strynefjellet", "tunnel:oslofjordtunnelen", "x:y", 4, "pass:<b>"])), ["pass:strynefjellet", "tunnel:oslofjordtunnelen"]);
  assert.deepEqual(readStars("{}"), []);
  assert.deepEqual(readStars("nope"), []);
});

test("toggleStar adds and removes", () => {
  assert.deepEqual(toggleStar([], "pass:a"), ["pass:a"]);
  assert.deepEqual(toggleStar(["pass:a", "pass:b"], "pass:a"), ["pass:b"]);
});

test("kmLabel rounds", () => {
  assert.equal(kmLabel(0.3, "en"), "1 km");
  assert.equal(kmLabel(7.6, "en"), "8 km");
  assert.equal(kmLabel(124, "en"), "120 km");
  assert.equal(kmLabel(1243, "en"), "1,240 km");
  assert.match(kmLabel(1243, "nb"), /^1\s240 km$/);
});

test("order puts starred first, then nearest, unknown places last, else as they came", () => {
  const bergen = { lat: 60.39, lon: 5.32 };
  const rows = [
    { starred: false, spot: { lat: 69.65, lon: 18.96 }, first: 0 }, // Tromsø
    { starred: false, spot: null, first: 1 },
    { starred: false, spot: { lat: 60.9, lon: 7.2 }, first: 2 }, // near Bergen
    { starred: true, spot: { lat: 59.9, lon: 10.7 }, first: 3 }, // Oslo, starred
    { starred: false, spot: { lat: 61.5, lon: 8.0 }, first: 4 },
  ];
  assert.deepEqual(order(rows, bergen), [3, 2, 4, 0, 1]);
  assert.deepEqual(order(rows, null), [3, 0, 1, 2, 4]);
});
