import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
const { TRAILER_COLOURS, trailerColour, wheelAngles, wheelTurn, SCALE } = await import("../web/src/lib/vehicles");

// Knut (Dec 14): the wheels should turn everywhere as they do on /lastebil/, and a fix in one scene
// should show in all of them. So every scene draws its vehicles, wheels, road and snow poles from
// the same components, and every vehicle that drives turns its wheels.
const ROOT = new URL("../web/src/", import.meta.url).pathname;
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(astro|ts|tsx)$/.test(name) ? [path] : [];
  });
const all = files(ROOT).map((path) => ({ path: path.replace(ROOT, ""), text: readFileSync(path, "utf8") }));
const UI = new URL("../ui/", import.meta.url).pathname;
const ui = files(UI).map((path) => ({ path: "ui/" + path.replace(UI, ""), text: readFileSync(path, "utf8") }));

test("only components/Wheels.astro draws wheels", () => {
  const found = [...all, ...ui].filter((f) => f.path !== "components/Wheels.astro" && /class="wheel"|type="rotate"[^>]*\$\{x\}/.test(f.text)).map((f) => f.path);
  assert.deepEqual(found, []);
  for (const part of ["Vehicle", "Lorry", "TrainRear"]) {
    const text = all.find((f) => f.path === `components/${part}.astro`)!.text;
    assert.ok(!/<circle/.test(text), `${part}.astro draws no wheels of its own`);
  }
});

test("scenes draw vehicles only through components/Vehicle.astro", () => {
  const parts = ["Lorry", "TrainRear", "Wheels"];
  const found = all
    .filter((f) => !["components/Vehicle.astro", "components/Lorry.astro", "components/TrainRear.astro"].includes(f.path))
    .filter((f) => parts.some((p) => new RegExp(`import ${p} from`).test(f.text)))
    .map((f) => f.path);
  assert.deepEqual(found, []);
  for (const f of all) {
    for (const m of f.text.matchAll(/<g data-vehicle[\s\S]*?<\/g>\s*\n/g)) {
      assert.ok(m[0].includes("<Vehicle"), `${f.path}: a data-vehicle group draws its vehicle with <Vehicle>`);
    }
  }
});

test("every vehicle that drives turns its wheels, and one that stands still does not", () => {
  let moving = 0;
  for (const f of all) {
    const parts = f.text.split("<animateMotion");
    for (let i = 1; i < parts.length; i++) {
      // The vehicle this motion drives is the last <Vehicle> before it.
      const before = parts.slice(0, i).join("<animateMotion");
      const at = before.lastIndexOf("<Vehicle ");
      assert.ok(at >= 0, `${f.path}: every animateMotion moves a vehicle`);
      const tag = before.slice(at, before.indexOf("/>", at));
      assert.match(tag, /\b(spin|roll)=\{/, `${f.path}: a driving vehicle gets spin or roll: ${tag}`);
      moving++;
    }
    for (const m of f.text.matchAll(/<Vehicle [^>]*\bwhole\b[^>]*\/>/g)) assert.doesNotMatch(m[0], /\b(spin|roll)=/, `${f.path}: a lorry standing still holds its wheels still`);
  }
  assert.ok(moving >= 4, "found the scenes' traffic");
});

test("snow poles and the road come from their shared components", () => {
  const found = all
    .filter((f) => !["components/SnowPoles.astro", "components/RoadStrip.astro"].includes(f.path))
    .filter((f) => /fill="#e8501f"|stroke="#f5c400" stroke-width="2"|data-road d=\{ROAD\}/.test(f.text))
    .map((f) => f.path);
  assert.deepEqual(found, []);
});

test("wheels turn as far as the vehicle rolls", () => {
  // One turn of a radius-r wheel covers its rim; a road of 2πr·SCALE·10 takes ten turns.
  assert.equal(wheelTurn(10, 2, 2 * Math.PI * 2 * SCALE * 10), 1);
  // Waiting (the same key point twice) the angle holds; driving the whole path it turns path/(r·SCALE).
  const [a, b, c, d] = wheelAngles("0;0;.5;.5", 100, 2);
  assert.equal(a, b);
  assert.equal(c, d);
  assert.ok(Math.abs(c - (50 / (2 * SCALE)) * (180 / Math.PI)) < 0.1);
});

test("trailers come in colours that differ from one to the next", () => {
  assert.ok(TRAILER_COLOURS.length >= 4);
  for (let n = 0; n < 20; n++) assert.notEqual(trailerColour(n).box, trailerColour(n + 1).box);
  assert.equal(trailerColour(0), trailerColour(TRAILER_COLOURS.length));
  assert.ok(TRAILER_COLOURS.every((c) => c.box.toLowerCase() !== "#c92a2a"), "no trailer is the cab's red");
  for (const part of ["Lorry", "TrainRear"]) {
    const text = all.find((f) => f.path === `components/${part}.astro`)!.text;
    assert.ok(!/fill="#e9ecef" stroke/.test(text), `${part}.astro takes its trailer colour from lib/vehicles.ts`);
  }
});
