import { defineTool } from "eve/tools";
import { TOOLS } from "../lib/schemas";

export default defineTool({
  ...TOOLS.crossing_window,
  async execute(input, ctx) {
    const { crossingWindow } = await import("../lib/queries");
    return crossingWindow(input, ctx.abortSignal);
  },
});
