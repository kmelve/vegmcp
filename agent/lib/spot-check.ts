// Spot checks: does what vegmcp says agree with what Statens vegvesen says itself? Run after
// each history round (agent/schedules/road-history.ts); each disagreement goes to Sentry as a
// warning, one issue per pass and check, so a repeat shows as a count, not a new alert.
//
// 1. feed_vs_site: each pass's status from the DATEX mountain pass feed against the status
//    vegvesen.no/trafikk shows for it (the pilot's read, at most 20 minutes older). Only open,
//    convoy and closed are compared: "Stengt i perioder" on the site fits either, and a closed
//    pass may read "Vinterstengt" in one and "Stengt" in the other. A pass is left out when its
//    status may have changed between the two reads: Vegvesen set the feed's status after the
//    site was read, or a message about the pass comes into force or ends in between (a closure
//    from 22:00 to 06:00 read at 05:53 on the site and 06:08 in the feed). Until 15 December 2026
//    most "disagreements" were these: both reads right, at different times.
// 2. validity_clock: each DATEX message with closure hours against its own words. Vegvesen
//    writes the hours into the text ("gyldig mellom 14:30 og 16:00 mandag, … fra 23.11.2026 til
//    17.12.2026"); if the text says the message is in force now and vegmcp's clock says it isn't,
//    or the other way round, the times were read wrong, as on 11 December 2026 when Hemsedalsfjellet
//    showed closed all day.
//
// Pure: it takes what was read and the time, and returns the disagreements.
import { changesBetween } from "./pass-messages";
import { activeAt, type RoadMessage } from "./situations";
import { statusEffect, type WebPass } from "./web-source";

export type SpotCheck = "feed_vs_site" | "validity_clock";

export interface Finding {
  check: SpotCheck;
  /** Stable per pass or message, for grouping in Sentry. */
  key: string;
  name: string;
  /** What vegmcp says. */
  ours: string;
  /** What Vegvesen says. */
  theirs: string;
  /** Vegvesen's own text, as written. */
  text?: string;
}

/** How long the site read may lag behind the feed before passes aren't compared. */
export const SITE_MAX_LAG_MS = 20 * 60_000;

type Class = "open" | "convoy" | "closed" | "periods";
function classOf(status: string): Class {
  const e = statusEffect(status, []);
  if (e === "closed" || e === "winter_closed") return "closed";
  if (e === "convoy") return "convoy";
  if (e === "intermittent_closures") return "periods";
  return "open";
}

/**
 * Passes where the feed and vegvesen.no disagree. feed: rows with source "datex"; site: the
 * pilot's read; messages: the DATEX traffic messages, to tell a change between the reads.
 */
export function compareFeedToSite(
  feed: { passes: WebPass[]; fetchedAt: number },
  site: { passes: WebPass[]; fetchedAt: number },
  messages: RoadMessage[] = [],
): Finding[] {
  const lag = feed.fetchedAt - site.fetchedAt;
  if (lag > SITE_MAX_LAG_MS || lag < -SITE_MAX_LAG_MS) return [];
  const [first, last] = [new Date(Math.min(feed.fetchedAt, site.fetchedAt)), new Date(Math.max(feed.fetchedAt, site.fetchedAt))];
  const byId = new Map(site.passes.map((p) => [p.id, p]));
  const out: Finding[] = [];
  for (const p of feed.passes) {
    if (p.source !== "datex") continue;
    const s = byId.get(p.id);
    if (!s) continue;
    const a = classOf(p.status);
    const b = classOf(s.status);
    if (a === "periods" || b === "periods" || a === b) continue;
    // Changed between the reads: both were right at their own time.
    const since = p.statusSince ? Date.parse(p.statusSince) : NaN;
    if (Number.isFinite(since) && since > first.getTime() && since <= last.getTime()) continue;
    if (changesBetween(p, messages, first, last)) continue;
    out.push({ check: "feed_vs_site", key: p.id, name: p.name, ours: p.status, theirs: s.status, text: [s.status, ...s.notes].join(" | ") });
  }
  return out;
}

// Norwegian day names as Date.getDay numbers.
const DAYS: Record<string, number> = { søndag: 0, mandag: 1, tirsdag: 2, onsdag: 3, torsdag: 4, fredag: 5, lørdag: 6 };
const CLAUSE = /gyldig mellom (\d{1,2}):(\d{2}) og (\d{1,2}):(\d{2}) (.*?)\s*fra (\d{2})\.(\d{2})\.(\d{4}) til (\d{2})\.(\d{2})\.(\d{4})/g;

// "gyldig mellom 26.10.2026 07:00 og 31.12.2026 16:00": one unbroken span, no daily hours.
const SPAN = /gyldig mellom (\d{2})\.(\d{2})\.(\d{4}) (\d{1,2}):(\d{2}) og (\d{2})\.(\d{2})\.(\d{4}) (\d{1,2}):(\d{2})/g;

export interface TextWindow {
  from: number; // minutes after midnight, Norwegian time
  to: number;
  days: number[] | null; // null: every day
  first: string; // YYYY-MM-DD, the first day a window starts
  last: string; // the last day a window starts
  span?: [string, string]; // an unbroken span instead, as Norwegian "YYYY-MM-DDTHH:MM"
}

/** The closure hours a message's own text gives, or [] when it gives none we can read. */
export function textWindows(text: string): TextWindow[] {
  const out: TextWindow[] = [];
  for (const m of text.matchAll(CLAUSE)) {
    const dayText = m[5].toLowerCase();
    const named = Object.entries(DAYS).filter(([n]) => new RegExp(`\\b${n}\\b`, "u").test(dayText)).map(([, d]) => d);
    const days = /hver dag/.test(dayText) || named.length === 0 ? null : named;
    out.push({
      from: Number(m[1]) * 60 + Number(m[2]),
      to: Number(m[3]) * 60 + Number(m[4]),
      days,
      first: `${m[8]}-${m[7]}-${m[6]}`,
      last: `${m[11]}-${m[10]}-${m[9]}`,
    });
  }
  const hm = (h: string, min: string) => `${h.padStart(2, "0")}:${min}`;
  for (const m of text.matchAll(SPAN)) {
    const a = `${m[3]}-${m[2]}-${m[1]}T${hm(m[4], m[5])}`;
    const b = `${m[8]}-${m[7]}-${m[6]}T${hm(m[9], m[10])}`;
    out.push({ from: 0, to: 0, days: null, first: a.slice(0, 10), last: b.slice(0, 10), span: [a, b] });
  }
  return out;
}

const oslo = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" });
const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
function osloNow(at: Date) {
  const p = Object.fromEntries(oslo.formatToParts(at).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, day: WEEKDAY[p.weekday], minutes: Number(p.hour) * 60 + Number(p.minute) };
}
const dayBefore = (date: string) => new Date(Date.parse(`${date}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** Is a time inside one of the windows, read as the text reads: Norwegian time, the evening a night window starts. */
export function inTextWindows(ws: TextWindow[], at: Date): boolean {
  const now = osloNow(at);
  const stamp = `${now.date}T${String(Math.floor(now.minutes / 60)).padStart(2, "0")}:${String(now.minutes % 60).padStart(2, "0")}`;
  return ws.some((w) => {
    if (w.span) return stamp >= w.span[0] && stamp < w.span[1];
    const startsOn = (date: string, day: number) => date >= w.first && date <= w.last && (!w.days || w.days.includes(day));
    if (w.from < w.to) return startsOn(now.date, now.day) && now.minutes >= w.from && now.minutes < w.to;
    if (now.minutes >= w.from) return startsOn(now.date, now.day);
    return now.minutes < w.to && startsOn(dayBefore(now.date), (now.day + 6) % 7);
  });
}

/** Messages whose closure hours vegmcp reads differently from Vegvesen's own text, at this time. */
export function checkValidityText(messages: RoadMessage[], at: Date): Finding[] {
  const out: Finding[] = [];
  for (const m of messages) {
    if (!m.periods?.length || m.exceptions?.length || m.validityStatus === "suspended") continue;
    const ws = textWindows(m.text);
    if (!ws.length) continue;
    // Outside the message's own start and end, the text's hours say nothing.
    if ((m.start && at.getTime() < Date.parse(m.start)) || (m.end && at.getTime() > Date.parse(m.end))) continue;
    const ours = activeAt(m, at);
    const theirs = inTextWindows(ws, at);
    if (ours === theirs) continue;
    out.push({
      check: "validity_clock",
      key: m.situationIds?.[0] ?? m.id,
      name: m.locationText ?? m.roadName ?? m.roads.join(", "),
      ours: ours ? "in force" : "not in force",
      theirs: theirs ? "in force" : "not in force",
      text: m.text,
    });
  }
  return out;
}

export interface SpotCheckRun {
  findings: Finding[];
  compared: { feed: number; messages: number };
  /** Checks that couldn't run this time, because their data didn't arrive. */
  skipped: Array<"feed_vs_site" | "validity_clock">;
  /** Which source was missing, for each skipped check, when we know. */
  skipReasons?: Partial<Record<"feed_vs_site" | "validity_clock", string>>;
}

/** Reads what is needed and runs both checks. Throws only when nothing could be read. */
export async function runSpotChecks(at = new Date()): Promise<SpotCheckRun> {
  const { getMessages, loadSitePasses } = await import("./datex");
  const snap = await getMessages(undefined, { saved: false });
  const findings: Finding[] = [];
  const skipped: SpotCheckRun["skipped"] = [];
  const skipReasons: NonNullable<SpotCheckRun["skipReasons"]> = {};
  let feedCount = 0;
  const feedOk = !!(snap.passFeed && "fetchedAt" in snap.passFeed && snap.web);
  const site = feedOk ? await loadSitePasses() : null;
  if (site && snap.passFeed && "fetchedAt" in snap.passFeed && snap.web) {
    const feed = { passes: snap.web.passes, fetchedAt: snap.passFeed.fetchedAt };
    feedCount = feed.passes.filter((p) => p.source === "datex").length;
    findings.push(...compareFeedToSite(feed, site, snap.messages));
  } else {
    skipped.push("feed_vs_site");
    skipReasons.feed_vs_site = feedOk ? "the pilot's read of vegvesen.no is out of date" : "the DATEX pass feed didn't answer";
  }
  const datexDown = !!(snap.datex && "error" in snap.datex);
  if (datexDown) skipped.push("validity_clock");
  const messages = datexDown ? [] : snap.messages;
  findings.push(...checkValidityText(messages, at));
  return { findings, compared: { feed: feedCount, messages: messages.filter((m) => m.periods?.length).length }, skipped, skipReasons };
}

const SKIP_REASON: Record<SpotCheckRun["skipped"][number], string> = {
  feed_vs_site: "the DATEX pass feed or vegvesen.no didn't answer",
  validity_clock: "DATEX messages didn't answer",
};

/**
 * One warning line for each check a run had to skip. A skip only means a source didn't
 * answer, which the source's own alerts already cover (the pilot's Sentry cron monitor, the
 * feed's read errors), so it goes to the Vercel log as a warning and to Sentry as a count
 * (spot_check.skipped), not as a Sentry issue. Disagreements are still sent as issues.
 */
export function skipWarnings(run: SpotCheckRun): string[] {
  return run.skipped.map((check) => `Spot check ${check} skipped: ${run.skipReasons?.[check] ?? SKIP_REASON[check]}`);
}

/** Logs skip warnings and sends the run's counts (passes and messages compared, disagreements found) to Sentry. */
export async function reportRun(run: SpotCheckRun | null, startedAt: number): Promise<void> {
  if (!run) return;
  for (const line of skipWarnings(run)) console.warn(line);
  const { getMonitor } = await import("./monitoring");
  const monitor = await getMonitor();
  if (!monitor) return;
  const Sentry = await import("@sentry/node");
  const seconds = (Date.now() - startedAt) / 1000;
  Sentry.metrics.gauge("spot_check.feed_passes", run.compared.feed);
  Sentry.metrics.gauge("spot_check.messages", run.compared.messages);
  Sentry.metrics.gauge("spot_check.duration", seconds, { unit: "second" });
  for (const check of ["feed_vs_site", "validity_clock"] as const) {
    Sentry.metrics.count("spot_check.skipped", run.skipped.includes(check) ? 1 : 0, { attributes: { check } });
    Sentry.metrics.count("spot_check.findings", run.findings.filter((f) => f.check === check).length, { attributes: { check } });
  }
  await monitor.flush();
}

export async function reportFindings(findings: Finding[]): Promise<void> {
  if (!findings.length) return;
  const { getMonitor } = await import("./monitoring");
  const monitor = await getMonitor();
  if (!monitor) return;
  const Sentry = await import("@sentry/node");
  for (const f of findings) {
    // captureEvent, not captureMessage: a message gets a stack trace attached,
    // and Sentry then titles the issue after a frame ("Object.withScope").
    Sentry.captureEvent({
      message: `Spot check ${f.check}: ${f.name}: vegmcp says ${f.ours}, Vegvesen says ${f.theirs}`,
      level: "warning",
      fingerprint: ["spot-check", f.check, f.key],
      tags: { job: "spot-check", check: f.check },
      contexts: { spot_check: { name: f.name, vegmcp: f.ours, vegvesen: f.theirs, text: f.text ?? "" } },
    });
  }
  await monitor.flush();
}
