import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

test("stdio build lists and runs the tools", async () => {
  const client = new Client({ name: "test", version: "0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: ["dist/stdio.mjs"], env: { ...process.env, VEGMCP_DEMO: "1" } as Record<string, string> }));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ["crossing_window", "heavy_vehicles", "list_mountain_passes", "mountain_pass_status", "pass_changes", "pass_profile", "road_messages", "trip_check", "tunnel_status"]);
  assert.ok(tools.every((t) => t.title && t.annotations?.readOnlyHint === true), "titles and read-only hints, as on /mcp");
  const r: any = await client.callTool({ name: "trip_check", arguments: { roads: ["Rv7"], departure: "2026-12-09T08:00:00+01:00" } });
  assert.equal(r.structuredContent.passes[0].state, "convoy");
  const missing: any = await client.callTool({ name: "road_messages", arguments: { roads: ["bogus"] } });
  assert.equal(missing.isError, true);
  await client.close();
});
