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
      "Current status of Norwegian mountain passes from Statens vegvesen: open, caution, convoy driving (kolonnekjøring), closed for short periods, closed, or closed for winter. Where Statens vegvesen publishes it, also the highest chance of closure or convoy driving over the next hours (percent) and a separate status for heavy vehicles. When Statens vegvesen has planned a closure or convoy hours for a pass in its DATEX traffic messages within the next 12 hours, nextClosure says when it starts and ends, and the summary says it too. Only planned closures can be named ahead of time; closures for weather come at short notice, so use crossing_window for the forecast. A pass whose only source is too old to use comes back with state unknown: say its status is unknown, not that it is open or doesn't exist. Asked about one pass that is closed, in convoy or closed at times, it also gives `cause`, read from the message text (vehicle: stopped or being recovered; accident, weather, slide, roadworks, planned, other, or unknown when the text gives none), `causeOthers` when the message names more, and `reopening`: Statens vegvesen's own Norwegian line about opening or the next assessment, when there is one. Quote that line; don't promise when a pass opens. Leave pass empty to get every tracked pass, problems first." + NB,
    inputSchema: z.object({
      pass: name.optional().describe("Pass name or id, e.g. 'Hardangervidda', 'haukelifjell', 'Sognefjellet'."),
      at: time.optional().describe("ISO 8601 time to check instead of now. Only messages already published are known."),
    }),
  },
  road_messages: {
    description:
      "Traffic messages (trafikkmeldinger) from Statens vegvesen for Norwegian roads: closures, convoy driving, roadworks, slides, accidents, slippery roads and bad weather. Filter by road number, effect, time or a point with radius. `messages` holds what is in force at the time asked; `upcoming` holds planned messages that start within the next 12 hours, such as a tunnel's night closure, with startsAt, endsAt and a line for chat." + NB,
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
      "Check a planned car trip in Norway, or ask which way over the mountains to take today. Give from and to (places), the roads the trip uses (e.g. ['E18','Rv7','E16']), or both; at least one of the two is needed. Between Oslo and Bergen, Trondheim, Haugesund or Karmøy, and between Bergen and Sogndal, from and to are enough: `ways` ranks every way over the mountains, best first: open roads before those with convoy driving or closures, and among them the lowest risk of a closure and of convoy driving by Statens vegvesen's numbers, `pick` names the best one, or is null when none stands out, and `pickLine` says it in a sentence. The order is not by driving time, and the risk covers only the next 6 hours, so a later departure gets the status now and no pick. Say both to the user, and never call a road safe. Between other towns, from and to keep only what lies between them. With roads only, the check covers those road numbers in all of Norway; scopeNote says what was covered. Returns a verdict, the mountain passes and tunnels, and the messages that overlap the travel window. Off-ramps and animal warnings are listed in messages but not counted in the verdict. A planned closure that starts during the trip, on a pass or in a tunnel, comes back as closesDuringTrip and is named in the verdict. When a source is down, notChecked lists the tunnels or passes the check couldn't see and the verdict says so: tell the user those are unknown, not clear." + NB,
    inputSchema: z.object({
      from: name.optional().describe("Where the trip starts, such as 'Oslo'. Give it together with to. Known: Oslo, Bergen, Trondheim, Haugesund, Karmøy, Sogndal, Stavanger, Kristiansand, Lillehammer, Ålesund, Bodø, Tromsø, Alta. For other places, give roads."),
      to: name.optional().describe("Where the trip ends, from the same places."),
      roads: roads.optional().describe("Road numbers along the route, such as 'E6', 'Rv7', 'Fv55'. Needed when from and to are left out or aren't known places."),
      departure: time.optional().describe("ISO 8601 departure time. Defaults to now."),
      arrival: time.optional().describe("ISO 8601 arrival time. Defaults to departure + 8 hours."),
    }),
  },
  tunnel_status: {
    description:
      "Status of Norwegian road tunnels that Statens vegvesen lists on its traffic page (about 40, such as Oslofjordtunnelen on E134): open, closed, closed at times or convoy. A closure in force in Statens vegvesen's DATEX traffic messages, such as a night closure for roadworks, closes a tunnel here too, and nextClosure says when one starts within 12 hours, in the summary too. When vegvesen.no's own list gives a different closing time than DATEX, timeCheck says so. When that list is hours out of date, statusUnknown is true: a tunnel DATEX names no closure for reads unknown, not open. Leave tunnel empty for all, closures first. Filter by road numbers to check a route." + NB,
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
  crossing_window: {
    description:
      "When to cross a Norwegian mountain pass: ranks departure times over the next 48 hours by the worst hour you'd spend on the high part (wind, gusts, snow, drifting snow, daylight) from MET Norway's forecast at points along the pass, together with Statens vegvesen's own closure and convoy risk. Returns the best three times to leave, times to avoid, an hour-by-hour strip, a 7-day outlook marked less certain further out, other passes for the same trip, a link to the pass's webcams, and a cursor: pass it back as `since` later to see what changed. It ranks times; it does not say a crossing is safe. The `text` field is written for chat: show it as it is. Times are in Oslo time.",
    inputSchema: z.object({
      pass: name.describe("Pass name or id, e.g. 'Strynefjellet', 'hardangervidda'."),
      leave_after: time.optional().describe("Earliest departure, ISO 8601. Defaults to now."),
      leave_before: time.optional().describe("Latest departure, ISO 8601. Defaults to 24 hours after leave_after, at most 48 hours from now."),
      minutes_to_pass: z.number().int().min(0).max(600).optional().describe("Driving time from the start to the high part, in minutes. Default 0: the times are for reaching the pass."),
      minutes_over: z.number().int().min(10).max(180).optional().describe("Time on the high part, in minutes. Default 45."),
      daylight: z.enum(["required", "preferred", "ignore"]).optional().describe("required: only crossings in daylight or twilight. preferred (default): dark counts against a time. ignore: light doesn't matter."),
      since: z.string().max(2_000).optional().describe("The cursor from your last crossing_window call for this pass, to get what changed since."),
    }),
  },
  heavy_vehicles: {
    description:
      "Winter rules in Norway for trucks, buses and other vehicles over 3,500 kg: snow chains (when to carry them and how many), tread depth and winter tyre dates, fines for missing chains, driving in a convoy (kolonnekjøring), the road lists, and the traffic phone. Each rule links the Statens vegvesen page it comes from, and the answer links Statens vegvesen's Trucker's guide in the reader's language. Give a pass to also get its status for heavy vehicles and, from NVDB (Statens vegvesen's road database), the road's weight class, longest vehicle allowed and the lowest tunnel or bridge height. Rules come in English, Norwegian, Polish or Lithuanian. Always give the user the source links; the road lists, not this answer, are the regulation. The `text` field is written for chat." + NB,
    inputSchema: z.object({
      pass: name.optional().describe("Pass name or id, e.g. 'Strynefjellet', 'haukelifjell'. Leave empty for the rules only."),
      language: z.enum(["en", "nb", "pl", "lt"]).optional().describe("Language for the rules: en (default), nb (Norwegian), pl (Polish), lt (Lithuanian). For other languages, use en and translate, keeping the source links."),
    }),
  },
  pass_profile: {
    description:
      "How steep and winding the road over a Norwegian mountain pass is, measured on the road's own line with heights from NVDB (Statens vegvesen's road database): the highest and lowest point, the climb to the top from each end with its average grade and steepest 500 m, the number of hairpin bends, how much longer the road is than a straight line, and an altitude profile. Where we know passes that stand in for each other on the same trip, also names a gentler one. Grades are averaged over 500 m, so short ramps can be steeper. Give the user the source link. The `text` field is written for chat." + NB,
    inputSchema: z.object({
      pass: name.describe("Pass name or id, e.g. 'Strynefjellet', 'haukelifjell'."),
    }),
  },
} as const;

// What MCP clients and app directories show for each tool: a human title and the MCP tool
// annotations. Every tool only reads public road data from Statens vegvesen and changes
// nothing, so all are read-only, not destructive and safe to repeat. openWorldHint is false:
// the tools only reach fixed sources (Statens vegvesen's road status and, for
// crossing_window, MET Norway's forecast; for heavy_vehicles and pass_profile, NVDB), not the open web or arbitrary addresses. report_problem gets its own in agent/lib/monitoring.ts.
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
export const TOOL_META: Record<keyof typeof TOOLS, { title: string; annotations: typeof READ_ONLY & { title: string } }> = {
  list_mountain_passes: { title: "List mountain passes", annotations: { ...READ_ONLY, title: "List mountain passes" } },
  mountain_pass_status: { title: "Mountain pass status", annotations: { ...READ_ONLY, title: "Mountain pass status" } },
  road_messages: { title: "Traffic messages", annotations: { ...READ_ONLY, title: "Traffic messages" } },
  trip_check: { title: "Check a trip", annotations: { ...READ_ONLY, title: "Check a trip" } },
  tunnel_status: { title: "Tunnel status", annotations: { ...READ_ONLY, title: "Tunnel status" } },
  pass_changes: { title: "Mountain pass changes", annotations: { ...READ_ONLY, title: "Mountain pass changes" } },
  crossing_window: { title: "When to cross a pass", annotations: { ...READ_ONLY, title: "When to cross a pass" } },
  heavy_vehicles: { title: "Rules for heavy vehicles", annotations: { ...READ_ONLY, title: "Rules for heavy vehicles" } },
  pass_profile: { title: "How steep and winding a pass is", annotations: { ...READ_ONLY, title: "How steep and winding a pass is" } },
};
