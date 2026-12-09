import { defineChannel, DELETE, GET, POST } from "eve/channels";

// Test address for the MCP Apps map view: /mcp-apps. Same tools as /mcp,
// plus a map that hosts with MCP Apps support show in the chat.
const handle = async (request: Request) => {
  const [{ handleAppRequest }, { PASS_MAP_HTML }] = await Promise.all([import("../lib/app-server"), import("../lib/ui/pass-map-html")]);
  return handleAppRequest(request, PASS_MAP_HTML);
};

export default defineChannel({
  routes: [POST("/mcp-apps", handle), GET("/mcp-apps", handle), DELETE("/mcp-apps", handle)],
});
