import { withEve } from "eve/vercel";

// One Vercel project: the Astro landing page at / and the eve agent's
// read-only MCP endpoint at /mcp (and /mcp-apps, the same tools with a map view).
export default await withEve({
  services: {
    web: {
      framework: "astro",
      root: "web",
    },
  },
  routes: [
    // Discovery files (MCP server card spec): set their media types, then fall through to the site.
    { src: "^/\\.well-known/ai-catalog\\.json$", headers: { "content-type": "application/ai-catalog+json", "access-control-allow-origin": "*" }, continue: true },
    { src: "^/mcp/server-card$", headers: { "content-type": "application/mcp-server-card+json", "access-control-allow-origin": "*" }, continue: true },
    { src: "^/mcp$", destination: { type: "service", service: "eve" } },
    // Test address for the MCP Apps map view (agent/channels/apps.ts).
    { src: "^/mcp-apps$", destination: { type: "service", service: "eve" } },
    { src: "^(.*)$", destination: { type: "service", service: "web" } },
  ],
});
