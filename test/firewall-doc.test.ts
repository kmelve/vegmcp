import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PAGE_PATH, LANGS } from "../web/src/content/langs";

// docs/firewall.md holds the road-page rate limit that Knut sets in the Vercel dashboard.
// If a road page moves, its expression has to move with it.
test("the road-page firewall rule covers every pass and tunnel page and nothing else", async () => {
  const doc = await readFile(new URL("../docs/firewall.md", import.meta.url), "utf8");
  const value = doc.match(/"op":"re","value":"([^"]+)"/)?.[1];
  assert.ok(value, "no expression in the CLI command");
  // The table writes the same expression with each | escaped.
  assert.ok(doc.includes(value.replaceAll("|", "\\|")), "the table and the CLI command differ");
  const rule = new RegExp(value);
  for (const lang of LANGS) {
    for (const key of ["pass", "tunnel"] as const) {
      assert.ok(rule.test(PAGE_PATH[lang][key]), PAGE_PATH[lang][key]);
      assert.ok(rule.test(`${PAGE_PATH[lang][key]}haukelifjell`));
    }
    for (const key of ["home", "about", "privacy", "terms"] as const) assert.ok(!rule.test(PAGE_PATH[lang][key]), PAGE_PATH[lang][key]);
  }
  for (const other of ["/mcp", "/_astro/page.js", "/places.json", "/lastebil/", "/en/trucks/"]) assert.ok(!rule.test(other), other);
});
