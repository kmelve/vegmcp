// The "when to cross" section on a pass page: the same crossing_window tool an assistant calls
// (lib/live.ts), so the page and the assistants show the same windows.
// The hero can show any hour of it: ?ved= (nb) or ?at= (en) with an ISO time picks the hour.

import { keepPart, lastPart } from "../../../agent/lib/last-good";
import { callTool, callToolPatiently } from "./live";
import { slugify } from "./slug";
import { skyOf, type Weather } from "./weather";

export type Level = 0 | 1 | 2;
export type Light = "day" | "twilight" | "night";

export interface CrossHour {
  time: string;
  light: Light;
  windMs: number | null;
  gustMs: number | null;
  tempC: number | null;
  snowMm: number;
  rainMm: number;
  symbol: string | null;
  level: Level;
  factors: string[];
}

export interface CrossPick {
  leave: string;
  leaveFrom: string;
  leaveTo: string;
  onTopFrom: string;
  onTopTo: string;
  level: Level;
  worst: { light: Light; windMs: number | null; gustMs: number | null; snowMm: number; tempC: number | null };
  factors: string[];
  confidence: "high" | "medium";
}

export interface CrossDay {
  date: string;
  best: Level;
  worst: Level;
  windMaxMs: number | null;
  snowMm: number;
  tempMinC: number | null;
  tempMaxC: number | null;
  confidence: "high" | "medium" | "low";
}

export interface Crossing {
  best: CrossPick[];
  avoid: { from: string; to: string; factors: string[] }[];
  hours: CrossHour[];
  outlook: CrossDay[];
  minutesOver: number;
  /** The pass's status the hours were ranked with: a pass that has closed since needs new windows. */
  state?: string;
  /** Set when the live call failed and these are the last windows we fetched: when that was. */
  keptFrom?: string;
}

const TIMEOUT_MS = 5000;

/** The windows out of a crossing_window answer. Null if it has no weather. */
export function crossingFrom(data: unknown): Crossing | null {
  const d = data as { weatherAvailable?: unknown; hours?: unknown; best?: unknown; avoid?: Crossing["avoid"]; outlook?: CrossDay[]; window?: { minutesOver?: number }; pass?: { state?: unknown } } | null;
  if (!d || d.weatherAvailable !== true || !Array.isArray(d.hours) || !Array.isArray(d.best)) return null;
  return { best: d.best, avoid: d.avoid ?? [], hours: d.hours, outlook: d.outlook ?? [], minutesOver: d.window?.minutesOver ?? 45, ...(typeof d.pass?.state === "string" ? { state: d.pass.state } : {}) };
}

const HOUR_MS = 3_600_000;

/** Windows fetched earlier, with everything that is over now taken out. Null when no hour is left. */
export function ageCrossing(c: Crossing, fetchedAt: number, now = Date.now()): Crossing | null {
  const ahead = (iso: string) => Date.parse(iso) > now;
  const hours = c.hours.filter((h) => Date.parse(h.time) + HOUR_MS > now);
  if (!hours.length) return null;
  const first = Date.parse(hours[0].time);
  const today = new Date(now).toLocaleDateString("sv-SE", { timeZone: "Europe/Oslo" });
  return {
    ...c,
    hours,
    // A window counts while its best time to leave is in an hour we still show.
    best: c.best.filter((p) => ahead(p.leaveTo) && Date.parse(p.leave) >= first),
    avoid: c.avoid.filter((a) => ahead(a.to)),
    outlook: c.outlook.filter((d) => d.date >= today),
    keptFrom: new Date(fetchedAt).toISOString(),
  };
}

/**
 * Kept windows only hold while the pass has the status they were ranked with: windows from when it
 * was open must not read as good times to cross a pass that has closed, or whose status we don't know.
 */
export const stillHolds = (c: Crossing | null, state: string | undefined): Crossing | null => (c?.keptFrom && (!state || c.state !== state) ? null : c);

/**
 * The windows for a pass, or null when the tool or MET doesn't answer in time. With useKept, the
 * last ones we fetched instead, up to 6 hours old, with past hours taken out and keptFrom set: only
 * for a page that says so and checks them against the status now (stillHolds).
 */
export async function loadCrossing(name: string, useKept = false, timeoutMs = TIMEOUT_MS): Promise<Crossing | null> {
  const id = slugify(name);
  let read: ReturnType<typeof lastPart<Crossing>> | undefined;
  const last = () => (read ??= lastPart<Crossing>("crossing", id));
  const live = crossingFrom(
    useKept
      ? await callToolPatiently("crossing_window", { pass: name }, timeoutMs, async () => !!(await last()))
      : await callTool("crossing_window", { pass: name }, timeoutMs),
  );
  if (live) {
    keepPart("crossing", id, live);
    return live;
  }
  if (!useKept) return null;
  const kept = await last();
  if (!kept || !Array.isArray(kept.data.hours) || !Array.isArray(kept.data.best) || !Array.isArray(kept.data.avoid) || !Array.isArray(kept.data.outlook)) return null;
  return ageCrossing(kept.data, kept.fetchedAt);
}

/** The hour that `at` falls in, if the forecast has it. */
export function hourAt(c: Crossing | null, at: string | null): CrossHour | null {
  if (!c || !at) return null;
  const t = Date.parse(at);
  if (!Number.isFinite(t)) return null;
  return c.hours.find((h) => Date.parse(h.time) <= t && t < Date.parse(h.time) + 3_600_000) ?? null;
}

/** One forecast hour as the hero's weather. */
export function weatherOfHour(h: CrossHour): Weather {
  const symbol = h.symbol ?? (h.snowMm > 0 ? "snow" : h.rainMm > 0 ? "rain" : "cloudy");
  return {
    sky: skyOf(symbol),
    dark: h.light === "night",
    thunder: symbol.includes("thunder"),
    tempC: h.tempC,
    windMs: h.windMs,
    precipMm: h.snowMm + h.rainMm,
    symbol,
    at: h.time,
  };
}

/** The query parameter that picks the hero's hour, per language. */
export const AT_PARAM = { nb: "ved", en: "at", pl: "godz", lt: "val" } as const;

/** The start of the hour, as the link to it carries it: short, and one cached page per hour. */
export const hourKey = (iso: string) => new Date(Math.floor(Date.parse(iso) / 3_600_000) * 3_600_000).toISOString().replace(":00.000Z", "Z");

// Made-up windows for the layout check (VEGMCP_WEB_FIXTURES=1 and no DATABASE_URL), with every
// factor and a long avoid line, so the section is checked at its widest.
const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL;

export function fixtureCrossing(now = Date.now()): Crossing {
  const start = Math.floor(now / 3_600_000) * 3_600_000;
  const iso = (h: number) => new Date(start + h * 3_600_000).toISOString();
  const hours: CrossHour[] = Array.from({ length: 48 }, (_, i) => {
    const storm = i >= 14 && i < 24;
    const hourOslo = Number(new Date(start + i * 3_600_000).toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Oslo" }));
    const light: Light = hourOslo >= 10 && hourOslo < 15 ? "day" : hourOslo === 9 || hourOslo === 15 ? "twilight" : "night";
    const level: Level = storm ? 2 : light === "day" ? 0 : 1;
    return { time: iso(i), light, windMs: storm ? 17 : 5, gustMs: storm ? 26 : 8, tempC: storm ? -5 : -9, snowMm: storm ? 2.4 : 0, rainMm: 0, symbol: storm ? "heavysnow" : light === "night" ? "partlycloudy_night" : "partlycloudy_day", level, factors: storm ? ["wind", "gust", "snow", "drift", "dark"] : light === "day" ? [] : ["dark"] };
  });
  const pick = (h: number, from: number, to: number, level: Level, factors: string[]): CrossPick => ({
    leave: iso(h), leaveFrom: iso(from), leaveTo: iso(to), onTopFrom: iso(h), onTopTo: new Date(start + h * 3_600_000 + 45 * 60_000).toISOString(),
    level, worst: { light: level === 0 ? "day" : "twilight", windMs: level === 0 ? 5 : 11, gustMs: level === 0 ? 8 : 18, snowMm: level === 0 ? 0 : 0.8, tempC: -9 }, factors, confidence: h < 24 ? "high" : "medium",
  });
  const days = Array.from({ length: 7 }, (_, i) => ({
    date: new Date(start + i * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Oslo" }),
    best: (i === 1 ? 2 : i % 3 === 0 ? 0 : 1) as Level, worst: (i === 1 ? 2 : 1) as Level, windMaxMs: i === 1 ? 19 : 7, snowMm: i === 1 ? 31 : 2.3, tempMinC: -14, tempMaxC: -3,
    confidence: (i === 0 ? "high" : i === 1 ? "medium" : "low") as CrossDay["confidence"],
  }));
  return {
    best: [pick(3, 2, 5, 0, []), pick(27, 26, 28, 0, []), pick(25, 24, 25, 1, ["twilight", "wind", "gust", "snow", "drift", "risk", "periodic"])],
    avoid: [{ from: iso(14), to: iso(24), factors: ["wind", "gust", "snow", "drift", "dark", "risk", "convoy"] }],
    hours,
    outlook: days,
    minutesOver: 45,
  };
}

/** loadCrossing, or the made-up windows when the pages run on fixtures. */
export async function crossingFor(name: string, useKept = false): Promise<Crossing | null> {
  // With fixtures, Valdresflye shows windows from an earlier fetch, so the layout check covers that line.
  if (FIXTURES) return useKept && /valdresfly/i.test(name) ? ageCrossing(fixtureCrossing(Date.now() - 2 * HOUR_MS), Date.now() - 2 * HOUR_MS) : fixtureCrossing();
  return loadCrossing(name, useKept);
}
