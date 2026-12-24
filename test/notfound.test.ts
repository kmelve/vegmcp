import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const { langOfPath, notFound } = await import("../web/src/content/notfound");
const { orderForLost, LOST_SELECTION } = await import("../web/src/lib/notfound");
const { LANGS } = await import("../web/src/content/langs");

test("the 404 page picks its language from the address", () => {
  assert.equal(langOfPath("/finnes-ikke/"), "nb");
  assert.equal(langOfPath("/en/nowhere/"), "en");
  assert.equal(langOfPath("/en"), "en");
  assert.equal(langOfPath("/pl/przelecze/x"), "pl");
  assert.equal(langOfPath("/lt/x"), "lt");
  assert.equal(langOfPath("/english/"), "nb");
  assert.equal(langOfPath("/fjell/en"), "nb");
});

test("every language has every line of the 404 page", () => {
  const keys = Object.keys(notFound.nb).sort();
  for (const lang of LANGS) {
    assert.deepEqual(Object.keys(notFound[lang]).sort(), keys, lang);
    for (const [k, v] of Object.entries(notFound[lang])) assert.ok(String(v).trim(), `${lang}.${k} is empty`);
  }
});

test("without a position the 404 list starts with the selection, then the rest by name", () => {
  const items = ["Valdresflya", "Strynefjellet", "Bjørnfjell", "Haukelifjell", "Kvalsund bru - Hammerfest", "Filefjell - Smeddalen"].map((name) => ({ name }));
  const names = orderForLost(items).map((i) => i.name);
  assert.deepEqual(names, ["Haukelifjell", "Filefjell - Smeddalen", "Strynefjellet", "Bjørnfjell", "Kvalsund bru - Hammerfest", "Valdresflya"]);
  assert.deepEqual(items.map((i) => i.name)[0], "Valdresflya", "the input is left as it was");
  assert.ok(LOST_SELECTION.length <= 6, "the selection fits the six rows the page shows");
});

// layouts/Road.astro used to answer an unknown pass or tunnel with an empty Response, which a layout
// can't do: the page came back blank with a 200. Each slug page now checks the item and rewrites to
// the 404 page.
test("every pass and tunnel page sends an unknown slug to the 404 page", () => {
  const pages: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f === "[slug].astro") pages.push(p);
    }
  };
  walk("web/src/pages");
  // Route pages (layouts/Route.astro) are fixed in content/routes.ts and checked below.
  const route = (p: string) => /[\\/](rute|route)[\\/]/.test(p);
  assert.equal(pages.filter((p) => !route(p)).length, 8);
  for (const p of pages.filter(route)) assert.match(readFileSync(p, "utf8"), /if \(!route\) return Astro\.rewrite\("\/404"\);/, p);
  assert.equal(pages.filter(route).length, 2);
  for (const p of pages.filter((p) => !route(p))) {
    const src = readFileSync(p, "utf8");
    assert.match(src, /if \(!found\) return Astro\.rewrite\("\/404"\);/, p);
    assert.match(src, /found=\{found\}/, p);
  }
  assert.doesNotMatch(readFileSync("web/src/layouts/Road.astro", "utf8"), /return new Response/);
});

test("the lost scene has the 404 sign and one car in the near lane, for both widths", () => {
  const src = readFileSync("web/src/components/RoadScene.astro", "utf8");
  assert.match(src, /data-sign="404"/);
  assert.match(src, /class=\{`traffic lost fit-\$\{p\.fit\}`\}/);
});
