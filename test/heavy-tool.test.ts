import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.VEGMCP_DEMO = "1";
const q = await import("../agent/lib/queries");
const { resetNvdbCache } = await import("../agent/lib/nvdb");
const { toolContent } = await import("../agent/lib/tool-content");

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

test("heavy_vehicles without a pass gives every rule with its source, in Polish", async () => {
  const r = await q.heavyVehicles({ language: "pl" });
  assert.equal(r.language, "pl");
  assert.ok(r.rules.length >= 8);
  assert.match(r.guide.url, /polsk/);
  for (const rule of r.rules) assert.ok(r.text.includes(rule.source.url));
  assert.match(r.text, /łańcuchy/);
  assert.match(r.text, /przetłumaczone przez vegmcp/);
  assert.equal(toolContent("heavy_vehicles", r)[0].text, r.text);
});

test("heavy_vehicles for a pass adds NVDB's road class, heights and credit", async () => {
  resetNvdbCache();
  const fetcher = (async (url: string) => new Response(url.includes("/904?") ? fixture("nvdb-904-rv15-strynefjellet.json") : fixture("nvdb-591-e134-haukelifjell.json"))) as unknown as typeof fetch;
  const r = await q.heavyVehicles({ pass: "Haukelifjell", language: "en" }, undefined, fetcher);
  assert.ok("pass" in r && r.pass.id === "haukelifjell");
  assert.ok("roadData" in r && r.roadData);
  assert.match(r.text, /up to 50 t total weight/);
  assert.match(r.text, /lowest height 4,2 m/);
  assert.match(r.text, /veglister|lists-of-roads/);
  assert.match(JSON.stringify(r), /NLOD/);
});

test("heavy_vehicles says so when NVDB doesn't answer, and still gives the rules", async () => {
  resetNvdbCache();
  const down = (async () => new Response("", { status: 500 })) as unknown as typeof fetch;
  const r = await q.heavyVehicles({ pass: "Haukelifjell" }, undefined, down);
  assert.ok("roadDataUnavailable" in r);
  assert.match(r.text, /didn't answer/);
  assert.ok(r.rules.length >= 8);
  await assert.rejects(q.heavyVehicles({ pass: "Nowhere" }, undefined, down), /Unknown pass/);
});
