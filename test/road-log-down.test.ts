import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";

// A database that refuses connections, like Neon while it was over its quota on Dec 23-24.
process.env.DATABASE_URL = "postgres://nobody:nothing@127.0.0.1:9/none";
delete process.env.VEGMCP_WEB_FIXTURES;
const roads = await import("../web/src/lib/roads");

test("a pass page can tell a log it can't read from a pass that doesn't exist", async () => {
  await assert.rejects(roads.getItem("pass", "haukelifjell"), roads.RoadLogDown);
  // A slug that can't be one is still plain not found, with no database call.
  assert.equal(await roads.getItem("pass", "Not A Slug!"), null);
  // The lists still show an empty list rather than an error.
  assert.deepEqual(await roads.listItems("pass"), []);
});

test("every pass and tunnel page answers 503, not 404, when the log can't be read", async () => {
  const pages = new URL("../web/src/pages/", import.meta.url);
  // Route pages always exist (content/routes.ts) and show what they can without the log, so they are left out.
  const slugPages = (await readdir(pages, { recursive: true })).filter((f) => f.endsWith("[slug].astro") && !/(^|[\\/])(rute|route)[\\/]/.test(f));
  assert.equal(slugPages.length, 8);
  for (const f of slugPages) {
    const src = await readFile(new URL(f, pages), "utf8");
    assert.match(src, /if \(err instanceof RoadLogDown\) return Astro\.rewrite\("\/503"\)/, f);
  }
  const page = await readFile(new URL("503.astro", pages), "utf8");
  assert.match(page, /Astro\.response\.status = 503;/);
  assert.match(page, /"Retry-After", "120"/);
  assert.match(page, /"Cache-Control", "no-store"/);
});

test("the 503 page has words in every language", async () => {
  const { unavailable } = await import("../web/src/content/unavailable");
  for (const lang of ["nb", "en", "pl", "lt"] as const) {
    for (const v of Object.values(unavailable[lang])) assert.ok(v.length > 3, lang);
  }
});
