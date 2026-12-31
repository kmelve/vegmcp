// Everything a pass or tunnel page (pages/*/[slug].astro) shows, loaded before the page starts,
// so the page can choose its own cache time: Astro sends no header set after an await in a layout
// (test/cache-header.test.ts), and by then we wouldn't know yet whether a part had failed.
import type { Lang } from "../content/langs";
import { loadItem, type LiveItem } from "./board";
import { chargersFor, type ChargerSearch } from "./chargers";
import { crossingFor, stillHolds, type Crossing } from "./crossing";
import { heavyFor, type PassHeavy } from "./heavy";
import { timeShare, trackRecord, type TimeShare, type TrackRow } from "./odds";
import { climbFor, hasClimb, type ClimbResult } from "./profile";
import type { Kind, RoadEvent, RoadItem } from "./roads";
import { loadWeather, type Weather } from "./weather";

const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL;

export interface RoadPageData {
  live: LiveItem | null;
  weather: Weather | null;
  crossing: Crossing | null;
  heavy: PassHeavy | null;
  climb: ClimbResult | null;
  chargerSearch: ChargerSearch | null;
  share: TimeShare | null;
  track: TrackRow[];
  /** The Cache-Control header for a page with these parts. */
  cacheControl: string;
}

/** A page with every part in place: five minutes at the edge, then the old one while a new one is made. */
export const CACHE_WHOLE = "public, s-maxage=300, stale-while-revalidate=600";
/**
 * A page where a part couldn't be loaded. It used to get the same header, so one slow answer from
 * Statens vegvesen was served to everyone for up to 15 minutes. 20 seconds and no
 * stale-while-revalidate: the next visitor soon gets a new try, while a crawler asking for the same
 * page many times a second still runs the function three times a minute at most, which no-store wouldn't give.
 */
export const CACHE_HOLLOW = "public, s-maxage=20";

/**
 * The parts that failed, as opposed to those there is nothing to show for: a pass Statens
 * vegvesen gives no risk for, or NVDB has no line for, is a whole page. A forecast from an
 * earlier fetch counts as failed, so a new one is tried soon; the road's limits don't, since they
 * change a few times a year.
 */
export function failedParts(kind: Kind, d: Omit<RoadPageData, "cacheControl">, wants: { weather: boolean; chargers: boolean }): string[] {
  const out: string[] = [];
  if (!d.live) out.push("status");
  if (wants.weather && !d.weather) out.push("weather");
  if (kind !== "pass") return out;
  if (!d.crossing || d.crossing.keptFrom) out.push("crossing");
  if (!d.heavy?.road) out.push("heavy");
  if (!d.climb || (!hasClimb(d.climb) && d.climb.gap === "unavailable")) out.push("climb");
  if (wants.chargers && !d.chargerSearch) out.push("chargers");
  return out;
}

export const cacheFor = (failed: string[]) => (failed.length ? CACHE_HOLLOW : CACHE_WHOLE);

/** With fixtures, the pass with the longest name also gets a risk and a planned closure, so the layout check draws the answer at its longest. */
function fixtureLive(item: RoadItem): LiveItem | null {
  if (!FIXTURES || !/kvalsund/i.test(item.name)) return null;
  const at = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
  return { state: item.state, readAt: new Date().toISOString(), next: { effect: "closed", from: at(3), until: at(15) }, risk: { hours: 6, closure: 35, convoy: 60 } };
}

export async function loadRoadPage(kind: Kind, found: { item: RoadItem; events: RoadEvent[] }, lang: Lang): Promise<RoadPageData> {
  const { item } = found;
  const pass = kind === "pass";
  // The newest status we can get (the same call an assistant makes) and the weather where the item is.
  // The weather uses the place the log stored, so it doesn't wait on the status call, which can be slow
  // when Vegvesen's feed is. Each has a short timeout; without them the page shows the logged status and no weather.
  const stored = item.lat != null && item.lon != null ? { lat: item.lat, lon: item.lon } : null;
  // Pass pages also ask for the crossing windows (MET along the road plus Vegvesen's risk), in parallel.
  // Chargers wait for the climb profile, since it says where the pass starts and ends.
  const climbP: Promise<ClimbResult | null> = pass ? climbFor(item.name) : Promise.resolve(null);
  const [live, storedWeather, crossing, heavy, climb, chargerSearch, share, track] = await Promise.all([
    fixtureLive(item) ?? loadItem(kind, item.name, item.road),
    stored ? loadWeather(stored.lat, stored.lon) : null,
    pass ? crossingFor(item.name, true) : null,
    pass ? heavyFor(item.name, lang) : null,
    climbP,
    climbP.then((cl) => (pass ? chargersFor(item.name, item.road, item, hasClimb(cl) ? [cl.profile.start, cl.profile.end] : null) : null)),
    // Closure odds: the pass's share of logged time per state, and the track record over every pass (lib/odds.ts).
    pass ? timeShare(item.itemId) : null,
    pass ? trackRecord() : [],
  ]);
  const place = stored ?? (live?.lat != null && live.lon != null ? { lat: live.lat, lon: live.lon } : null);
  const weather = storedWeather ?? (!stored && place ? await loadWeather(place.lat, place.lon) : null);
  const parts = { live, weather, crossing: FIXTURES ? crossing : stillHolds(crossing, live?.state), heavy, climb, chargerSearch, share, track };
  // Without a key NOBIL is never asked, so its missing part isn't a failure to try again.
  const failed = failedParts(kind, parts, { weather: !!place, chargers: !!process.env.NOBIL_API_KEY });
  if (failed.length) console.warn(`road page ${kind}/${item.slug}: ${failed.join(", ")} missing, cached for 20 seconds only`);
  return { ...parts, cacheControl: cacheFor(failed) };
}
