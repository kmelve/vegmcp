// When to cross a mountain pass: rank departure times by the worst hour you'd spend on the high part.
//
// Pure: takes MET forecasts for a few points along the pass, the pass's status now and Statens
// vegvesen's 6-hour closure and convoy risk, and returns the best departures, the times to avoid,
// a 48-hour strip and a week's outlook. agent/lib/queries.ts fetches the data; this file only scores.
// The design is in the Claude Doc "Design: when to cross a mountain pass (crossing_window)".
//
// The thresholds are starting points, not research. Tune them with the history log and with
// drivers who cross in winter.

import type { PointForecast } from "./met";
import { lightOf, sunElevation, type Light } from "./sun";

export const HORIZON_HOURS = 48;
export const OUTLOOK_DAYS = 7;

export const THRESHOLDS = {
  /** Average wind, m/s: marginal from, bad from. */
  wind: [8, 15],
  /** Gusts, m/s. */
  gust: [15, 20],
  /** Snow per hour, mm water (precipitation at 1 °C or colder). */
  snow: [0.5, 2],
  /** Snow counts as snow at or below this temperature, °C. */
  snowTempC: 1,
  /** Wind with snow: drifting snow (fokksnø) from these speeds, m/s. */
  drift: [8, 12],
  /** Statens vegvesen's closure or convoy risk, percent. */
  risk: [20, 50],
} as const;

export type Level = 0 | 1 | 2;
export const LEVEL_WORD = ["good", "marginal", "bad"] as const;

export type Factor = "dark" | "twilight" | "wind" | "gust" | "snow" | "drift" | "risk" | "closed" | "convoy" | "periodic";
export type Daylight = "required" | "preferred" | "ignore";

export interface Hour {
  /** Start of the hour, ISO. */
  time: string;
  light: Light;
  windMs: number | null;
  gustMs: number | null;
  /** The coldest of the points. */
  tempC: number | null;
  /** Snow over the hour at the worst point, mm water. */
  snowMm: number;
  /** Rain or sleet over the hour at the worst point, mm. */
  rainMm: number;
  /** MET's symbol at the highest point. */
  symbol: string | null;
  /** Statens vegvesen's risk, where it covers this hour. */
  closureRisk?: number;
  convoyRisk?: number;
  level: Level;
  /** What made it marginal or bad, worst first. */
  factors: Factor[];
}

export interface PassNow {
  state: string;
  /** Statens vegvesen's highest risk over the next `hours`. */
  forecast?: { hours: number; closureRiskPercent?: number; convoyRiskPercent?: number; possibly?: "closed" | "convoy" };
}

const factorLevel = (v: number | null, [m, b]: readonly [number, number]): Level => (v == null ? 0 : v >= b ? 2 : v >= m ? 1 : 0);
const HOUR = 3_600_000;
const r1 = (v: number) => Math.round(v * 10) / 10;

/** One hour along the pass from the points' forecasts: the worst wind, gusts and precipitation, the coldest temperature. */
export function mergeHours(points: PointForecast[], at: { lat: number; lon: number }): Omit<Hour, "level" | "factors" | "closureRisk" | "convoyRisk">[] {
  if (!points.length) return [];
  const highest = [...points].sort((a, b) => (b.altitude ?? 0) - (a.altitude ?? 0))[0];
  const byTime = new Map<string, Array<PointForecast["steps"][number]>>();
  for (const p of points) for (const s of p.steps) if (s.hours === 1) byTime.set(s.time, [...(byTime.get(s.time) ?? []), s]);
  const out = [];
  for (const [time, steps] of [...byTime].sort((a, b) => Date.parse(a[0]) - Date.parse(b[0]))) {
    const max = (k: "windMs" | "gustMs") => {
      const v = steps.map((s) => s[k]).filter((x): x is number => x != null);
      return v.length ? Math.max(...v) : null;
    };
    const temps = steps.map((s) => s.tempC).filter((x): x is number => x != null);
    let snow = 0;
    let rain = 0;
    for (const s of steps) {
      const mm = s.precipMm ?? 0;
      if (s.tempC != null && s.tempC <= THRESHOLDS.snowTempC) snow = Math.max(snow, mm);
      else rain = Math.max(rain, mm);
    }
    const mid = new Date(Date.parse(time) + HOUR / 2);
    out.push({
      time,
      light: lightOf(sunElevation(at.lat, at.lon, mid)),
      windMs: max("windMs"),
      gustMs: max("gustMs"),
      tempC: temps.length ? Math.min(...temps) : null,
      snowMm: r1(snow),
      rainMm: r1(rain),
      symbol: highest.steps.find((s) => s.time === time)?.symbol ?? steps[0].symbol ?? null,
    });
  }
  return out;
}

/** Scores each hour. `now` starts Statens vegvesen's risk window. */
export function scoreHours(hours: ReturnType<typeof mergeHours>, now: Date, pass: PassNow, daylight: Daylight): Hour[] {
  const f = pass.forecast;
  const riskEnd = now.getTime() + (f?.hours ?? 6) * HOUR;
  return hours.map((h) => {
    const t = Date.parse(h.time);
    const inRisk = t + HOUR > now.getTime() && t < riskEnd;
    const factors: [Factor, Level][] = [];
    if (daylight !== "ignore") {
      if (h.light === "night") factors.push(["dark", daylight === "required" ? 2 : 1]);
      else if (h.light === "twilight") factors.push(["twilight", 1]);
    }
    factors.push(["wind", factorLevel(h.windMs, THRESHOLDS.wind)]);
    factors.push(["gust", factorLevel(h.gustMs, THRESHOLDS.gust)]);
    factors.push(["snow", factorLevel(h.snowMm, THRESHOLDS.snow)]);
    if (h.snowMm >= THRESHOLDS.snow[0]) factors.push(["drift", factorLevel(h.windMs, THRESHOLDS.drift)]);
    const out: Partial<Hour> = {};
    if (inRisk) {
      if (pass.state === "closed" || pass.state === "winter_closed") factors.push(["closed", 2]);
      else if (pass.state === "convoy") factors.push(["convoy", 2]);
      else if (pass.state === "intermittent_closures") factors.push(["periodic", 1]);
      if (f) {
        const risk = Math.max(f.closureRiskPercent ?? 0, f.convoyRiskPercent ?? 0);
        factors.push(["risk", factorLevel(risk, THRESHOLDS.risk)]);
        if (f.closureRiskPercent != null) out.closureRisk = f.closureRiskPercent;
        if (f.convoyRiskPercent != null) out.convoyRisk = f.convoyRiskPercent;
      }
    }
    if (pass.state === "winter_closed") factors.push(["closed", 2]);
    const bad = factors.filter(([, l]) => l > 0).sort((a, b) => b[1] - a[1]);
    const level = (bad[0]?.[1] ?? 0) as Level;
    return { ...h, ...out, level, factors: [...new Set(bad.map(([k]) => k))] };
  });
}

export interface Pick {
  /** The best time to leave in this window. */
  leave: string;
  /** Departures from leaveFrom to leaveTo all score the same level as `leave`. */
  leaveFrom: string;
  leaveTo: string;
  /** On the high part for the best departure. */
  onTopFrom: string;
  onTopTo: string;
  level: Level;
  /** The worst hour on top for the best departure. */
  worst: { light: Light; windMs: number | null; gustMs: number | null; snowMm: number; tempC: number | null; closureRisk?: number; convoyRisk?: number };
  factors: Factor[];
  /** high inside 24 hours, medium to 48. */
  confidence: "high" | "medium";
  reason: string;
}

export interface Avoid { from: string; to: string; factors: Factor[]; reason: string }

export interface CrossingOptions {
  now: Date;
  leaveAfter: Date;
  leaveBefore: Date;
  minutesToPass: number;
  minutesOver: number;
  daylight: Daylight;
}

/** The hours that a crossing starting at `top` (on the high part) touches. */
function touched(hours: Hour[], top: number, minutesOver: number): Hour[] {
  const end = top + minutesOver * 60_000;
  return hours.filter((h) => {
    const t = Date.parse(h.time);
    return t < end && t + HOUR > top;
  });
}

const STEP_MIN = 15;

/**
 * The best departure windows: departures next to each other with the same level make one window,
 * so the answer reads "leave between 09:00 and 11:15" rather than three times a few minutes apart.
 * Windows rank by level (the worst hour on top), then by their best departure's hours, then time.
 */
export function pickDepartures(hours: Hour[], o: CrossingOptions, max = 3): Pick[] {
  if (!hours.length) return [];
  const last = Date.parse(hours[hours.length - 1].time) + HOUR;
  type Cand = { leave: number; top: number; level: Level; sum: number; hs: Hour[] };
  const cands: Cand[] = [];
  const step = STEP_MIN * 60_000;
  const start = Math.ceil(o.leaveAfter.getTime() / step) * step;
  for (let leave = start; leave <= o.leaveBefore.getTime(); leave += step) {
    const top = leave + o.minutesToPass * 60_000;
    if (top + o.minutesOver * 60_000 > last) break;
    const hs = touched(hours, top, o.minutesOver);
    if (!hs.length) continue;
    if (o.daylight === "required" && hs.some((h) => h.light === "night")) continue;
    const level = Math.max(...hs.map((h) => h.level)) as Level;
    const sum = hs.reduce((s, h) => s + h.level * 10 + h.factors.length + (h.windMs ?? 0) / 10 + h.snowMm, 0) / hs.length;
    cands.push({ leave, top, level, sum, hs });
  }
  const runs: Cand[][] = [];
  for (const c of cands) {
    const run = runs[runs.length - 1];
    const prev = run?.[run.length - 1];
    if (prev && prev.level === c.level && c.leave - prev.leave === step) run.push(c);
    else runs.push([c]);
  }
  const ranked = runs
    .map((run) => ({ run, best: [...run].sort((a, b) => a.sum - b.sum || a.leave - b.leave)[0] }))
    .sort((a, b) => a.best.level - b.best.level || a.best.sum - b.best.sum || a.best.leave - b.best.leave)
    .slice(0, max);
  return ranked.map(({ run, best: c }) => {
    const worst = [...c.hs].sort((a, b) => b.level - a.level || b.factors.length - a.factors.length || (b.windMs ?? 0) - (a.windMs ?? 0))[0];
    const p: Pick = {
      leave: new Date(c.leave).toISOString(),
      leaveFrom: new Date(run[0].leave).toISOString(),
      leaveTo: new Date(run[run.length - 1].leave).toISOString(),
      onTopFrom: new Date(c.top).toISOString(),
      onTopTo: new Date(c.top + o.minutesOver * 60_000).toISOString(),
      level: c.level,
      worst: {
        light: worst.light,
        windMs: worst.windMs,
        gustMs: worst.gustMs,
        snowMm: Math.max(...c.hs.map((h) => h.snowMm)),
        tempC: worst.tempC,
        ...(worst.closureRisk != null ? { closureRisk: worst.closureRisk } : {}),
        ...(worst.convoyRisk != null ? { convoyRisk: worst.convoyRisk } : {}),
      },
      factors: [...new Set(c.hs.flatMap((h) => h.factors))],
      confidence: c.leave - o.now.getTime() <= 24 * HOUR ? "high" : "medium",
      reason: "",
    };
    p.reason = pickReason(p);
    return p;
  });
}

const LIGHT_WORDS: Record<Light, string> = { day: "in daylight", twilight: "in twilight", night: "in the dark" };
const FACTOR_WORDS: Record<Factor, string> = {
  dark: "dark",
  twilight: "twilight",
  wind: "strong wind",
  gust: "strong gusts",
  snow: "snow",
  drift: "drifting snow (snow and wind together)",
  risk: "Statens vegvesen's closure or convoy risk",
  closed: "closed now",
  convoy: "convoy driving now",
  periodic: "closed at times now",
};

const ms = (v: number | null) => (v == null ? "?" : String(Math.round(v)));

/** One plain sentence on what the worst hour on top looks like. */
export function weatherLine(w: Pick["worst"]): string {
  const parts = [`wind ${ms(w.windMs)} m/s${w.gustMs != null ? ` (gusts ${ms(w.gustMs)})` : ""}`];
  parts.push(w.snowMm >= 0.1 ? `snow ${w.snowMm} mm/h` : "no snow");
  if (w.tempC != null) parts.push(`${Math.round(w.tempC)} °C`);
  const risk = Math.max(w.closureRisk ?? -1, w.convoyRisk ?? -1);
  if (risk >= 0) parts.push(`closure/convoy risk ${risk}%`);
  return parts.join(", ");
}

function pickReason(p: Pick): string {
  const issues = p.factors.filter((f) => f !== "dark" && f !== "twilight").map((f) => FACTOR_WORDS[f]);
  const head = `${LIGHT_WORDS[p.worst.light]}, ${weatherLine(p.worst)}`;
  return issues.length ? `${head}. Watch for: ${issues.join(", ")}.` : `${head}.`;
}

/** Runs of bad hours, merged, from the earliest departure to the last crossing. */
export function avoidWindows(hours: Hour[], o: CrossingOptions): Avoid[] {
  const from = o.leaveAfter.getTime() + o.minutesToPass * 60_000 - HOUR;
  const to = o.leaveBefore.getTime() + (o.minutesToPass + o.minutesOver) * 60_000;
  const out: Avoid[] = [];
  for (const h of hours) {
    const t = Date.parse(h.time);
    if (t < from || t > to || h.level < 2) continue;
    const prev = out[out.length - 1];
    const bad = h.factors.filter((f) => f !== "twilight");
    if (prev && Date.parse(prev.to) === t) {
      prev.to = new Date(t + HOUR).toISOString();
      prev.factors = [...new Set([...prev.factors, ...bad])];
    } else out.push({ from: h.time, to: new Date(t + HOUR).toISOString(), factors: bad, reason: "" });
  }
  for (const a of out) a.reason = a.factors.map((f) => FACTOR_WORDS[f]).join(", ");
  return out;
}

export interface OutlookDay {
  /** Oslo date, YYYY-MM-DD. */
  date: string;
  /** The best and worst block in the day's hours from 06 to 18, Oslo time. windMaxMs and gustMaxMs are for those hours too. */
  best: Level;
  worst: Level;
  windMaxMs: number | null;
  gustMaxMs: number | null;
  snowMm: number;
  tempMinC: number | null;
  tempMaxC: number | null;
  /** high inside 24 hours, medium to 48, low after: mountain weather changes fast. */
  confidence: "high" | "medium" | "low";
  summary: string;
}

const osloDate = (t: number) => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Oslo" });
const osloHour = (t: number) => Number(new Date(t).toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Europe/Oslo" }));

/** A day-by-day outlook from the hourly steps and, further out, the 6-hour steps. Uses the worst point at each step. */
export function outlook(points: PointForecast[], now: Date, days = OUTLOOK_DAYS): OutlookDay[] {
  type Block = { t: number; hours: number; wind: number | null; gust: number | null; snow: number; tmin: number | null; tmax: number | null };
  const blocks = new Map<number, Block>();
  for (const p of points) {
    for (const s of p.steps) {
      const t = Date.parse(s.time);
      if (t + s.hours * HOUR <= now.getTime()) continue;
      const tmin = s.tempMinC ?? s.tempC;
      const tmax = s.tempMaxC ?? s.tempC;
      const cold = (tmin ?? s.tempC ?? 99) <= THRESHOLDS.snowTempC;
      const snow = cold ? (s.precipMm ?? 0) : 0;
      const b = blocks.get(t);
      const mx = (a: number | null, v: number | null) => (v == null ? a : a == null ? v : Math.max(a, v));
      const mn = (a: number | null, v: number | null) => (v == null ? a : a == null ? v : Math.min(a, v));
      if (!b) blocks.set(t, { t, hours: s.hours, wind: s.windMs, gust: s.gustMs, snow, tmin, tmax });
      else Object.assign(b, { wind: mx(b.wind, s.windMs), gust: mx(b.gust, s.gustMs), snow: Math.max(b.snow, snow), tmin: mn(b.tmin, tmin), tmax: mx(b.tmax, tmax) });
    }
  }
  const byDay = new Map<string, Block[]>();
  for (const b of [...blocks.values()].sort((a, c) => a.t - c.t)) byDay.set(osloDate(b.t), [...(byDay.get(osloDate(b.t)) ?? []), b]);
  const out: OutlookDay[] = [];
  for (const [date, bs] of byDay) {
    if (out.length >= days) break;
    const level = (b: Block): Level => {
      const perHour = b.snow / b.hours;
      const l = [factorLevel(b.wind, THRESHOLDS.wind), factorLevel(b.gust, THRESHOLDS.gust), factorLevel(perHour, THRESHOLDS.snow)];
      if (perHour >= THRESHOLDS.snow[0]) l.push(factorLevel(b.wind, THRESHOLDS.drift));
      return Math.max(...l) as Level;
    };
    const day = bs.filter((b) => osloHour(b.t) >= 6 && osloHour(b.t) < 18);
    const use = day.length ? day : bs;
    const levels = use.map(level);
    // Wind for the daylight blocks, as the verdict is; snow and temperature for the whole day.
    const vals = (k: "wind" | "gust" | "tmin" | "tmax") => (k === "wind" || k === "gust" ? use : bs).map((b) => b[k]).filter((v): v is number => v != null);
    const wind = vals("wind");
    const gust = vals("gust");
    const tmin = vals("tmin");
    const tmax = vals("tmax");
    const ahead = bs[0].t - now.getTime();
    const d: OutlookDay = {
      date,
      best: Math.min(...levels) as Level,
      worst: Math.max(...levels) as Level,
      windMaxMs: wind.length ? Math.round(Math.max(...wind)) : null,
      gustMaxMs: gust.length ? Math.round(Math.max(...gust)) : null,
      snowMm: r1(bs.reduce((s, b) => s + b.snow, 0)),
      tempMinC: tmin.length ? Math.round(Math.min(...tmin)) : null,
      tempMaxC: tmax.length ? Math.round(Math.max(...tmax)) : null,
      confidence: ahead <= 24 * HOUR ? "high" : ahead <= 48 * HOUR ? "medium" : "low",
      summary: "",
    };
    d.summary = daySummary(d);
    out.push(d);
  }
  return out;
}

function daySummary(d: OutlookDay): string {
  const snow = d.snowMm >= 10 ? `heavy snow (${d.snowMm} mm over the day)` : d.snowMm >= 2 ? `some snow (${d.snowMm} mm over the day)` : "little or no snow";
  const wind = d.windMaxMs == null ? "" : `wind up to ${d.windMaxMs} m/s`;
  const detail = [wind, snow].filter(Boolean).join(", ");
  if (d.best === 0 && d.worst === 0) return `calm in daylight: ${detail}`;
  if (d.best === 0) return `a calm spell in daylight, but not all day: ${detail}`;
  if (d.best === 1) return `marginal at best in daylight: ${detail}`;
  return `no good spell in daylight: ${detail}`;
}

// What the caller saw last time, so the next call can say what changed. Small and stateless,
// like pass_changes: the caller keeps it.
interface Seen { v: 1; p: string; at: number; d: [string, Level, number, number | null][]; b?: number }

export function encodeSeen(passId: string, now: Date, days: OutlookDay[], best?: Pick): string {
  const s: Seen = { v: 1, p: passId, at: now.getTime(), d: days.map((d) => [d.date, d.best, d.snowMm, d.windMaxMs]), ...(best ? { b: Date.parse(best.leave) } : {}) };
  return Buffer.from(JSON.stringify(s)).toString("base64url");
}

export function decodeSeen(cursor: string): Seen | null {
  try {
    const s = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as Seen;
    return s && s.v === 1 && typeof s.p === "string" && Array.isArray(s.d) ? s : null;
  } catch {
    return null;
  }
}

/** What changed since the caller's last check, in plain lines. */
export function changesSince(seen: Seen, passId: string, days: OutlookDay[], best: Pick | undefined, fmtDay: (date: string) => string, fmtTime: (iso: string) => string): string[] {
  if (seen.p !== passId) return ["The cursor is for another pass, so there is nothing to compare."];
  const out: string[] = [];
  const before = new Map(seen.d.map(([date, lvl, snow, wind]) => [date, { lvl, snow, wind }]));
  for (const d of days) {
    const b = before.get(d.date);
    if (!b) continue;
    if (d.best !== b.lvl) out.push(`${fmtDay(d.date)}: ${d.best < b.lvl ? "better" : "worse"} than at your last check (${LEVEL_WORD[b.lvl]} → ${LEVEL_WORD[d.best]}).`);
    else if (Math.abs(d.snowMm - b.snow) >= 3) out.push(`${fmtDay(d.date)}: snow forecast ${d.snowMm > b.snow ? "up" : "down"} from ${b.snow} to ${d.snowMm} mm.`);
    else if (b.wind != null && d.windMaxMs != null && Math.abs(d.windMaxMs - b.wind) >= 4) out.push(`${fmtDay(d.date)}: wind ${d.windMaxMs > b.wind ? "up" : "down"} from ${b.wind} to ${d.windMaxMs} m/s.`);
  }
  if (seen.b != null && best && Math.abs(Date.parse(best.leave) - seen.b) >= 60 * 60_000) out.push(`Best departure moved from ${fmtTime(new Date(seen.b).toISOString())} to ${fmtTime(best.leave)}.`);
  return out.length ? out : ["No change worth noting since your last check."];
}

// ---- Chat text ----
// What a chat app shows the model and, often, the person: a few short lines in Oslo time,
// the best times first, then what to avoid, the week, and the sources. The full numbers stay in
// the structured result.

const TZ = "Europe/Oslo";
export function fmtOsloTime(iso: string): string {
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
  return `${day} ${time}`;
}
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
export function fmtOsloDay(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
}
const sameOsloDay = (a: string, b: string) => osloDate(Date.parse(a)) === osloDate(Date.parse(b));
const span = (from: string, to: string) => `${fmtOsloTime(from)}–${sameOsloDay(from, to) ? clock(to) : fmtOsloTime(to)}`;

const STATE_SHORT: Record<string, string> = {
  open: "open now",
  caution: "open now, with messages that may slow you down",
  intermittent_closures: "closed for short periods now",
  convoy: "convoy driving (kolonnekjøring) now",
  closed: "closed now",
  winter_closed: "closed for the winter",
};
const stateShort = (s: string) => STATE_SHORT[s] ?? s;

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const CONFIDENCE_WORD = { high: "fairly sure", medium: "less sure", low: "rough guide" } as const;

interface TextInput {
  pass: { name: string; road: string; state: string; summary: string; forecast?: PassNow["forecast"] };
  window: { minutesToPass: number; minutesOver: number; daylight: Daylight };
  weatherAvailable: boolean;
  best: Pick[];
  avoid: Avoid[];
  outlook: OutlookDay[];
  changes?: string[];
  alternatives: { name: string; road: string; state: string; forecast?: PassNow["forecast"] }[];
  webcams: { page: string };
}

const riskLine = (f?: PassNow["forecast"]) => {
  if (!f) return "";
  const parts = [];
  if (f.closureRiskPercent != null) parts.push(`closure ${f.closureRiskPercent}%`);
  if (f.convoyRiskPercent != null) parts.push(`convoy ${f.convoyRiskPercent}%`);
  return parts.length ? ` Statens vegvesen's risk over the next ${f.hours} hours: ${parts.join(", ")}.` : "";
};

export function crossingText(r: TextInput): string {
  const lines: string[] = [];
  lines.push(`${r.pass.name} (${r.pass.road}): ${stateShort(r.pass.state)}.${riskLine(r.pass.forecast)}`);
  if (!r.weatherAvailable) {
    lines.push("", "MET's forecast could not be read just now, so there are no times to rank. Try again in a few minutes.");
  } else if (!r.best.length) {
    lines.push("", r.window.daylight === "required" ? "No departure in the window crosses in daylight. Widen the window or set daylight to preferred." : "No departure in the window could be ranked.");
  } else {
    const on = r.window.minutesToPass ? `, ${r.window.minutesToPass} min to the pass` : "";
    lines.push("", `Best times to leave (Oslo time, ${r.window.minutesOver} min on the high part${on}):`);
    r.best.forEach((p, i) => {
      const when = p.leaveFrom === p.leaveTo ? fmtOsloTime(p.leave) : `${span(p.leaveFrom, p.leaveTo)}${p.leave !== p.leaveFrom ? ` (best ${clock(p.leave)})` : ""}`;
      const top = r.window.minutesToPass ? `, on top ${sameOsloDay(p.leave, p.onTopFrom) ? clock(p.onTopFrom) : fmtOsloTime(p.onTopFrom)}–${clock(p.onTopTo)}` : "";
      lines.push(`${i + 1}. ${when}: ${LEVEL_WORD[p.level]}${top}. ${cap(p.reason)}${p.confidence === "medium" ? " More than a day ahead, so less sure." : ""}`);
    });
  }
  if (r.avoid.length) {
    lines.push("", "Avoid:");
    for (const a of r.avoid.slice(0, 4)) lines.push(`- ${span(a.from, a.to)}: ${a.reason}.`);
  }
  if (r.outlook.length) {
    lines.push("", "Week outlook (mountain weather changes fast, so later days are a rough guide):");
    for (const d of r.outlook) lines.push(`- ${fmtOsloDay(d.date)}: ${d.summary} (${CONFIDENCE_WORD[d.confidence]}).`);
  }
  if (r.changes?.length) {
    lines.push("", "Since your last check:");
    for (const c of r.changes) lines.push(`- ${c}`);
  }
  if (r.alternatives.length) {
    lines.push("", "Other passes on the same trip now:");
    for (const a of r.alternatives) lines.push(`- ${a.name} (${a.road}): ${stateShort(a.state)}.${riskLine(a.forecast)}`);
  }
  lines.push("", `Webcams: [${r.webcams.page.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "")}](${r.webcams.page})`);
  lines.push("Weather: MET Norway (CC BY 4.0). Road status: Statens vegvesen (NLOD).");
  lines.push("This ranks times; it doesn't say a crossing is safe. Check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or call 175 before you drive. Pass the cursor as `since` next time to see what changed.");
  return lines.join("\n");
}
