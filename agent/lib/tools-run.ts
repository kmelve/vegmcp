// The tools' answers, run in this process: /mcp (app-server.ts) and the site's road pages
// (web/src/lib/live.ts) both call runTool, so a page shows exactly what an assistant gets.
// Before, the pages called this deployment's own /mcp over HTTP, so every page view a
// scraper made turned into several /mcp calls that the rate limit then refused.
import { cachedAnswer } from "./answer-cache";
import { PASSES } from "./passes";
import type { TOOLS } from "./schemas";
import { crossingWindow, heavyVehicles, listPasses, passChanges, passProfile, passStatus, roadMessages, tripCheck, tunnelStatus } from "./queries";

export type ToolName = keyof typeof TOOLS;
type Run = (input: any) => Promise<unknown>;

const norm = (s: string) => s.trim().toLowerCase().replace(/\s*[-–—]\s*/g, "-");

/** Adds lat/lon to each pass the map can place: the snapshot's own, else the curated point. */
export function withPositions<T>(result: T): T {
  const r = result as { passes?: Array<Record<string, unknown>> };
  if (!r || !Array.isArray(r.passes)) return result;
  for (const p of r.passes) {
    if (typeof p.lat === "number" && typeof p.lon === "number") continue;
    const name = norm(String(p.name ?? ""));
    const c =
      PASSES.find((c) => c.id === p.id) ??
      PASSES.find((c) => c.road === p.road && (norm(c.name) === name || c.keywords.includes(name)));
    if (c) Object.assign(p, { lat: c.point.lat, lon: c.point.lon });
  }
  return result;
}

export const RUN: Record<ToolName, Run> = {
  list_mountain_passes: () => listPasses(),
  mountain_pass_status: (i) => passStatus(i).then(withPositions),
  road_messages: (i) => roadMessages(i),
  trip_check: (i) => tripCheck(i).then(withPositions),
  pass_changes: (i) => passChanges(i),
  tunnel_status: (i) => tunnelStatus(i),
  crossing_window: (i) => crossingWindow(i),
  heavy_vehicles: (i) => heavyVehicles(i),
  pass_profile: (i) => passProfile(i),
};

/** A tool's answer (its structuredContent), from the short answer cache when the same call was just made. */
export function runTool(name: ToolName, input: Record<string, unknown>): Promise<unknown> {
  return cachedAnswer(name, input, () => RUN[name](input));
}
