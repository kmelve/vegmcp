import { defineTool } from "eve/tools";
import { TOOLS } from "../lib/schemas";

export default defineTool({
  ...TOOLS.trip_check,
  async execute(input, ctx) {
    const { tripCheck } = await import("../lib/queries");
    return tripCheck(input, ctx.abortSignal);
  },
});
