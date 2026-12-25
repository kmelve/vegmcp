import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { footer, FOOTER_PASSES, FOOTER_SOURCES, FOOTER_TUNNELS, licenceHref } from "../web/src/content/footer";
import { LANGS } from "../web/src/content/langs";
import { slugify } from "../web/src/lib/slug";
import { PASSES } from "../agent/lib/passes";
import { sitemap } from "../web/src/lib/sitemap";
import { ROUTES } from "../web/src/content/routes";

test("footer slugs are the slugs the history log gives those names", () => {
  for (const r of [...FOOTER_PASSES, ...FOOTER_TUNNELS]) assert.equal(r.slug, slugify(r.name), r.name);
});

test("every footer pass is one vegmcp knows", () => {
  for (const p of FOOTER_PASSES) {
    const n = p.name.toLowerCase();
    assert.ok(PASSES.some((k) => k.name.toLowerCase() === n || k.keywords.includes(n)), p.name);
  }
});

test("the footer has its words in every language", () => {
  for (const l of LANGS) {
    for (const [k, v] of Object.entries(footer[l])) if (k !== "inEnglish") assert.ok(v.trim(), `${l}.${k}`);
  }
  // Polish and Lithuanian readers are told that the route page is in English.
  assert.ok(footer.pl.inEnglish && footer.lt.inEnglish);
  assert.equal(footer.nb.inEnglish, "");
});

test("each source names its licence, in Norwegian on Norwegian pages", () => {
  for (const s of FOOTER_SOURCES) assert.match(s.href, /^https:\/\//);
  assert.equal(licenceHref("NLOD", "nb"), "https://data.norge.no/nlod/no/2.0");
  assert.equal(licenceHref("NLOD", "pl"), "https://data.norge.no/nlod/en/2.0");
  assert.equal(licenceHref("CC BY 4.0", "lt"), "https://creativecommons.org/licenses/by/4.0/");
});

test("every layout shows the site map in its footer", () => {
  for (const f of ["layouts/Page", "layouts/Road", "layouts/Route", "layouts/About", "layouts/Trucks", "pages/404", "pages/503"]) {
    const src = readFileSync(new URL(`../web/src/${f}.astro`, import.meta.url), "utf8");
    assert.match(src, /<footer[^>]*>\s*<div class="wrap">\s*<SiteFooter lang=/, f);
  }
});

test("the sitemap lists every page in every language it has", () => {
  const xml = sitemap("https://vegmcp.no/", { pass: [{ slug: "hardangervidda" }, { slug: "tyin-ardal" }], tunnel: [{ slug: "laerdalstunnelen" }] });
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  // Six fixed pages, the trucks page and the winter guide in four languages, three road pages in four, the routes in two.
  assert.equal(locs.length, 8 * 4 + 3 * 4 + ROUTES.length * 2);
  assert.equal(new Set(locs).size, locs.length);
  for (const u of [
    "https://vegmcp.no/",
    "https://vegmcp.no/lt/salygos/",
    "https://vegmcp.no/pl/ciezarowki/",
    "https://vegmcp.no/fjell/hardangervidda",
    "https://vegmcp.no/en/pass/tyin-ardal",
    "https://vegmcp.no/pl/przelecze/hardangervidda",
    "https://vegmcp.no/lt/tuneliai/laerdalstunnelen",
    "https://vegmcp.no/rute/oslo-bergen",
    "https://vegmcp.no/en/route/oslo-bergen",
  ]) assert.ok(locs.includes(u), u);
  // Each pass page names all four languages and Norwegian as the default.
  const block = xml.split("<url>").find((b) => b.includes("<loc>https://vegmcp.no/en/pass/hardangervidda</loc>"))!;
  for (const l of LANGS) assert.match(block, new RegExp(`hreflang="${l}"`));
  assert.match(block, /hreflang="x-default" href="https:\/\/vegmcp.no\/fjell\/hardangervidda"/);
  // Route pages have no Polish or Lithuanian version.
  assert.ok(!xml.includes("/pl/rute") && !xml.includes("hreflang=\"pl\" href=\"https://vegmcp.no/en/route"));
  assert.ok(!xml.includes("/stats"));
});

test("the sitemap still lists the fixed pages when the log can't be read", () => {
  const xml = sitemap("https://vegmcp.no/", { pass: [], tunnel: [] });
  assert.equal([...xml.matchAll(/<loc>/g)].length, 8 * 4 + ROUTES.length * 2);
});
