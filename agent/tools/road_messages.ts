import { defineTool } from "eve/tools";
import { TOOLS } from "../lib/schemas";

export default defineTool({
  ...TOOLS.road_messages,
  async execute(input, ctx) {
    const { roadMessages } = await import("../lib/queries");
    return roadMessages(input, ctx.abortSignal);
  },
});
