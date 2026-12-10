// MCP server with an interactive map view (MCP Apps, spec 2026-01-26).
// mountain_pass_status, trip_check and tunnel_status point to a
// ui:// resource, which hosts that support MCP Apps show as a map in the chat.
// Hosts without MCP Apps ignore the _meta and use the JSON as before.
//
// Served at /mcp by agent/channels/mcp.ts; eve's own mcpChannel can't attach
// _meta or resources yet. agent/tools/ keeps the same tools for eve's local chat.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { LATEST_PROTOCOL_VERSION, SUPPORTED_PROTOCOL_VERSIONS } from "@modelcontextprotocol/sdk/types.js";
import { PASSES } from "./passes";
import { TOOLS } from "./schemas";
import { listPasses, passChanges, passStatus, roadMessages, tripCheck, tunnelStatus } from "./queries";

export const PASS_MAP_URI = "ui://vegmcp/pass-map.html";
export const MCP_APP_MIME = "text/html;profile=mcp-app";
const TILE_ORIGIN = "https://cache.kartverket.no";
const UI_META = { ui: { resourceUri: PASS_MAP_URI } };

type Run = (input: any) => Promise<unknown>;
const RUN: Record<keyof typeof TOOLS, Run> = {
  list_mountain_passes: () => listPasses(),
  mountain_pass_status: (i) => passStatus(i).then(withPositions),
  road_messages: (i) => roadMessages(i),
  trip_check: (i) => tripCheck(i).then(withPositions),
  pass_changes: (i) => passChanges(i),
  tunnel_status: (i) => tunnelStatus(i),
};
const WITH_MAP = new Set<keyof typeof TOOLS>(["mountain_pass_status", "trip_check", "tunnel_status"]);

const norm = (s: string) => s.trim().toLowerCase().replace(/\s*[-–—]\s*/g, "-");

/** Adds lat/lon to each pass the map can place: the snapshot's own, else the curated point. */
export function withPositions<T>(result: T): T {
  const r = result as { passes?: Array<Record<string, unknown>> };
  if (!r || !Array.isArray(r.passes)) return result;
  for (const p of r.passes) {
    if (typeof p.lat === "number" && typeof p.lon === "number") continue;
    const name = norm(String(p.name ?? ""));
    const c =
      PASSES.find((c) => c.id === p.id) ??
      PASSES.find((c) => c.road === p.road && (norm(c.name) === name || c.keywords.includes(name)));
    if (c) Object.assign(p, { lat: c.point.lat, lon: c.point.lon });
  }
  return result;
}

export function createAppServer(html: string) {
  const server = new McpServer({ name: "vegmcp", version: "0.1.0" });
  for (const [name, def] of Object.entries(TOOLS) as [keyof typeof TOOLS, (typeof TOOLS)[keyof typeof TOOLS]][]) {
    server.registerTool(
      name,
      { description: def.description, inputSchema: def.inputSchema.shape, ...(WITH_MAP.has(name) ? { _meta: UI_META } : {}) },
      async (input: unknown) => {
        try {
          const result = await RUN[name](input);
          return { content: [{ type: "text" as const, text: JSON.stringify(result) }], structuredContent: result as Record<string, unknown> };
        } catch (err) {
          return { isError: true, content: [{ type: "text" as const, text: err instanceof Error ? err.message : String(err) }] };
        }
      },
    );
  }
  const resourceMeta = { ui: { csp: { resourceDomains: [TILE_ORIGIN] }, prefersBorder: true } };
  server.registerResource(
    "pass-map",
    PASS_MAP_URI,
    { title: "Mountain pass map", description: "Map of Norwegian mountain passes and their status.", mimeType: MCP_APP_MIME, _meta: resourceMeta },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: MCP_APP_MIME, text: html, _meta: resourceMeta }] }),
  );
  return server;
}

/** Stateless Streamable HTTP: a fresh server and transport per request. */
// The server is stateless, so the mcp-protocol-version header only tells us which
// version the client speaks. The SDK answers 400 to a version it doesn't know, which
// broke clients on a newer spec (Claude sends 2026-07-28). Treat an unknown version
// as the newest one we support, as the old endpoint did.
export function withKnownProtocolVersion(request: Request): Request {
  const version = request.headers.get("mcp-protocol-version");
  if (version === null || SUPPORTED_PROTOCOL_VERSIONS.includes(version)) return request;
  const headers = new Headers(request.headers);
  headers.set("mcp-protocol-version", LATEST_PROTOCOL_VERSION);
  return new Request(request, { headers });
}

export async function handleAppRequest(request: Request, html: string): Promise<Response> {
  request = withKnownProtocolVersion(request);
  const server = createAppServer(html);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    void server.close();
  }
}
