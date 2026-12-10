import { z } from "zod";

export const EFFECTS = ["closed", "winter_closed", "convoy", "intermittent_closures", "lane_restriction", "roadworks", "weather", "road_surface", "obstruction", "accident", "other"] as const;

const NB = " Message text comes back in Norwegian, as Statens vegvesen published it; their terms say not to translate it, so quote it as is.";

export const TOOLS = {
  list_mountain_passes: {
    description:
      "List the Norwegian mountain passes (fjelloverganger) this server tracks, with road number and region. Use the id or name with mountain_pass_status.",
    inputSchema: z.object({}),
  },
  mountain_pass_status: {
    description:
      "Current status of Norwegian mountain passes from Statens vegvesen: open, caution, convoy driving (kolonnekjøring), closed for short periods, closed, or closed for winter. Leave pass empty to get every tracked pass, problems first." + NB,
    inputSchema: z.object({
      pass: z.string().optional().describe("Pass name or id, e.g. 'Hardangervidda', 'haukelifjell', 'Sognefjellet'."),
      at: z.string().optional().describe("ISO 8601 time to check instead of now. Only messages already published are known."),
    }),
  },
  road_messages: {
    description:
      "Traffic messages (trafikkmeldinger) from Statens vegvesen for Norwegian roads: closures, convoy driving, roadworks, slides, accidents, slippery roads and bad weather. Filter by road number, effect, time or a point with radius." + NB,
    inputSchema: z.object({
      roads: z.array(z.string()).optional().describe("Road numbers such as 'E16', 'Rv7', 'Fv55'."),
      effects: z.array(z.enum(EFFECTS)).optional().describe("Only these kinds of message."),
      at: z.string().optional().describe("ISO 8601 time. Defaults to now."),
      near: z
        .object({ lat: z.number(), lon: z.number(), radiusKm: z.number().positive().max(200).optional() })
        .optional()
        .describe("Only messages near this WGS84 point. Default radius 25 km."),
      limit: z.number().int().positive().max(100).optional(),
    }),
  },
  trip_check: {
    description:
      "Check a planned car trip in Norway. Give the roads the route uses (e.g. ['E18','Rv7','E16']) and the travel window. Returns a verdict, the status of mountain passes on those roads, and the messages that overlap the window. Work out the roads from the route first." + NB,
    inputSchema: z.object({
      roads: z.array(z.string()).min(1).describe("Road numbers along the route, such as 'E6', 'Rv7', 'Fv55'."),
      departure: z.string().optional().describe("ISO 8601 departure time. Defaults to now."),
      arrival: z.string().optional().describe("ISO 8601 arrival time. Defaults to departure + 8 hours."),
    }),
  },
  tunnel_status: {
    description:
      "Status of Norwegian road tunnels that Statens vegvesen lists on its traffic page (about 40, such as Oslofjordtunnelen on E134): open, closed, closed at times or convoy. Leave tunnel empty for all, closures first. Filter by road numbers to check a route." + NB,
    inputSchema: z.object({
      tunnel: z.string().optional().describe("Tunnel name, e.g. 'Oslofjordtunnelen'. Part of the name works."),
      roads: z.array(z.string()).optional().describe("Only tunnels on these roads, such as 'E134', 'E16'."),
    }),
  },
  pass_changes: {
    description:
      "What changed for Norwegian mountain passes since your last check: a pass that closed, reopened, went to convoy driving (kolonnekjøring), or got new messages. Call it once without `since` to get a cursor. Later, call it with that cursor to get only the passes that changed, plus a new cursor. Good for watching passes on a planned trip." + NB,
    inputSchema: z.object({
      since: z.string().optional().describe("The cursor from your last pass_changes call. Leave empty on the first call."),
      passes: z.array(z.string()).optional().describe("Only watch these passes, by name or id, e.g. ['Hemsedalsfjellet', 'haukelifjell']. Leave empty for all."),
    }),
  },
} as const;
