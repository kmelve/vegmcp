import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bboxOf, heavyFactsFrom, loadHeavyFacts, NVDB_CLIENT, parseHeights, parseRoadClasses, resetNvdbCache, roadRef } from "../agent/lib/nvdb";
import { GUIDES, HEAVY_LANGS, heavyRules } from "../agent/lib/heavy-rules";

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"));
const classes = fixture("nvdb-904-rv15-strynefjellet.json");
const heights = fixture("nvdb-591-e134-haukelifjell.json");

test("road numbers turn into NVDB road references", () => {
  assert.equal(roadRef("Rv15"), "RV15");
  assert.equal(roadRef("E134"), "EV134");
  assert.equal(roadRef("Ev 6"), "EV6");
  assert.equal(roadRef("Fv51"), "FV51");
  assert.equal(roadRef("Rv. 7"), "RV7");
  assert.equal(roadRef("Oslofjordtunnelen"), null);
});

test("the box around a pass is padded, and wider around a single point", () => {
  assert.deepEqual(bboxOf([{ lat: 61.9, lon: 7.2 }, { lat: 62.0, lon: 7.6 }]), [7.18, 61.89, 7.62, 62.01]);
  const one = bboxOf([{ lat: 61.9, lon: 7.2 }])!;
  assert.ok(one[2] - one[0] > 0.25 && one[3] - one[1] > 0.1);
  assert.equal(bboxOf([]), null);
});

test("Rv15 over Strynefjellet reads as Bk10, 50 tonnes, 19.5 m", () => {
  const cs = parseRoadClasses(classes);
  assert.ok(cs.length >= 1);
  assert.ok(cs.every((c) => c.class === "Bk10 - 50 tonn" && c.maxTonnes === 50 && c.maxLengthM === 19.5));
  const facts = heavyFactsFrom("Rv15", classes, { objekter: [] }, new Date("2026-12-13T12:00:00Z"));
  assert.equal(facts.maxTonnes, 50);
  assert.equal(facts.maxLengthM, 19.5);
  assert.equal(facts.lowestHeightM, null);
  assert.deepEqual(facts.counties, [34, 46]);
});

test("E134 over Haukelifjell: signed tunnel heights, lowest first, calculated height when no sign", () => {
  const hs = parseHeights(heights);
  assert.equal(hs[0].metres, 4.2);
  const austmannali = hs.find((h) => h.name === "Austmannalitunnelen");
  assert.equal(austmannali?.metres, 4.5);
  assert.equal(hs.at(-1)?.name, "Austmannalitunnelen");
  assert.ok(hs.every((h) => h.type === "Tunnel"));
});

test("NVDB is asked with the X-Client header and no personal details, and answers are cached", async () => {
  resetNvdbCache();
  const seen: { url: string; headers: Record<string, string> }[] = [];
  const fake = (async (url: string, init?: RequestInit) => {
    seen.push({ url, headers: init?.headers as Record<string, string> });
    return new Response(JSON.stringify(url.includes("/904?") ? classes : heights), { status: 200 });
  }) as unknown as typeof fetch;
  const pts = [{ lat: 61.9, lon: 7.2 }, { lat: 62.0, lon: 7.6 }];
  const facts = await loadHeavyFacts("Rv15", pts, fake, Date.parse("2026-12-13T12:00:00Z"));
  assert.equal(facts?.maxTonnes, 50);
  assert.equal(facts?.lowestHeightM, 4.2);
  assert.equal(seen.length, 2);
  for (const s of seen) {
    assert.equal(s.headers["X-Client"], NVDB_CLIENT);
    assert.match(s.url, /vegsystemreferanse=RV15/);
    assert.doesNotMatch(s.url + JSON.stringify(s.headers), /@/);
  }
  await loadHeavyFacts("Rv15", pts, fake, Date.parse("2026-12-13T13:00:00Z"));
  assert.equal(seen.length, 2, "second call comes from the cache");
});

test("NVDB failing gives null, not an error", async () => {
  resetNvdbCache();
  const down = (async () => new Response("no", { status: 503 })) as unknown as typeof fetch;
  assert.equal(await loadHeavyFacts("Rv15", [{ lat: 61.9, lon: 7.2 }], down), null);
});

test("every language has every rule, each with a vegvesen.no source", () => {
  const ids = heavyRules("en").map((r) => r.id);
  for (const lang of HEAVY_LANGS) {
    const rules = heavyRules(lang);
    assert.deepEqual(rules.map((r) => r.id), ids, lang);
    for (const r of rules) {
      assert.ok(r.text.length > 20, `${lang} ${r.id}`);
      assert.match(r.source.url, /^https:\/\/www\.vegvesen\.no\//);
    }
    assert.match(GUIDES[lang].url, /^https:\/\/www\.vegvesen\.no\/.+\.pdf/);
  }
});

test("the chain counts are the same numbers in every language", () => {
  for (const lang of HEAVY_LANGS) {
    const t = heavyRules(lang).find((r) => r.id === "chains-count")!.text;
    for (const n of ["3", "7", "5", "1 + 2 + 2"]) assert.ok(t.includes(n), `${lang} has ${n}`);
    const fines = heavyRules(lang).find((r) => r.id === "chain-fines")!.text;
    for (const n of ["750", /1[ ,.]?200/, /1[ ,.]?500/]) assert.match(fines, typeof n === "string" ? new RegExp(n) : n, lang);
  }
});
