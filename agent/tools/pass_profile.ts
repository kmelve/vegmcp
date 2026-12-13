import { defineTool } from "eve/tools";
import { TOOLS } from "../lib/schemas";

export default defineTool({
  ...TOOLS.pass_profile,
  async execute(input, ctx) {
    const { passProfile } = await import("../lib/queries");
    return passProfile(input, ctx.abortSignal);
  },
});
