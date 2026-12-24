import { test } from "node:test";
import assert from "node:assert/strict";
import { mapsUrl } from "../web/src/lib/maps";
import { mapsCopy } from "../web/src/content/maps";
import { endsOf, mergeNearest, type Charger } from "../web/src/lib/chargers";
import { LANGS } from "../web/src/content/langs";

test("a Google Maps link is a plain search for the point, rounded to about a metre", () => {
  assert.equal(mapsUrl({ lat: 60.4213456789, lon: 7.61 }), "https://www.google.com/maps/search/?api=1&query=60.42135,7.61");
});

test("the map links have their words in every language", () => {
  for (const l of LANGS) {
    assert.ok(mapsCopy[l].show && mapsCopy[l].tap, l);
    assert.match(mapsCopy[l].charger("Røldal"), /Røldal/, l);
  }
});

const ch = (id: string, km: number): Charger => ({ id, name: id, place: "", lat: 60, lon: 7, points: 4, fastPoints: 2, maxKw: 150, open24h: null, km });

test("chargers found from both ends are listed once each, at their nearest distance", () => {
  const west = [ch("eidfjord", 4), ch("shared", 30)];
  const east = [ch("haugastol", 2), ch("shared", 12)];
  const merged = mergeNearest([west, east])!;
  assert.deepEqual(merged.map((c) => [c.id, c.km]), [["haugastol", 2], ["eidfjord", 4], ["shared", 12]]);
  assert.equal(mergeNearest([null, east])!.length, 2, "one end that fails still shows the other");
  assert.equal(mergeNearest([null, null]), null);
  assert.equal(mergeNearest([[ch("a", 1), ch("b", 2), ch("c", 3)]], 2)!.length, 2);
});

test("a pass needs two different, known ends to be searched from both", () => {
  const a = { lat: 60.6, lon: 8.0 };
  const b = { lat: 60.4, lon: 7.2 };
  assert.deepEqual(endsOf([a, b]), [a, b]);
  assert.equal(endsOf([a, a]), null);
  assert.equal(endsOf([a, null]), null);
  assert.equal(endsOf(null), null);
  assert.equal(endsOf([a, { lat: Number.NaN, lon: 1 }]), null);
});
