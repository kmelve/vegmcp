import { defineChannel, DELETE, GET, POST } from "eve/channels";

// Public, read-only MCP endpoint at /mcp. Built with the official MCP SDK
// (agent/lib/app-server.ts) rather than eve's mcpChannel, so the tools can carry
// an MCP Apps map view: hosts that support MCP Apps show a map in the chat,
// others get the same JSON as before. Only the tools are published, so callers
// can't start model runs on this project's AI Gateway budget.
const handle = async (request: Request, { waitUntil }: { waitUntil: (task: Promise<unknown>) => void }) => {
  const [{ handleAppRequest }, { PASS_MAP_HTML }] = await Promise.all([import("../lib/app-server"), import("../lib/ui/pass-map-html")]);
  return handleAppRequest(request, PASS_MAP_HTML, waitUntil);
};

export default defineChannel({
  routes: [POST("/mcp", handle), GET("/mcp", handle), DELETE("/mcp", handle)],
});
