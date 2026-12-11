import { z } from "zod";

export const EFFECTS = ["closed", "winter_closed", "convoy", "intermittent_closures", "lane_restriction", "roadworks", "weather", "road_surface", "obstruction", "accident", "other"] as const;

// Input limits: generous for real use, small enough that one call can't ask for
// unbounded work. A route rarely uses more than a dozen roads.
export const LIMITS = { roads: 20, passes: 30, name: 100, road: 20, time: 40, cursor: 16_000 } as const;
const road = z.string().max(LIMITS.road);
const roads = z.array(road).max(LIMITS.roads);
const name = z.string().max(LIMITS.name);
const time = z.string().max(LIMITS.time);

const NB = " Message text comes back in Norwegian, as Statens vegvesen published it; their terms say not to translate it, so quote it as is.";

export const TOOLS = {
  list_mountain_passes: {
    description:
      "List the Norwegian mountain passes (fjelloverganger) this server tracks, with road number and region. Use the id or name with mountain_pass_status.",
    inputSchema: z.object({}),
  },
  mountain_pass_status: {
    description:
      "Current status of Norwegian mountain passes from Statens vegvesen: open, caution, convoy driving (kolonnekjøring), closed for short periods, closed, or closed for winter. Where Statens vegvesen publishes it, also the highest chance of closure or convoy driving over the next hours (percent) and a separate status for heavy vehicles. Leave pass empty to get every tracked pass, problems first." + NB,
    inputSchema: z.object({
      pass: name.optional().describe("Pass name or id, e.g. 'Hardangervidda', 'haukelifjell', 'Sognefjellet'."),
      at: time.optional().describe("ISO 8601 time to check instead of now. Only messages already published are known."),
    }),
  },
  road_messages: {
    description:
      "Traffic messages (trafikkmeldinger) from Statens vegvesen for Norwegian roads: closures, convoy driving, roadworks, slides, accidents, slippery roads and bad weather. Filter by road number, effect, time or a point with radius." + NB,
    inputSchema: z.object({
      roads: roads.optional().describe("Road numbers such as 'E16', 'Rv7', 'Fv55'."),
      effects: z.array(z.enum(EFFECTS)).max(EFFECTS.length).optional().describe("Only these kinds of message."),
      at: time.optional().describe("ISO 8601 time. Defaults to now."),
      near: z
        .object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180), radiusKm: z.number().positive().max(200).optional() })
        .optional()
        .describe("Only messages near this WGS84 point. Default radius 25 km."),
      limit: z.number().int().positive().max(100).optional(),
    }),
  },
  trip_check: {
    description:
      "Check a planned car trip in Norway. Give the roads the route uses (e.g. ['E18','Rv7','E16']) and the travel window. Returns a verdict, the status of mountain passes on those roads, and the messages that overlap the window. Work out the roads from the route first." + NB,
    inputSchema: z.object({
      roads: roads.min(1).describe("Road numbers along the route, such as 'E6', 'Rv7', 'Fv55'."),
      departure: time.optional().describe("ISO 8601 departure time. Defaults to now."),
      arrival: time.optional().describe("ISO 8601 arrival time. Defaults to departure + 8 hours."),
    }),
  },
  tunnel_status: {
    description:
      "Status of Norwegian road tunnels that Statens vegvesen lists on its traffic page (about 40, such as Oslofjordtunnelen on E134): open, closed, closed at times or convoy. Leave tunnel empty for all, closures first. Filter by road numbers to check a route." + NB,
    inputSchema: z.object({
      tunnel: name.optional().describe("Tunnel name, e.g. 'Oslofjordtunnelen'. Part of the name works."),
      roads: roads.optional().describe("Only tunnels on these roads, such as 'E134', 'E16'."),
    }),
  },
  pass_changes: {
    description:
      "What changed for Norwegian mountain passes since your last check: a pass that closed, reopened, went to convoy driving (kolonnekjøring), or got new messages. Call it once without `since` to get a cursor. Later, call it with that cursor to get only the passes that changed, plus a new cursor. Good for watching passes on a planned trip." + NB,
    inputSchema: z.object({
      since: z.string().max(LIMITS.cursor).optional().describe("The cursor from your last pass_changes call. Leave empty on the first call."),
      passes: z.array(name).max(LIMITS.passes).optional().describe("Only watch these passes, by name or id, e.g. ['Hemsedalsfjellet', 'haukelifjell']. Leave empty for all."),
    }),
  },
} as const;

// What MCP clients and app directories show for each tool: a human title and the MCP tool
// annotations. Every tool only reads public road data from Statens vegvesen and changes
// nothing, so all are read-only, not destructive and safe to repeat. openWorldHint is false:
// the tools only reach one fixed source (Norwegian road status), not the open web or
// arbitrary addresses. report_problem gets its own in agent/lib/monitoring.ts.
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
export const TOOL_META: Record<keyof typeof TOOLS, { title: string; annotations: typeof READ_ONLY & { title: string } }> = {
  list_mountain_passes: { title: "List mountain passes", annotations: { ...READ_ONLY, title: "List mountain passes" } },
  mountain_pass_status: { title: "Mountain pass status", annotations: { ...READ_ONLY, title: "Mountain pass status" } },
  road_messages: { title: "Traffic messages", annotations: { ...READ_ONLY, title: "Traffic messages" } },
  trip_check: { title: "Check a trip", annotations: { ...READ_ONLY, title: "Check a trip" } },
  tunnel_status: { title: "Tunnel status", annotations: { ...READ_ONLY, title: "Tunnel status" } },
  pass_changes: { title: "Mountain pass changes", annotations: { ...READ_ONLY, title: "Mountain pass changes" } },
};
