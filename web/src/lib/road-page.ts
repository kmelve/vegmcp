// Everything a pass or tunnel page (pages/*/[slug].astro) shows, loaded before the page starts,
// so the page can choose its own cache time: Astro sends no header set after an await in a layout
// (test/cache-header.test.ts), and by then we wouldn't know yet whether a part had failed.
import type { Lang } from "../content/langs";
import { loadItemPatiently, type LiveItem } from "./board";
import { chargersFor, type ChargerSearch } from "./chargers";
import { closureLog, type ClosureLog } from "./closures";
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
  /** The log behind "why it's closed" (components/WhyClosed.astro). */
  closures: ClosureLog | null;
  /** The Cache-Control header for a page with these parts. */
  cacheControl: string;
}

/** A page with every part in place: five minutes at the edge, then the old one while a new one is made. */
export const CACHE_WHOLE = "public, s-maxage=300, stale-while-revalidate=600";
/**
 * A page where everything shows, but something on it goes out of date soon: a forecast from an
 * earlier fetch, "today" just before midnight, or "open" from an older read.
 */
export const CACHE_SHORT = "public, s-maxage=20";
/**
 * A page where a part couldn't be loaded is never stored: one slow answer from Statens vegvesen
 * used to be served to everyone for up to 15 minutes. What keeps this cheap when many ask at once
 * is that parts have earlier copies, and that the long wait is given up for a while once it fails (lib/live.ts).
 */
export const CACHE_NONE = "private, no-store";

type Parts = Omit<RoadPageData, "cacheControl">;

/**
 * The parts that failed, as opposed to those there is nothing to show for: a pass Statens
 * vegvesen gives no risk for, or NVDB has no line for, is a whole page. Without a place for the
 * item nobody can be asked for its weather or its limits, so those aren't failures either.
 */
export function failedParts(kind: Kind, d: Parts, wants: { place: boolean; chargers: boolean }): string[] {
  const out: string[] = [];
  if (!d.live) out.push("status");
  if (wants.place && !d.weather) out.push("weather");
  if (kind !== "pass") return out;
  if (wants.place && !d.crossing) out.push("crossing");
  if (wants.place && !d.heavy?.road) out.push("heavy");
  if (!d.climb || (!hasClimb(d.climb) && d.climb.gap === "unavailable")) out.push("climb");
  if (wants.chargers && !d.chargerSearch) out.push("chargers");
  // Closed for the winter, the page has no section about closures.
  if (!d.closures && d.live?.state !== "winter_closed") out.push("closures");
  return out;
}

/** How long CACHE_WHOLE can serve a page after it was made. */
const WHOLE_MS = 15 * 60_000;
/** A read older than this would be past the page's own limit for "now" (ANSWER_STALE_MS, 35 minutes) before the cache lets go of it. */
const OLD_READ_MS = 20 * 60_000;
const osloDay = (ms: number) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Oslo" });

export function cacheFor(failed: string[], d: { crossing?: { keptFrom?: string } | null; live?: { readAt?: string } | null }, now = Date.now()): string {
  if (failed.length) return CACHE_NONE;
  const oldRead = !!d.live?.readAt && now - Date.parse(d.live.readAt) > OLD_READ_MS;
  // The road's limits change a few times a year, so an earlier copy of those doesn't count.
  return d.crossing?.keptFrom || oldRead || osloDay(now) !== osloDay(now + WHOLE_MS) ? CACHE_SHORT : CACHE_WHOLE;
}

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
  const [live, storedWeather, crossing, heavy, climb, chargerSearch, share, track, closures] = await Promise.all([
    fixtureLive(item) ?? loadItemPatiently(kind, item.name, item.road),
    stored ? loadWeather(stored.lat, stored.lon) : null,
    pass ? crossingFor(item.name, true) : null,
    pass ? heavyFor(item.name, lang) : null,
    climbP,
    climbP.then((cl) => (pass ? chargersFor(item.name, item.road, item, hasClimb(cl) ? [cl.profile.start, cl.profile.end] : null) : null)),
    // Closure odds: the pass's share of logged time per state, and the track record over every pass (lib/odds.ts).
    pass ? timeShare(item.itemId) : null,
    pass ? trackRecord() : [],
    pass ? closureLog(item, found.events) : null,
  ]);
  const place = stored ?? (live?.lat != null && live.lon != null ? { lat: live.lat, lon: live.lon } : null);
  const weather = storedWeather ?? (!stored && place ? await loadWeather(place.lat, place.lon) : null);
  const parts = { live, weather, crossing: FIXTURES ? crossing : stillHolds(crossing, live?.state), heavy, climb, chargerSearch, share, track, closures };
  // Without a key NOBIL is never asked, so its missing part isn't a failure to try again.
  const failed = failedParts(kind, parts, { place: !!place, chargers: !!process.env.NOBIL_API_KEY });
  if (failed.length) console.warn(`road page ${kind}/${item.slug}: ${failed.join(", ")} missing, not cached`);
  return { ...parts, cacheControl: cacheFor(failed, parts) };
}
