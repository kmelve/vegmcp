// MCP server with interactive views (MCP Apps, spec 2026-01-26).
// mountain_pass_status, trip_check and tunnel_status point to a ui:// map, and
// pass_profile to the climb and bends drawings from the pass pages. Hosts that
// support MCP Apps show them in the chat; hosts without MCP Apps ignore the
// _meta and use the JSON as before.
//
// Served at /mcp by agent/channels/mcp.ts; eve's own mcpChannel can't attach
// _meta or resources yet. agent/tools/ keeps the same tools for eve's local chat.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { answerEvents, eventsCapability } from "./events-endpoint";
import { LATEST_PROTOCOL_VERSION, SUPPORTED_PROTOCOL_VERSIONS } from "@modelcontextprotocol/sdk/types.js";
import { PASSES } from "./passes";
import { TOOLS, TOOL_META } from "./schemas";
import { cachedAnswer } from "./answer-cache";
import { toolContent } from "./tool-content";
import { getMonitor, type Monitor } from "./monitoring";
import { PASS_PROFILE_HTML } from "./ui/pass-profile-html";
import { INTENT_FIELD, callerOf, itemsOf, newSessionId, sessionOf, usage, usageOn, writeUsageIfDue, type Caller, type UsageBuffer } from "./usage";
import { crossingWindow, heavyVehicles, listPasses, passChanges, passProfile, passStatus, roadMessages, tripCheck, tunnelStatus } from "./queries";

export const PASS_MAP_URI = "ui://vegmcp/pass-map.html";
export const PASS_PROFILE_URI = "ui://vegmcp/pass-profile.html";
export const MCP_APP_MIME = "text/html;profile=mcp-app";
const TILE_ORIGIN = "https://cache.kartverket.no";
const UI_META = { ui: { resourceUri: PASS_MAP_URI } };
const PROFILE_META = { ui: { resourceUri: PASS_PROFILE_URI } };

type Run = (input: any) => Promise<unknown>;
const RUN: Record<keyof typeof TOOLS, Run> = {
  list_mountain_passes: () => listPasses(),
  mountain_pass_status: (i) => passStatus(i).then(withPositions),
  road_messages: (i) => roadMessages(i),
  trip_check: (i) => tripCheck(i).then(withPositions),
  pass_changes: (i) => passChanges(i),
  tunnel_status: (i) => tunnelStatus(i),
  crossing_window: (i) => crossingWindow(i),
  heavy_vehicles: (i) => heavyVehicles(i),
  pass_profile: (i) => passProfile(i),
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

/** Who is calling and where to count it. Only the hosted endpoint passes one; see agent/lib/usage.ts. */
export interface UsageContext {
  caller: Caller;
  buffer: UsageBuffer;
}

export function createAppServer(html: string, monitor?: Monitor | null, counting?: UsageContext | null) {
  const server = new McpServer({ name: "vegmcp", title: "vegmcp", version: "0.1.0", websiteUrl: "https://vegmcp.no" }, { capabilities: eventsCapability() });
  monitor?.instrument(server);
  for (const [name, def] of Object.entries(TOOLS) as [keyof typeof TOOLS, (typeof TOOLS)[keyof typeof TOOLS]][]) {
    server.registerTool(
      name,
      { ...TOOL_META[name], description: def.description, inputSchema: { ...def.inputSchema.shape, intent: INTENT_FIELD }, ...(WITH_MAP.has(name) ? { _meta: UI_META } : name === "pass_profile" ? { _meta: PROFILE_META } : {}) },
      // A thrown error reaches the caller as an isError result with its message (the
      // SDK does this), and monitoring sees what was thrown.
      // intent is only for the usage counts: it is taken off before the answer is looked up,
      // so it changes neither the answer nor the cache key.
      async (args: Record<string, unknown>) => {
        const { intent, ...input } = args ?? {};
        let result: unknown;
        try {
          result = await cachedAnswer(name, input, () => RUN[name](input));
        } catch (e) {
          counting?.buffer.called(counting.caller, name, intent as string | undefined, itemsOf(name, input, null, true));
          throw e;
        }
        counting?.buffer.called(counting.caller, name, intent as string | undefined, itemsOf(name, input, result));
        return { content: toolContent(name, result), structuredContent: result as Record<string, unknown> };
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
  // Drawn from the tool result alone: no tiles or other outside requests, so no CSP domains.
  const profileMeta = { ui: { prefersBorder: true } };
  server.registerResource(
    "pass-profile",
    PASS_PROFILE_URI,
    { title: "Climb and bends", description: "Altitude profile, climb from each side and the road seen from above for one Norwegian mountain pass.", mimeType: MCP_APP_MIME, _meta: profileMeta },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: MCP_APP_MIME, text: PASS_PROFILE_HTML, _meta: profileMeta }] }),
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

// The largest real request is a pass_changes call with a full cursor (up to 16,000
// characters), so 32 KB leaves room and turns away anything much bigger.
export const MAX_BODY_BYTES = 32 * 1024;
// JSON-RPC batches are not part of current MCP, but the SDK still reads them.
export const MAX_BATCH = 10;

const rpcError = (status: number, message: string) =>
  new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message } }), {
    status,
    headers: { "content-type": "application/json" },
  });

/** Turns away request bodies over MAX_BODY_BYTES and batches over MAX_BATCH. Returns a Response to send, or the request to go on with. */
export async function limitRequest(request: Request): Promise<Request | Response> {
  if (request.method !== "POST") return request;
  const tooLarge = () => rpcError(413, `Request body is over ${MAX_BODY_BYTES} bytes.`);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return tooLarge();
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY_BYTES) return tooLarge();
  try {
    const parsed = JSON.parse(new TextDecoder().decode(body));
    if (Array.isArray(parsed) && parsed.length > MAX_BATCH) return rpcError(400, `Send at most ${MAX_BATCH} messages in one batch.`);
  } catch {
    // Not JSON: the SDK answers with its own parse error.
  }
  return new Request(request.url, { method: "POST", headers: request.headers, body });
}

async function serve(request: Request, html: string, monitor: Monitor | null, counting: UsageContext | null): Promise<Response> {
  const events = await answerEvents(request);
  if (events) return events;
  const server = createAppServer(html, monitor, counting);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    void server.close();
  }
}

const TOOL_NAMES = Object.keys(TOOLS);

/**
 * Notes an initialize request's client name and version, counts each message by method and, in a
 * conversation, by step, and returns where this request's calls are counted. An initialize gets a
 * new conversation id, which the caller adds to the answer as Mcp-Session-Id.
 */
async function countConnect(request: Request, buffer: UsageBuffer): Promise<{ counting: UsageContext; issued: string | null }> {
  const caller = callerOf(request);
  let issued: string | null = null;
  if (request.method === "POST") {
    try {
      const body = await request.clone().json();
      const messages = Array.isArray(body) ? body : [body];
      if (caller.source === "assistant" && messages.some((m) => m?.method === "initialize")) issued = newSessionId();
      const session = sessionOf(issued ?? request.headers.get("mcp-session-id"));
      for (const m of messages) {
        if (m?.method === "initialize") buffer.connected(caller, m.params?.clientInfo);
        buffer.request(caller, m?.method, m?.params);
        if (session) buffer.step(caller, session, m?.method, m?.params?.name, TOOL_NAMES);
      }
    } catch {
      // Not JSON: the SDK answers with its own parse error.
    }
  }
  return { counting: { caller, buffer }, issued };
}

/** Adds the conversation id to a successful initialize answer. The server stays stateless: the id is only read for the counts. */
function withSessionId(response: Response, id: string | null): Response {
  if (!id || !response.ok) return response;
  const headers = new Headers(response.headers);
  headers.set("mcp-session-id", id);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/** waitUntil keeps the function alive after the answer, so monitoring can send what it recorded. */
export async function handleAppRequest(request: Request, html: string, waitUntil?: (task: Promise<unknown>) => void, buffer: UsageBuffer | null = usageOn() ? usage : null): Promise<Response> {
  const limited = await limitRequest(withKnownProtocolVersion(request));
  if (limited instanceof Response) return limited;
  const connect = buffer ? await countConnect(limited, buffer) : null;
  const counting = connect?.counting ?? null;
  const issued = connect?.issued ?? null;
  if (counting && buffer === usage) writeUsageIfDue(waitUntil);
  const monitor = await getMonitor();
  if (!monitor) return withSessionId(await serve(limited, html, null, counting), issued);
  try {
    return withSessionId(await monitor.run(limited, () => serve(limited, html, monitor, counting)), issued);
  } finally {
    const sent = monitor.flush().catch(() => false);
    if (waitUntil) waitUntil(sent);
    else await sent;
  }
}
