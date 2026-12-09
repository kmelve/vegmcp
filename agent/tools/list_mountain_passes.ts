import { defineTool } from "eve/tools";
import { TOOLS } from "../lib/schemas";

export default defineTool({
  ...TOOLS.list_mountain_passes,
  async execute(input, ctx) {
    const { listPasses } = await import("../lib/queries");
    return listPasses(ctx.abortSignal);
  },
});
