import { test } from "node:test";
import assert from "node:assert/strict";
import { winter, WINTER_PATH } from "../web/src/content/winter";
import { LANGS } from "../web/src/content/langs";
import { linkify } from "../web/src/lib/links";
import { sitemap } from "../web/src/lib/sitemap";

test("the winter guide has the same parts in every language, each with a source", () => {
  const ids = winter.nb.sections.length;
  for (const l of LANGS) {
    const p = winter[l];
    assert.equal(p.sections.length, ids, l);
    for (const s of p.sections) {
      assert.ok(s.sources.length, `${l} ${s.id}`);
      for (const src of s.sources) assert.match(src.url, /^https:\/\/(www\.(vegvesen|naf|enterprise)\.no|www\.visitnorway\.com|autopass\.no|autopassferje\.no)\//, `${l} ${s.id}`);
    }
    assert.equal(p.glossary.length, winter.en.glossary.length, l);
    assert.ok(WINTER_PATH[l].startsWith("/"), l);
  }
});

test("the guide keeps the rule figures from Statens vegvesen and NAF", () => {
  const en = JSON.stringify(winter.en);
  for (const s of ["3 mm", "1 November", "16 October to 30 April", "+47 22 175 175", "38%", "46%"]) assert.ok(en.includes(s), s);
  const nb = JSON.stringify(winter.nb);
  for (const s of ["3 mm", "1. november", "16. oktober til 30. april", "+47 22 175 175", "38 prosent", "46 prosent"]) assert.ok(nb.includes(s), s);
});

test("links to pages on this site work in copy, and nothing else that isn't https", () => {
  assert.equal(linkify("See [the page](/en/trucks/)."), 'See <a href="/en/trucks/">the page</a>.');
  assert.equal(linkify("[bad](javascript:alert(1))"), "[bad](javascript:alert(1))");
  assert.equal(linkify("[bad](//evil.example/)"), "[bad](//evil.example/)");
});

test("the sitemap lists the guide in every language", () => {
  const xml = sitemap("https://vegmcp.no", { pass: [], tunnel: [] });
  for (const l of LANGS) assert.ok(xml.includes(`https://vegmcp.no${WINTER_PATH[l]}`), l);
});
