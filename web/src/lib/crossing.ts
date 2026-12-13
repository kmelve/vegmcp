// The "when to cross" section on a pass page: the same crossing_window call an assistant makes,
// against this deployment's own /mcp, so the page and the assistants show the same windows.
// The hero can show any hour of it: ?ved= (nb) or ?at= (en) with an ISO time picks the hour.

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
}

const TIMEOUT_MS = 5000;

/** The windows out of an MCP tools/call answer (JSON or a one-event stream). Null if it isn't one or has no weather. */
export function parseCrossing(body: string): Crossing | null {
  try {
    const line = body.split("\n").find((l) => l.startsWith("data:"));
    const msg = JSON.parse(line ? line.slice(5) : body);
    const res = msg?.result;
    if (!res || res.isError) return null;
    const d = res.structuredContent;
    if (!d || d.weatherAvailable !== true || !Array.isArray(d.hours) || !Array.isArray(d.best)) return null;
    return { best: d.best, avoid: d.avoid ?? [], hours: d.hours, outlook: d.outlook ?? [], minutesOver: d.window?.minutesOver ?? 45 };
  } catch {
    return null;
  }
}

/** The windows for a pass, or null when /mcp or MET doesn't answer in time. The page then leaves the section out. */
export async function loadCrossing(origin: URL, name: string, timeoutMs = TIMEOUT_MS): Promise<Crossing | null> {
  try {
    const r = await fetch(new URL("/mcp", origin), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "user-agent": "vegmcp-web (road page)" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "crossing_window", arguments: { pass: name } } }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return null;
    return parseCrossing(await r.text());
  } catch {
    return null;
  }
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
export async function crossingFor(origin: URL, name: string): Promise<Crossing | null> {
  return FIXTURES ? fixtureCrossing() : loadCrossing(origin, name);
}
