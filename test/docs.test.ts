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
