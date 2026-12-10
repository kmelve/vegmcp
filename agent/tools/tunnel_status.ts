import { defineTool } from "eve/tools";
import { TOOLS } from "../lib/schemas";

export default defineTool({
  ...TOOLS.tunnel_status,
  async execute(input, ctx) {
    const { tunnelStatus } = await import("../lib/queries");
    return tunnelStatus(input, ctx.abortSignal);
  },
});
