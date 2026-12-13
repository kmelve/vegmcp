import { defineTool } from "eve/tools";
import { TOOLS } from "../lib/schemas";

export default defineTool({
  ...TOOLS.heavy_vehicles,
  async execute(input, ctx) {
    const { heavyVehicles } = await import("../lib/queries");
    return heavyVehicles(input, ctx.abortSignal);
  },
});
