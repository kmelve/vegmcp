import { test } from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";

// Astro sends the response headers once the page starts streaming. A page's own frontmatter
// runs before that, but a layout or component that sets a header after an await sets it too
// late: the header is dropped and the page goes out with no Cache-Control, so Vercel's edge
// never caches it and every view runs the function. Found Dec 24 on the built site: the front
// pages, the about pages, the truck pages and the road lists all lost their cache header.
const frontmatter = (src: string) => (src.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "").replace(/^\s*\/\/.*$/gm, "");

test("layouts and components set their headers before any await", async () => {
  for (const dir of ["layouts", "components"]) {
    const base = new URL(`../web/src/${dir}/`, import.meta.url);
    for (const f of (await readdir(base)).filter((f) => f.endsWith(".astro"))) {
      const fm = frontmatter(await readFile(new URL(f, base), "utf8"));
      const header = fm.indexOf("Astro.response.headers.set");
      if (header < 0) continue;
      const wait = fm.search(/\bawait\b/);
      assert.ok(wait < 0 || header < wait, `${dir}/${f} sets a header after an await`);
    }
  }
});
