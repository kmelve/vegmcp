import { defineAgent } from "eve";

// The public MCP endpoint serves tools only (see channels/mcp.ts), so this
// model is used only when you chat with the agent yourself under `eve dev`.
export default defineAgent({
  model: "openai/gpt-6-luna-fast",
  reasoning: "high",
  modelContextWindowTokens: 200_000,
});
