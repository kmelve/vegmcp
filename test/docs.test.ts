import { test } from "node:test";
import assert from "node:assert/strict";

// The about page lists the tools by name. Keep it equal to what the public endpoint
// exposes on vegmcp.no, where SENTRY_DSN is set and report_problem is added.
process.env.VEGMCP_DEMO = "1";
const { handleAppRequest } = await import("../agent/lib/app-server");
const { PASS_MAP_HTML } = await import("../agent/lib/ui/pass-map-html");
const { FEEDBACK_TOOL } = await import("../agent/lib/monitoring");
const { about } = await import("../web/src/content/about");

async function toolNames(): Promise<string[]> {
  const res = await handleAppRequest(
    new Request("http://local/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    }),
    PASS_MAP_HTML,
  );
  const body = await res.json();
  return body.result.tools.map((t: { name: string }) => t.name);
}

test("the about page lists every tool the endpoint exposes, in both languages", async () => {
  const expected = [...(await toolNames()), FEEDBACK_TOOL].sort();
  for (const lang of ["nb", "en"] as const) {
    const listed = about[lang].sections.find((s) => s.list)?.list?.map(([name]) => name).sort();
    assert.deepEqual(listed, expected, `about page (${lang})`);
  }
});

test("the README tools table names the same tools", async () => {
  const { readFile } = await import("node:fs/promises");
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  for (const name of [...(await toolNames()), FEEDBACK_TOOL]) assert.match(readme, new RegExp("\\| `" + name + "` \\|"), name);
});

test("nb and en copy have the same number of FAQ entries", async () => {
  const { copy } = await import("../web/src/content/copy");
  assert.equal(copy.nb.faq.length, copy.en.faq.length);
});

test("server.json for the MCP Registry points at the live endpoint and fits its limits", async () => {
  const { readFile } = await import("node:fs/promises");
  const server = JSON.parse(await readFile("server.json", "utf8"));
  const pkg = JSON.parse(await readFile("package.json", "utf8"));
  assert.match(server.name, /^io\.github\.kmelve\/[a-z0-9._-]+$/, "GitHub sign-in to the registry needs the io.github.<user>/ prefix");
  assert.ok(server.description.length <= 100, `description is ${server.description.length} characters; the registry allows 100`);
  assert.equal(server.version, pkg.version);
  assert.deepEqual(server.remotes, [{ type: "streamable-http", url: "https://vegmcp.no/mcp" }]);
  assert.equal(server.packages, undefined, "remote only: no npm package is published");
  const card = JSON.parse(await readFile("web/public/mcp/server-card", "utf8"));
  assert.equal(card.name, server.name, "the server card and the registry entry use the same name");
  assert.equal(card.version, server.version);
});

test("the privacy page exists in all four languages with the same sections", async () => {
  const { privacy, PRIVACY_PATH } = await import("../web/src/content/privacy");
  assert.deepEqual(PRIVACY_PATH, { nb: "/personvern/", en: "/en/privacy/", pl: "/pl/prywatnosc/", lt: "/lt/privatumas/" });
  for (const lang of ["nb", "en", "pl", "lt"] as const) {
    assert.equal(privacy[lang].sections.length, privacy.nb.sections.length, `${lang} has every section`);
    const text = JSON.stringify(privacy[lang]);
    for (const must of ["Sentry", "60", "Vercel Web Analytics", "Kartverket", "NLOD", "CC BY 4.0", "report_problem"]) assert.ok(text.includes(must), `${lang} mentions ${must}`);
  }
});

test("the terms page exists in all four languages with the same sections", async () => {
  const { terms, TERMS_PATH } = await import("../web/src/content/terms");
  assert.deepEqual(TERMS_PATH, { nb: "/vilkar/", en: "/en/terms/", pl: "/pl/warunki/", lt: "/lt/salygos/" });
  for (const lang of ["nb", "en", "pl", "lt"] as const) {
    assert.equal(terms[lang].sections.length, terms.nb.sections.length, `${lang} has every section`);
    const text = JSON.stringify(terms[lang]);
    for (const must of ["Statens vegvesen", "175", "NLOD", "CC BY 4.0", "MIT", "github.com/kmelve/vegmcp/issues"]) assert.ok(text.includes(must), `${lang} mentions ${must}`);
  }
});
