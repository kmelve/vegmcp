// What the winter driving guide (layouts/Winter.astro) adds that Statens vegvesen's own pages don't
// put together, all worked out from data the site already has:
// - This winter on the passes: how often each pass has closed or had convoy driving since our log
//   began (11 December 2026), how long a closing usually lasted, and at what time of day closings
//   began, from the state_periods view of the history log. Closings from evening to the next
//   morning are counted apart, as night closings, so a pass that closes every night doesn't top the list.
// - Daylight today at four passes from south to north, from the sun's position (lib/sun.ts).
// - Fast charger to fast charger over the busiest passes: the nearest NOBIL fast charger at each end
//   of the measured stretch plus the road length over it, and the rated range that leaves a margin
//   at NAF's average winter range loss.
import { db, withSlugs } from "./roads";
import { sunElevation } from "./sun";
import { climbFor, hasClimb } from "./profile";
import { fastChargersNear } from "../../../agent/lib/nobil";
import { CHARGER_RADIUS_KM } from "./chargers";
import { FOOTER_PASSES } from "../content/footer";

const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL && process.env.VEGMCP_REVIEW_LIVE !== "1"; // REVIEW BRANCH ONLY
const TTL_MS = 60 * 60_000;
const TIMEOUT_MS = 2500;
const TZ = "Europe/Oslo";

// --- This winter on the passes ---------------------------------------------------------------

export interface PassWinter {
  name: string;
  slug: string;
  /** Closings (closed or closed in periods) that began while we were logging. */
  closings: number;
  /** Median length of the closings that have ended, in hours; null with none ended. */
  closedHours: number | null;
  /** Spells of convoy driving that began while we were logging. */
  convoys: number;
  convoyHours: number | null;
}
/** When closings began, in Oslo time: night 0–6, morning 6–12, afternoon 12–18, evening 18–24. */
export type DayPart = "night" | "morning" | "afternoon" | "evening";
/** Passes that closed in the evening and opened the next morning at least MIN_NIGHTS times, most first. */
export interface NightPass { name: string; slug: string }
export interface WinterRecord { passes: PassWinter[]; nights: NightPass[]; parts: Record<DayPart, number>; since: string; total: number }

/** How many night closings make a pass one that closes at night. */
export const MIN_NIGHTS = 3;

/** How many passes the table shows, the ones with the most closings and convoy spells first. */
export const RECORD_SHOWN = 8;

export const partOf = (hour: number): DayPart => (hour < 6 ? "night" : hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening");

/** The busiest passes first: most closings, then most convoy spells; passes with neither left out. */
export function rankPasses(rows: PassWinter[], shown = RECORD_SHOWN): PassWinter[] {
  return rows
    .filter((r) => r.closings + r.convoys > 0)
    .sort((a, b) => b.closings - a.closings || b.convoys - a.convoys || a.name.localeCompare(b.name, "nb"))
    .slice(0, shown);
}

/** Hours rounded so a short closing still reads as something: halves under 3 hours, whole hours above. */
export const roundHours = (h: number) => (h < 3 ? Math.max(0.5, Math.round(h * 2) / 2) : Math.round(h));

let recordCache: { at: number; record: WinterRecord } | null = null;

function fixtureRecord(): WinterRecord {
  return {
    passes: [
      { name: "Testfjellet med et veldig langt navn for layoutsjekken", slug: "haukelifjell", closings: 12, closedHours: 2.5, convoys: 30, convoyHours: 4 },
      { name: "Dovrefjell", slug: "dovrefjell", closings: 3, closedHours: 1, convoys: 9, convoyHours: 2.5 },
      { name: "Saltfjellet", slug: "saltfjellet", closings: 0, closedHours: null, convoys: 4, convoyHours: 11 },
    ],
    nights: [{ name: "Valdresflye", slug: "valdresflye" }, { name: "Gardli - Bygdin", slug: "gardli-bygdin" }],
    parts: { night: 9, morning: 5, afternoon: 3, evening: 7 },
    since: "2026-12-11T00:00:00.000Z",
    total: 24,
  };
}

/** This winter on the passes, kept for an hour in this function instance. Null when the log can't be read. */
export async function winterRecord(): Promise<WinterRecord | null> {
  if (FIXTURES) return fixtureRecord();
  if (recordCache && Date.now() - recordCache.at < TTL_MS) return recordCache.record;
  const s = db();
  if (!s) return null;
  try {
    // A closing that began in the evening and ended the next morning, 8 to 16 hours later, reads as a
    // night closing (many passes close every night in winter); it is counted apart, not as a closing.
    const NIGHT = `(state in ('closed', 'intermittent_closures') and ended_at is not null
      and extract(hour from started_at at time zone '${TZ}') >= 16
      and extract(hour from ended_at at time zone '${TZ}') between 5 and 10
      and duration between interval '8 hours' and interval '16 hours')`;
    const CLOSING = `(state in ('closed', 'intermittent_closures') and not ${NIGHT})`;
    const perPass = s.unsafe<{ name: string; road: string; closings: string | number; closed_h: string | number | null; convoys: string | number; convoy_h: string | number | null; nights: string | number }[]>(
      `select name, road,
              count(*) filter (where ${CLOSING}) as closings,
              percentile_cont(0.5) within group (order by extract(epoch from duration) / 3600)
                filter (where ${CLOSING} and ended_at is not null) as closed_h,
              count(*) filter (where state = 'convoy') as convoys,
              percentile_cont(0.5) within group (order by extract(epoch from duration) / 3600)
                filter (where state = 'convoy' and ended_at is not null) as convoy_h,
              count(*) filter (where ${NIGHT}) as nights
         from state_periods
        where kind = 'pass' and start_known
        group by name, road`,
    );
    const byPart = s.unsafe<{ hour: string | number; n: string | number }[]>(
      `select extract(hour from started_at at time zone '${TZ}') as hour, count(*) as n
         from state_periods
        where kind = 'pass' and start_known and ${CLOSING}
        group by 1`,
    );
    const since = s.unsafe<{ since: Date | null }[]>(`select min(at) as since from road_events where kind = 'pass'`);
    const all = Promise.all([perPass, byPart, since]);
    all.catch(() => {});
    // The page doesn't wait long: without an answer in time it leaves the section out.
    const got = await Promise.race([all, new Promise<null>((r) => setTimeout(() => r(null), TIMEOUT_MS))]);
    if (!got) return null;
    const [passRows, partRows, sinceRows] = got;
    const num = (v: string | number | null) => (v == null ? null : Number(v));
    const slugged = withSlugs(passRows);
    const nights = slugged
      .filter((r) => Number(r.nights) >= MIN_NIGHTS)
      .sort((a, b) => Number(b.nights) - Number(a.nights) || a.name.localeCompare(b.name, "nb"))
      .map((r) => ({ name: r.name, slug: r.slug }));
    const passes = rankPasses(
      slugged.map((r) => ({
        name: r.name,
        slug: r.slug,
        closings: Number(r.closings),
        closedHours: num(r.closed_h) == null ? null : roundHours(num(r.closed_h)!),
        convoys: Number(r.convoys),
        convoyHours: num(r.convoy_h) == null ? null : roundHours(num(r.convoy_h)!),
      })),
    );
    const parts: Record<DayPart, number> = { night: 0, morning: 0, afternoon: 0, evening: 0 };
    for (const r of partRows) parts[partOf(Number(r.hour))] += Number(r.n);
    const total = Object.values(parts).reduce((a, b) => a + b, 0);
    const first = sinceRows[0]?.since;
    if (!first || !passes.length) return null;
    const record = { passes, nights, parts, since: new Date(first).toISOString(), total };
    recordCache = { at: Date.now(), record };
    return record;
  } catch (err) {
    console.error("winter guide: couldn't read state_periods", err instanceof Error ? err.message : err);
    return null;
  }
}

/** The part of the day most closings began in, when it holds clearly more than the others (a third or more). */
export function busiestPart(parts: Record<DayPart, number>): DayPart | null {
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  if (total < 8) return null;
  const [part, n] = (Object.entries(parts) as [DayPart, number][]).sort((a, b) => b[1] - a[1])[0];
  return n / total >= 1 / 3 ? part : null;
}

// --- Daylight ----------------------------------------------------------------------------------

export interface Place { name: string; slug: string; lat: number; lon: number }
/** Four passes from south to north, with the points agent/lib/passes.ts gives them. */
export const DAYLIGHT_PLACES: Place[] = [
  { name: "Haukelifjell", slug: "haukelifjell", lat: 59.81, lon: 7.2 },
  { name: "Dovrefjell", slug: "dovrefjell", lat: 62.27, lon: 9.57 },
  { name: "Saltfjellet", slug: "saltfjellet", lat: 66.55, lon: 15.32 },
  { name: "Kvænangsfjellet", slug: "kvaenangsfjellet", lat: 69.95, lon: 21.45 },
];

export interface Daylight {
  /** Sunrise and sunset as HH:MM in Oslo time; null when the sun doesn't rise (polar night). */
  rise: string | null;
  set: string | null;
  /** Minutes with the sun up, and minutes with at least civil twilight (light enough to see the road without headlights). */
  sunMinutes: number;
  lightMinutes: number;
}

const hhmm = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });

/** Oslo's midnight on the day of `at`, as a Date. */
export function osloMidnight(at: Date): Date {
  const day = at.toLocaleDateString("en-CA", { timeZone: TZ }); // YYYY-MM-DD
  const guess = new Date(`${day}T00:00:00Z`);
  const offsetH = Number(guess.toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: TZ })) % 24;
  return new Date(guess.getTime() - offsetH * 3_600_000);
}

/** Daylight at a place on the day of `at`, by the minute. The sun counts as up from 0.833° below the horizon, as almanacs count it. */
export function daylight(lat: number, lon: number, at: Date): Daylight {
  const start = osloMidnight(at).getTime();
  let rise: Date | null = null, set: Date | null = null, sunMinutes = 0, lightMinutes = 0;
  let prevUp = false;
  for (let m = 0; m < 24 * 60; m++) {
    const t = new Date(start + m * 60_000);
    const e = sunElevation(lat, lon, t);
    const up = e > -0.833;
    if (up) sunMinutes++;
    if (e > -6) lightMinutes++;
    if (up && !prevUp && m > 0) rise = t;
    if (!up && prevUp) set = t;
    prevUp = up;
  }
  return { rise: rise ? hhmm(rise) : null, set: set ? hhmm(set) : null, sunMinutes, lightMinutes };
}

// --- Fast charger to fast charger --------------------------------------------------------------

/** NAF's winter test 2026: the cars went 38 % shorter than their WLTP range on average. */
export const WINTER_LOSS = 0.38;
/** Arrive with a fifth of the battery left, since a charger can be busy or out of order. */
export const MARGIN = 0.2;

export interface Gap {
  name: string;
  slug: string;
  /** Straight-line km from each end of the pass to its nearest fast charger. */
  toCharger: [number, number];
  /** Road length over the pass. */
  passKm: number;
  /** The whole stretch from charger to charger, rounded to 5 km. */
  km: number;
  /** The rated (WLTP) range that covers it at the average winter loss with the margin left, rounded up to 10 km. */
  wltp: number;
}

export const gapKm = (toCharger: [number, number], passKm: number) => Math.round((toCharger[0] + passKm + toCharger[1]) / 5) * 5;
export const wltpFor = (km: number) => Math.ceil(km / (1 - WINTER_LOSS) / (1 - MARGIN) / 10) * 10;

let gapCache: { at: number; gaps: Gap[] } | null = null;

/** Charger to charger over the featured passes, kept for an hour. Passes without a measured stretch or a charger at each end are left out. */
export async function chargerGaps(): Promise<Gap[]> {
  if (FIXTURES) {
    const toCharger: [number, number] = [6.4, 31.2];
    const km = gapKm(toCharger, 87.5);
    return [{ name: "Testfjellet med et veldig langt navn for layoutsjekken", slug: "haukelifjell", toCharger, passKm: 87.5, km, wltp: wltpFor(km) }];
  }
  if (gapCache && Date.now() - gapCache.at < TTL_MS) return gapCache.gaps;
  const found = await Promise.all(
    FOOTER_PASSES.map(async (p): Promise<Gap | null> => {
      const climb = await climbFor(p.name);
      if (!hasClimb(climb)) return null;
      const { start, end, lengthKm } = climb.profile;
      const [a, b] = await Promise.all([start, end].map((pt) => fastChargersNear(pt, CHARGER_RADIUS_KM, 1)));
      if (!a?.[0] || !b?.[0]) return null;
      const toCharger: [number, number] = [a[0].km, b[0].km];
      const km = gapKm(toCharger, lengthKm);
      return { name: p.name, slug: p.slug, toCharger, passKm: lengthKm, km, wltp: wltpFor(km) };
    }),
  );
  const gaps = found.filter((g): g is Gap => !!g).sort((x, y) => y.km - x.km);
  if (gaps.length) gapCache = { at: Date.now(), gaps };
  return gaps;
}
