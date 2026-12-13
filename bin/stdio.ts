#!/usr/bin/env node
// Local stdio MCP server with the same tools as the hosted /mcp endpoint.
// Usage: DATEX_USERNAME=... DATEX_PASSWORD=... npx vegmcp
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { TOOLS, TOOL_META } from "../agent/lib/schemas";
import { toolContent } from "../agent/lib/tool-content";
import { crossingWindow, heavyVehicles, listPasses, passChanges, passProfile, passStatus, roadMessages, tripCheck, tunnelStatus } from "../agent/lib/queries";

const run: Record<keyof typeof TOOLS, (input: any) => Promise<unknown>> = {
  list_mountain_passes: () => listPasses(),
  mountain_pass_status: (i) => passStatus(i),
  road_messages: (i) => roadMessages(i),
  trip_check: (i) => tripCheck(i),
  pass_changes: (i) => passChanges(i),
  tunnel_status: (i) => tunnelStatus(i),
  crossing_window: (i) => crossingWindow(i),
  heavy_vehicles: (i) => heavyVehicles(i),
  pass_profile: (i) => passProfile(i),
};

const server = new McpServer({ name: "vegmcp", title: "vegmcp", version: "0.1.0", websiteUrl: "https://vegmcp.no" });
for (const [name, def] of Object.entries(TOOLS) as [keyof typeof TOOLS, (typeof TOOLS)[keyof typeof TOOLS]][]) {
  server.registerTool(name, { ...TOOL_META[name], description: def.description, inputSchema: def.inputSchema.shape }, async (input: unknown) => {
    try {
      const result = await run[name](input);
      return { content: toolContent(name, result), structuredContent: result as Record<string, unknown> };
    } catch (err) {
      return { isError: true, content: [{ type: "text" as const, text: err instanceof Error ? err.message : String(err) }] };
    }
  });
}
await server.connect(new StdioServerTransport());
