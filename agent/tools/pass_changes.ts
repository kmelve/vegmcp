import { defineTool } from "eve/tools";
import { TOOLS } from "../lib/schemas";

export default defineTool({
  ...TOOLS.pass_changes,
  async execute(input, ctx) {
    const { passChanges } = await import("../lib/queries");
    return passChanges(input, ctx.abortSignal);
  },
});
