import { withEve } from "eve/vercel";

// One Vercel project: the Astro landing page at / and the eve agent's
// read-only MCP endpoint at /mcp.
export default await withEve({
  services: {
    web: {
      framework: "astro",
      root: "web",
    },
  },
  routes: [
    { src: "^/mcp$", destination: { type: "service", service: "eve" } },
    { src: "^(.*)$", destination: { type: "service", service: "web" } },
  ],
});
