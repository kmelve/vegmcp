import { none } from "eve/channels/auth";
import { mcpChannel } from "eve/channels/mcp";

// Public, read-only MCP endpoint at /mcp. Only the agent's own tools are
// published (agent: false), so callers can't start model runs on this
// project's AI Gateway budget.
export default mcpChannel({
  auth: none(),
  route: "/mcp",
  agent: false,
  tools: true,
});
