import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { LAYERS, VEHICLES, laneOf, layerOf } = await import("../web/src/lib/scene-layers");

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the far lane is drawn behind the near lane, and both behind the near posts and the ground in front", () => {
  const at = (l: string) => (LAYERS as readonly string[]).indexOf(l);
  assert.ok(at("far-side") < at("lane-far"));
  assert.ok(at("lane-far") < at("lane-near"));
  assert.ok(at("lane-near") < at("verge"));
  assert.ok(at("verge") < at("near-side"));
  assert.ok(at("near-side") < at("foreground"));
  assert.equal(new Set(LAYERS).size, LAYERS.length);
});

test("each lane has its own layer, and traffic going back drives in the far lane", () => {
  assert.equal(layerOf("far"), "lane-far");
  assert.equal(layerOf("near"), "lane-near");
  assert.equal(layerOf("verge"), "verge");
  assert.equal(laneOf(true), "far");
  assert.equal(laneOf(false), "near");
});

test("the layout check enforces the same layer order", () => {
  const check = read("../scripts/check-layout.mjs");
  const m = check.match(/const LAYERS = (\[[^\]]*\]);/);
  assert.ok(m, "check-layout.mjs lists the layers");
  assert.deepEqual(JSON.parse(m[1]), [...LAYERS]);
  assert.match(check, /"\/dev\/scenes"/);
});

test("both scenes draw every layer, in order, and mark every vehicle with its lane", () => {
  for (const file of ["../web/src/components/RoadScene.astro", "../web/src/layouts/Page.astro"]) {
    const src = read(file);
    const order = [...src.matchAll(/data-layer="([a-z-]+)"/g)].map((m) => m[1]);
    assert.deepEqual(order, [...LAYERS], file);
    for (const m of src.matchAll(/data-vehicle(=\{?"?[^\s>]*)/g)) {
      const at = m.index ?? 0;
      const tag = src.slice(at, src.indexOf(">", at));
      assert.match(tag, /data-lane=/, `${file}: a vehicle without data-lane`);
    }
  }
});

test("the dev page renders every kind of vehicle", () => {
  const scene = read("../web/src/components/RoadScene.astro");
  for (const v of VEHICLES) {
    assert.ok(scene.includes(`"${v}"`), `RoadScene draws no ${v}`);
  }
  assert.match(read("../web/src/pages/dev/scenes.astro"), /status: 404/);
});

test("the layout check counts the same wheels as lib/vehicles.ts gives each vehicle", async () => {
  const { WHEELS } = await import("../web/src/lib/vehicles");
  const m = read("../scripts/check-layout.mjs").match(/const WHEELS = (\{[^}]*\});/);
  assert.ok(m, "check-layout.mjs lists the wheels");
  assert.deepEqual(JSON.parse(m[1]), WHEELS);
  for (const v of VEHICLES) assert.ok(v in WHEELS, `no wheel count for ${v}`);
});

test("every scene draws its vehicles and wheels from the shared components, not its own copies", () => {
  for (const file of ["../web/src/components/RoadScene.astro", "../web/src/layouts/Page.astro"]) {
    const src = read(file);
    assert.match(src, /<Vehicle /, `${file} doesn't use components/Vehicle.astro`);
    assert.doesNotMatch(src, /M-11 -3\.5/, `${file} draws its own car`);
    assert.doesNotMatch(src, /fill="#f59f00"/, `${file} draws its own plow`);
    assert.doesNotMatch(src, /<circle[^>]*r="(2\.7|2\.9|3\.2)"/, `${file} draws its own wheels`);
    assert.match(src, /lib\/scene-road/, `${file} doesn't use the shared road`);
  }
  for (const file of ["../web/src/components/Lorry.astro", "../web/src/components/TrainRear.astro", "../web/src/components/Vehicle.astro"]) {
    assert.doesNotMatch(read(file), /<circle[^>]*fill="#212529"/, `${file} draws its own wheels`);
  }
});
