import { test } from "node:test";
import assert from "node:assert/strict";

process.env.VEGMCP_DEMO = "1";
const { handleAppRequest, PASS_MAP_URI, PASS_PROFILE_URI, MCP_APP_MIME } = await import("../agent/lib/app-server");
const { PASS_MAP_HTML } = await import("../agent/lib/ui/pass-map-html");

async function rpc(method: string, params: Record<string, unknown> = {}) {
  const res = await handleAppRequest(
    new Request("http://local/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
    PASS_MAP_HTML,
  );
  assert.equal(res.status, 200, await res.clone().text());
  const body = await res.json();
  assert.ok(!body.error, JSON.stringify(body.error));
  return body.result;
}

test("map and profile tools point to their ui resource; others don't", async () => {
  const { tools } = await rpc("tools/list");
  const by = Object.fromEntries(tools.map((t: any) => [t.name, t]));
  assert.equal(tools.length, 9, "no SENTRY_DSN here, so no report_problem");
  assert.equal(by.report_problem, undefined);
  assert.equal(by.tunnel_status._meta?.ui?.resourceUri, PASS_MAP_URI);
  assert.equal(by.mountain_pass_status._meta?.ui?.resourceUri, PASS_MAP_URI);
  assert.equal(by.trip_check._meta?.ui?.resourceUri, PASS_MAP_URI);
  assert.equal(by.pass_changes._meta, undefined);
  assert.equal(by.crossing_window._meta, undefined);
  assert.equal(by.heavy_vehicles._meta, undefined);
  assert.equal(by.pass_profile._meta?.ui?.resourceUri, PASS_PROFILE_URI);
});

test("every tool has a title and read-only annotations for app directories", async () => {
  const { tools } = await rpc("tools/list");
  for (const t of tools) {
    assert.ok(t.title && !/mcp/i.test(t.title), `${t.name} needs a plain title`);
    assert.deepEqual(
      { r: t.annotations?.readOnlyHint, d: t.annotations?.destructiveHint, i: t.annotations?.idempotentHint, o: t.annotations?.openWorldHint },
      { r: true, d: false, i: true, o: false },
      t.name,
    );
  }
});

test("server tells clients its title and website", async () => {
  const r = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } });
  assert.equal(r.serverInfo.title, "vegmcp");
  assert.equal(r.serverInfo.websiteUrl, "https://vegmcp.no");
});

test("ui resource is the map view with the tile origin allowed", async () => {
  const { contents } = await rpc("resources/read", { uri: PASS_MAP_URI });
  assert.equal(contents[0].mimeType, MCP_APP_MIME);
  assert.match(contents[0].text, /<html/);
  assert.deepEqual(contents[0]._meta.ui.csp.resourceDomains, ["https://cache.kartverket.no"]);
});

test("pass profile view is listed and draws from the result alone", async () => {
  const { resources } = await rpc("resources/list");
  assert.deepEqual(resources.map((r: any) => r.uri).sort(), [PASS_MAP_URI, PASS_PROFILE_URI].sort());
  const { contents } = await rpc("resources/read", { uri: PASS_PROFILE_URI });
  assert.equal(contents[0].mimeType, MCP_APP_MIME);
  assert.match(contents[0].text, /<html/);
  assert.equal(contents[0]._meta.ui.csp, undefined, "no outside requests, so no CSP domains");
  // The same climb and bends copy as the pass pages, in all four languages.
  for (const h of ["Stigning og svinger", "Climb and bends"]) assert.ok(contents[0].text.includes(h), h);
});

test("pass status carries map positions for curated passes", async () => {
  const r = await rpc("tools/call", { name: "mountain_pass_status", arguments: { at: "2026-12-09T10:00:00+01:00" } });
  const hv = r.structuredContent.passes.find((p: any) => p.id === "hardangervidda");
  assert.equal(typeof hv.lat, "number");
  assert.equal(typeof hv.lon, "number");
});

test("a newer protocol version header is accepted, not rejected", async () => {
  const res = await handleAppRequest(
    new Request("http://local/mcp", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2026-07-28",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "trip_check", arguments: { roads: ["Rv7"] } } }),
    }),
    PASS_MAP_HTML,
  );
  assert.equal(res.status, 200, await res.clone().text());
  const body = await res.json();
  assert.ok(!body.error, JSON.stringify(body.error));
});
