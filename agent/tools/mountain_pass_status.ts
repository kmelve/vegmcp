import { defineTool } from "eve/tools";
import { TOOLS } from "../lib/schemas";

export default defineTool({
  ...TOOLS.mountain_pass_status,
  async execute(input, ctx) {
    const { passStatus } = await import("../lib/queries");
    return passStatus(input, ctx.abortSignal);
  },
});
