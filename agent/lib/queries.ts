import { InputError } from "./errors";
import { ATTRIBUTION, getMessages, TERMS_NOTE, tunnelsWithMessages, type Snapshot } from "./datex";
import { NEXT_CLOSURE_MS, nextPlanned, passNextClosure, tunnelNextClosure, type Planned } from "./pass-messages";
import { minDistanceKm, type LatLon } from "./geo";
import { causeFields } from "./closures";
import { findPass, PASSES, type MountainPass } from "./passes";
import { normaliseRoad } from "./roads";
import { findPlace, PLACES } from "./places";
import { onTheWay, roadsOn, routeBetween } from "./trip-routes";
import { rankWays, RISK_HOURS, type Ranking, type RankWay } from "./rank-ways";
import { couldStop, listedOnly, mergeNotices } from "./trip-messages";
import { activeAt, activeDuring, effectRank, type Effect, type RoadMessage } from "./situations";
import { dayNote } from "./message-day";
import { joinNotes, WEB_ATTRIBUTION, WEB_PILOT_NOTE, type WebPass, type WebTunnel } from "./web-source";
import { decodeCursor, diffPasses, encodeCursor, type NextClosureOut, type PassView } from "./changes";
import { loadPointForecast, MET_CREDIT, type PointForecast } from "./met";
import { loadHeavyFacts, NVDB_CREDIT, ROAD_LISTS_EN_URL, ROAD_LISTS_URL, type HeavyFacts } from "./nvdb";
import { loadProfile, profileOrGap, PROFILE_GAP_TEXT, PROFILE_SOURCE, type PassProfile, type Side } from "./profile";
import { GUIDE_INDEX, GUIDES, heavyRules, NORTHERN_COUNTIES, TRANSLATED_NOTE, type HeavyLang, type HeavyRule, type Source } from "./heavy-rules";
import {
  avoidWindows,
  changesSince,
  crossingText,
  decodeSeen,
  encodeSeen,
  fmtOsloDay,
  fmtOsloTime,
  HORIZON_HOURS,
  mergeHours,
  outlook,
  pickDepartures,
  scoreHours,
  THRESHOLDS,
  type CrossingOptions,
  type Daylight,
} from "./crossing";

export type PassState = "open" | "caution" | "intermittent_closures" | "convoy" | "closed" | "winter_closed";

export interface MessageOut {
  roads: string[];
  effect: Effect;
  place?: string;
  text: string;
  from?: string;
  until?: string;
  updated?: string;
  /** Set when the text says "i dag" or "i morgen" and was written on an earlier day than today. */
  dayNote?: string;
}

const out = (m: RoadMessage): MessageOut => {
  const note = dayNote(m.text, m.updated);
  return {
    roads: m.roads,
    effect: m.effect,
    place: m.locationText,
    text: m.text,
    from: m.start,
    until: m.end,
    updated: m.updated,
    ...(note ? { dayNote: note } : {}),
  };
};

/** A pass row's message: the DATEX pass feed gives the newest time of the messages it links to. */
function webMessage(w: WebPass, place = w.name) {
  const text = joinNotes(w.status, w.notes);
  const note = dayNote(text, w.updated);
  return { effect: w.effect ?? undefined, place, text, ...(w.updated ? { updated: w.updated } : {}), ...(note ? { dayNote: note } : {}) };
}

const datexOk = (snap: Snapshot) => !!snap.datex && "fetchedAt" in snap.datex;
/** When DATEX didn't answer but we answer from its last good copy: when that copy was read. */
const lastGoodAt = (snap: Snapshot) => (snap.datex && "error" in snap.datex ? snap.datex.lastGoodAt : undefined);

/** DATEX's failure in plain words: a timeout, a refusal, or the HTTP status it answered with. */
export function datexFailure(reason: string): string {
  if (/timeout|timed out|aborted/i.test(reason)) return "didn't answer in time";
  if (/refused the credentials/i.test(reason)) return "refused our login";
  const http = /HTTP (\d{3})/.exec(reason);
  if (http) return `answered with an error (HTTP ${http[1]})`;
  return "couldn't be read";
}

/**
 * What the answer covers when DATEX's traffic message feed fails, for the assistant to pass on:
 * how old the copy is, or that only the pass list was read, and what may be missing either way.
 */
export function datexUnavailableNote(reason: string, lastGood: number | undefined, now = Date.now()): string {
  const failed = `Statens vegvesen's full traffic message feed (DATEX) ${datexFailure(reason)} just now.`;
  const missing = "accidents, vehicle recovery, obstacles, road works and other traffic messages";
  const check = "For the newest, check https://www.vegvesen.no/trafikk/ or call 175.";
  if (lastGood !== undefined) {
    const minutes = Math.max(1, Math.round((now - lastGood) / 60_000));
    const age = minutes < 90 ? `${minutes} minutes old` : `about ${Math.round(minutes / 60)} hours old`;
    return `${failed} The messages here are the last copy we read from it, at ${fmtOsloTime(new Date(lastGood).toISOString())} Norwegian time (${age}). Messages about ${missing} published since then are missing, and some here may have ended. ${check}`;
  }
  return `${failed} We have no copy from the last 6 hours, so only the mountain pass list was read: it gives each pass's status and closures, but no messages about ${missing}. An empty answer here does not mean there are none. ${check}`;
}
const feedOk = (snap: Snapshot) => !!snap.passFeed && "fetchedAt" in snap.passFeed;

/** "07:52 Norwegian time (14 minutes old)" */
function readAt(at: number, now: number): string {
  const minutes = Math.max(1, Math.round((now - at) / 60_000));
  return `${fmtOsloTime(new Date(at).toISOString())} Norwegian time (${minutes} ${minutes === 1 ? "minute" : "minutes"} old)`;
}

/**
 * What pass status rests on when DATEX's mountain pass feed fails, with how old each read is,
 * for the assistant to pass on.
 */
export function passFeedUnavailableNote(f: { error: string; lastGoodAt?: number; pilotAt?: number }, now = Date.now()): string {
  const failed = `Statens vegvesen's mountain pass feed (DATEX) ${datexFailure(f.error)} just now.`;
  const reads = [
    ...(f.lastGoodAt !== undefined ? [`the last feed read, at ${readAt(f.lastGoodAt, now)}`] : []),
    ...(f.pilotAt !== undefined ? [`vegvesen.no's pass list, read at ${readAt(f.pilotAt, now)}`] : []),
  ];
  const from = reads.length ? ` Pass status comes from ${reads.join(", and ")}.` : "";
  const rule =
    " Where those reads disagree, or a DATEX closure message for the pass is in force now, we show the pass as closed. A pass may have opened or closed since; check https://www.vegvesen.no/trafikk/ or call 175 before driving.";
  return `${failed}${from}${rule}`;
}

/**
 * Passes that only vegvesen.no's pass list gives and that this answer has no status for, said
 * plainly so an assistant doesn't read their absence as "open" or "no such pass".
 */
export function pilotPassesMissingNote(m: NonNullable<NonNullable<Snapshot["web"]>["pilotPassesMissing"]>, now = Date.now()): string {
  const which = m.passes.length
    ? `${m.passes.length} ${m.passes.length === 1 ? "pass" : "passes"} that Statens vegvesen's DATEX pass feed doesn't list (${m.passes.map((p) => p.name).join(", ")})`
    : "Passes that Statens vegvesen's DATEX pass feed doesn't list";
  const why =
    m.reason === "stale" && m.fetchedAt !== undefined
      ? `vegvesen.no's pass list was last read at ${readAt(m.fetchedAt, now)}, too old to use`
      : "vegvesen.no's pass list couldn't be read";
  const one = m.passes.length === 1;
  return `${which} ${one ? "has" : "have"} no status in this answer: ${why}. ${one ? "Its" : "Their"} status is unknown, not open. Check https://www.vegvesen.no/trafikk/ or call 175 before driving.`;
}

/** One pass's line when its only source is too old or unread: its status is unknown, never "no such pass". */
function unknownPassSummary(name: string, m: NonNullable<NonNullable<Snapshot["web"]>["pilotPassesMissing"]>, now = Date.now()): string {
  const why =
    m.reason === "stale" && m.fetchedAt !== undefined
      ? `its only source, vegvesen.no's pass list, was last read at ${readAt(m.fetchedAt, now)}, too old to use`
      : "its only source, vegvesen.no's pass list, couldn't be read";
  return `Status unknown right now: ${why}. ${name} may be open or closed; check https://www.vegvesen.no/trafikk/ or call 175 before driving.`;
}

/** Said when an answer that covers tunnels has no tunnel list to read them from. */
export const TUNNELS_UNAVAILABLE_NOTE =
  "vegvesen.no's tunnel list isn't available right now, so tunnels on these roads were not checked. Check https://www.vegvesen.no/trafikk/ or call 175 before driving.";

function pilotNote(snap: Snapshot): string | undefined {
  if (!snap.web) return undefined;
  if (snap.passFeed && "fetchedAt" in snap.passFeed) {
    const rest = snap.passFeed.pilotPasses ? `Tunnels and ${snap.passFeed.pilotPasses} passes the feed doesn't list are` : "Tunnels are";
    return `Mountain pass status comes from Statens vegvesen's DATEX mountain pass feed, which Vegvesen still calls early testing. ${rest} read every 15 minutes from https://www.vegvesen.no/trafikk/ and can be up to about 15 minutes behind. Check https://www.vegvesen.no/trafikk/ before driving.`;
  }
  if (datexOk(snap)) {
    return "Traffic messages come from Statens vegvesen's DATEX feed. Mountain pass and tunnel status is still read every 15 minutes from https://www.vegvesen.no/trafikk/ and can be up to about 15 minutes behind; check https://www.vegvesen.no/trafikk/ before driving.";
  }
  return WEB_PILOT_NOTE;
}

function sourceLine(snap: Snapshot): string {
  if (feedOk(snap)) {
    const pilotPart = snap.passFeed && "pilotPasses" in snap.passFeed && snap.passFeed.pilotPasses ? "Tunnels and some passes" : "Tunnels";
    return snap.web?.tunnels || pilotPart !== "Tunnels" ? `${ATTRIBUTION} ${pilotPart}: ${WEB_ATTRIBUTION}` : ATTRIBUTION;
  }
  if (datexOk(snap) || lastGoodAt(snap) !== undefined) return `${ATTRIBUTION} Passes and tunnels: ${WEB_ATTRIBUTION}`;
  return snap.web ? WEB_ATTRIBUTION : ATTRIBUTION;
}

const meta = (snap: Snapshot) => ({
  dataFetchedAt: new Date(snap.fetchedAt).toISOString(),
  ...(snap.demo ? { demo: "Sample data, not live traffic." } : {}),
  ...(pilotNote(snap) ? { pilot: pilotNote(snap) } : {}),
  ...(snap.passFeed && "fetchedAt" in snap.passFeed ? { passesFetchedAt: new Date(snap.passFeed.fetchedAt).toISOString() } : {}),
  ...(snap.passFeed && "error" in snap.passFeed
    ? {
        ...(snap.passFeed.lastGoodAt !== undefined ? { passesFetchedAt: new Date(snap.passFeed.lastGoodAt).toISOString(), passesFromLastGoodCopy: true } : {}),
        passFeedUnavailable: passFeedUnavailableNote(snap.passFeed),
        passFeedReason: snap.passFeed.error,
      }
    : {}),
  ...(snap.web?.pilotPassesMissing ? { pilotPassesMissing: pilotPassesMissingNote(snap.web.pilotPassesMissing) } : {}),
  ...(snap.datex && "fetchedAt" in snap.datex ? { messagesFetchedAt: new Date(snap.datex.fetchedAt).toISOString() } : {}),
  ...(snap.datex && "error" in snap.datex
    ? {
        ...(snap.datex.lastGoodAt !== undefined
          ? { messagesFetchedAt: new Date(snap.datex.lastGoodAt).toISOString(), messagesFromLastGoodCopy: true }
          : {}),
        datexUnavailable: datexUnavailableNote(snap.datex.error, snap.datex.lastGoodAt),
        datexReason: snap.datex.error,
      }
    : {}),
  source: sourceLine(snap),
  messageLanguage: "nb",
  terms: TERMS_NOTE,
});

function parseTime(v: string | undefined, fallback: Date): Date {
  if (!v) return fallback;
  const t = Date.parse(v);
  if (Number.isNaN(t)) throw new InputError(`Could not read the time "${v}". Use ISO 8601, e.g. 2026-12-24T08:00:00+01:00.`);
  return new Date(t);
}

/** Said wherever an answer names closures ahead of time, so nobody reads "nothing planned" as "nothing will happen". */
export const PLANNED_NOTE =
  "Only closures and convoy hours that Statens vegvesen has planned and published in its DATEX traffic messages can be named ahead of time. Closures for weather, slides or accidents come at short notice; crossing_window gives the weather forecast for a pass.";

/** Where a planned-closure line came from. */
const DATEX_SOURCE = "Statens vegvesen, DATEX II traffic messages (NLOD)";

const OSLO_TZ = "Europe/Oslo";
const osloClock = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: OSLO_TZ });
const osloDate = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: OSLO_TZ });

/** "today", "tomorrow" or a weekday with its date, by the Norwegian calendar, for `d` seen from `at`. */
export function osloDayWord(d: Date, at: Date): string {
  const days = Math.round((Date.parse(osloDate(d)) - Date.parse(osloDate(at))) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: OSLO_TZ });
}

const PLANNED_VERB: Partial<Record<Effect, string>> = {
  closed: "Closes",
  winter_closed: "Closes",
  convoy: "Convoy driving starts",
  intermittent_closures: "Short closures start",
};

/** One plain line for a planned closure, in Norwegian time: "Closes at 18:00 today, until 06:00 tomorrow (Norwegian time)." */
export function plannedLine(p: Planned, at: Date): string {
  const verb = PLANNED_VERB[p.message.effect] ?? "Restrictions start";
  const until = p.until ? `, until ${osloClock(p.until)} ${osloDayWord(p.until, at)}` : "";
  return `${verb} at ${osloClock(p.from)} ${osloDayWord(p.from, at)}${until} (Norwegian time), as planned in Statens vegvesen's traffic messages.`;
}

export function nextClosureOut(p: Planned, at: Date): NextClosureOut {
  return {
    effect: p.message.effect,
    from: p.from.toISOString(),
    ...(p.until ? { until: p.until.toISOString() } : {}),
    line: plannedLine(p, at),
    text: p.message.text,
    source: DATEX_SOURCE,
  };
}

/** What a pass or tunnel is like now, as the opening of a summary that goes on to name a planned closure. */
const NOW_TEXT: Partial<Record<PassState, string>> = {
  open: "Open now.",
  caution: "Open now, with messages that may slow you down.",
  convoy: "Convoy driving now.",
  intermittent_closures: "Closed at times now.",
};

/** The summary for a state, with the planned closure added when there is one. */
function summaryWith(text: Record<PassState, string>, state: PassState, next: Planned | undefined, at: Date): string {
  if (!next || !NOW_TEXT[state]) return text[state];
  return `${NOW_TEXT[state]} ${plannedLine(next, at)}`;
}

/**
 * vegvesen.no's own text can name a closing time ("Stenger i dag kl. 09:00"). When it names a
 * different time than the DATEX closure, say so, so the older or misread time isn't taken as the
 * next closure. Null when they agree or the text names no closing time.
 */
export function closingTimeMismatch(listText: string, next: Planned | undefined): string | null {
  const m = listText.match(/stenge?r?[^.|]*?kl\.?\s*(\d{1,2})[:.](\d{2})/i);
  if (!m) return null;
  const said = `${m[1].padStart(2, "0")}:${m[2]}`;
  if (!next) return null;
  const real = osloClock(next.from);
  if (said === real) return null;
  return `vegvesen.no's list says "${m[0].trim()}", but Statens vegvesen's DATEX traffic messages put the next closure at ${real} Norwegian time. The time from the traffic messages is the one given here.`;
}

/** DATEX messages only: the pass rows the pilot turns into messages aren't planned closures. */
const datexOnly = (snap: Snapshot) => snap.messages.filter((m) => m.recordType !== "webPassStatus");

export function messagesForPass(pass: MountainPass, messages: RoadMessage[]): RoadMessage[] {
  return messages.filter((m) => {
    if (!m.roads.includes(pass.road)) return false;
    const hay = `${m.locationText ?? ""} ${m.text}`.toLowerCase();
    if (pass.keywords.some((k) => hay.includes(k))) return true;
    return m.points.length > 0 && minDistanceKm(pass.point, m.points) <= pass.radiusKm;
  });
}

function stateFrom(messages: RoadMessage[]): PassState {
  const effects = messages.map((m) => m.effect).sort((a, b) => effectRank(a) - effectRank(b));
  const worst = effects[0];
  switch (worst) {
    case undefined:
      return "open";
    case "closed":
    case "winter_closed":
    case "convoy":
    case "intermittent_closures":
      return worst;
    default:
      return "caution";
  }
}

const STATE_TEXT: Record<PassState, string> = {
  open: "No active messages. Treat as open, but check conditions before you drive.",
  caution: "Open, with messages that may slow you down.",
  intermittent_closures: "Closed for short periods.",
  convoy: "Convoy driving (kolonnekjøring). You wait and follow a convoy at set times.",
  closed: "Closed.",
  winter_closed: "Closed for the winter season.",
};

/** A curated pass from the traffic messages alone, with the next planned closure when one starts within 12 hours. */
function curatedView(p: MountainPass, active: RoadMessage[], all: RoadMessage[], at: Date) {
  const ms = messagesForPass(p, active).sort((a, b) => effectRank(a.effect) - effectRank(b.effect));
  const state = stateFrom(ms);
  const next = state !== "closed" && state !== "winter_closed" ? nextPlanned(messagesForPass(p, all), at) : undefined;
  return {
    id: p.id,
    name: p.name,
    road: p.road,
    state,
    summary: summaryWith(STATE_TEXT, state, next, at),
    messages: ms.slice(0, 5).map(out),
    ...(next ? { nextClosure: nextClosureOut(next, at) } : {}),
  };
}

export async function listPasses(signal?: AbortSignal) {
  const snap = await getMessages(signal);
  if (snap.web) {
    return {
      passes: snap.web.passes.map((w) => ({ id: webPassId(w), name: w.name, road: w.roadId ?? w.road, page: w.url })),
      ...meta(snap),
    };
  }
  return {
    passes: PASSES.map((p) => ({ id: p.id, name: p.name, road: p.road, region: p.region, seasonalWinterClosure: !!p.winterClosedSeasonally })),
  };
}

/** Problems first: closed, short closures, convoy, caution, winter closed, then open. */
const STATE_ORDER: Record<PassState, number> = { closed: 0, intermittent_closures: 1, convoy: 2, caution: 3, winter_closed: 4, open: 5 };

function stateFromWeb(p: { effect: Effect | null }): PassState {
  switch (p.effect) {
    case null:
      return "open";
    case "closed":
    case "winter_closed":
    case "convoy":
    case "intermittent_closures":
      return p.effect;
    default:
      return "caution";
  }
}

/**
 * The curated pass a query means, by name or nickname. A pass Vegvesen lists under exactly that
 * name comes first: Hjerkinn is a pass of its own on Fv29, though people also say it for Dovrefjell.
 */
function curatedPass(snap: Snapshot, query: string) {
  const q = query.trim().toLowerCase();
  const p = findPass(q);
  if (!p || p.id === q || p.name.toLowerCase() === q) return p;
  const listed = snap.web?.passes.find((w) => w.name.toLowerCase() === q);
  if (listed) return webPassId(listed) === p.id ? p : undefined;
  return snap.web?.pilotPassesMissing?.passes.some((w) => w.name.toLowerCase() === q) ? undefined : p;
}

/** Pilot source only: the page lists about 100 passes, more than the curated list. */
function findWebPass(snap: Snapshot, query: string): WebPass | undefined {
  const q = query.trim().toLowerCase();
  const passes = snap.web?.passes ?? [];
  const byId = passes.find((p) => `vegvesen-${p.id}` === q || p.id === q || webPassId(p) === q);
  if (byId) return byId;
  return passes.find((p) => p.name.toLowerCase() === q) ?? passes.find((p) => p.name.toLowerCase().includes(q));
}

/** A pass the pilot's old or unread list has and this answer doesn't (Snapshot.web.pilotPassesMissing). */
function findMissingPilotPass(snap: Snapshot, query: string) {
  const q = query.trim().toLowerCase();
  const passes = snap.web?.pilotPassesMissing?.passes ?? [];
  return (
    passes.find((p) => `vegvesen-${p.id}` === q || p.id === q) ??
    passes.find((p) => p.name.toLowerCase() === q) ??
    passes.find((p) => p.name.toLowerCase().includes(q))
  );
}

export async function passStatus(input: { pass?: string; at?: string }, signal?: AbortSignal) {
  const snap = await getMessages(signal);
  const at = parseTime(input.at, new Date());
  if (snap.web && !input.pass) {
    const views = passViews(snap, at).sort((a, b) => STATE_ORDER[a.state as PassState] - STATE_ORDER[b.state as PassState]);
    return { at: at.toISOString(), total: views.length, passes: views, plannedNote: PLANNED_NOTE, ...meta(snap) };
  }
  let passes = PASSES;
  if (input.pass) {
    const p = curatedPass(snap, input.pass);
    if (!p) {
      const w = findWebPass(snap, input.pass);
      if (w) {
        const state = stateFromWeb(w);
        const messages = [{ roads: w.roadId ? [w.roadId] : [], ...webMessage(w), effect: w.effect ?? "other" }];
        return {
          at: at.toISOString(),
          passes: [{ id: `vegvesen-${w.id}`, name: w.name, road: w.roadId ?? w.road, state, summary: STATE_TEXT[state], messages, ...causeFields({ state, messages }), page: w.url, ...(w.heavyVehicles ? { heavyVehicles: w.heavyVehicles } : {}), ...(w.forecast ? { forecast: w.forecast } : {}), ...(w.source !== "datex" && snap.passFeed?.pilotAt ? { readAt: new Date(snap.passFeed.pilotAt).toISOString() } : {}) }],
          ...meta(snap),
        };
      }
      const missing = findMissingPilotPass(snap, input.pass);
      if (missing) {
        return {
          at: at.toISOString(),
          passes: [{ id: `vegvesen-${missing.id}`, name: missing.name, road: missing.road, state: "unknown" as const, summary: unknownPassSummary(missing.name, snap.web!.pilotPassesMissing!), messages: [] }],
          ...meta(snap),
        };
      }
      throw new InputError(`Unknown pass "${input.pass}". Call list_mountain_passes to see the names.`);
    }
    // The pass feed's status for this pass, as the full list and the board show it. Its status is for
    // now, so a question about another time reads the traffic messages below instead.
    if (snap.web && !input.at) {
      const view = passViews(snap, at).find((v) => v.id === p.id);
      if (view) return { at: at.toISOString(), passes: [{ ...view, ...causeFields(view) }], plannedNote: PLANNED_NOTE, ...meta(snap) };
    }
    passes = [p];
  }
  const active = snap.messages.filter((m) => activeAt(m, at));
  // Why it is closed or in convoy, only when one pass is asked for; the full list stays as it was.
  const result = passes.map((p) => curatedView(p, active, snap.messages, at)).map((v) => ({ ...v, ...(input.pass ? causeFields(v) : {}) }));
  // Show problems first when listing every pass.
  if (!input.pass) result.sort((a, b) => Number(a.state === "open") - Number(b.state === "open"));
  return { at: at.toISOString(), passes: result, plannedNote: PLANNED_NOTE, ...meta(snap) };
}

export async function roadMessages(
  input: { roads?: string[]; effects?: Effect[]; at?: string; near?: LatLon & { radiusKm?: number }; limit?: number },
  signal?: AbortSignal,
) {
  const snap = await getMessages(signal);
  const at = parseTime(input.at, new Date());
  const roads = (input.roads ?? []).map((r) => {
    const n = normaliseRoad(r);
    if (!n) throw new InputError(`Could not read the road "${r}". Use forms like E16, Rv7 or Fv55.`);
    return n;
  });
  const keep = (m: RoadMessage) =>
    (!roads.length || m.roads.some((r) => roads.includes(r))) &&
    (!input.effects?.length || input.effects.includes(m.effect)) &&
    (!input.near || (m.points.length > 0 && minDistanceKm(input.near, m.points) <= (input.near.radiusKm ?? 25)));
  const ms = snap.messages.filter((m) => activeAt(m, at) && keep(m));
  ms.sort((a, b) => effectRank(a.effect) - effectRank(b.effect));
  const limit = Math.min(input.limit ?? 25, 100);
  // Messages not in force at `at` that come into force within 12 hours, such as tonight's night closure
  // asked about in the afternoon: listed apart, with when they start, so `messages` stays what holds now.
  const upcoming = snap.messages
    .filter((m) => m.recordType !== "webPassStatus" && !activeAt(m, at) && keep(m))
    .map((m) => ({ m, p: nextPlanned([m], at, NEXT_CLOSURE_MS, new Set([m.effect])) }))
    .filter((x): x is { m: RoadMessage; p: Planned } => !!x.p)
    .sort((a, b) => a.p.from.getTime() - b.p.from.getTime() || effectRank(a.m.effect) - effectRank(b.m.effect));
  return {
    at: at.toISOString(),
    total: ms.length,
    messages: ms.slice(0, limit).map(out),
    ...(upcoming.length
      ? {
          upcoming: upcoming.slice(0, limit).map(({ m, p }) => ({ ...out(m), startsAt: p.from.toISOString(), ...(p.until ? { endsAt: p.until.toISOString() } : {}), line: plannedLine(p, at) })),
          upcomingNote: "upcoming lists messages that aren't in force at this time but start within 12 hours, soonest first.",
        }
      : {}),
    plannedNote: PLANNED_NOTE,
    ...meta(snap),
  };
}

/** A pass or tunnel name as we compare it: lower case, without the part in brackets. */
const bareName = (n: string) => n.replace(/ \(.*\)$/, "").toLowerCase();
/** The row for a name on a road, else the only thing with that name. */
const rowFor = <T extends { name: string; road: string }>(rows: T[], name: string, road: string): T | undefined =>
  rows.find((r) => bareName(r.name) === name.toLowerCase() && r.road === road) ?? rows.find((r) => bareName(r.name) === name.toLowerCase());

/** What the ranking needs of a pass or tunnel row in trip_check's answer. */
interface TripRow { name: string; road: string; state: string; messages?: string[] | { text: string }[]; closesDuringTrip?: { effect: string } }

/** What trip_check says about which way to take, in one line. It never says a road is safe. */
function pickLine(r: Ranking, names: string[]): string {
  const row = (i: number) => r.ways.find((w) => w.index === i)!;
  const risk = (i: number) => {
    const k = row(i).risk;
    return k ? `${k.closure}% for a closure${k.convoy != null ? ` and ${k.convoy}% for convoy driving` : ""}` : "";
  };
  const state = (i: number) => row(i).state.replaceAll("_", " ");
  const [a, b] = r.about;
  const both = r.about.map((i) => names[i]).join(", ");
  const known = r.someUnknown ? " of the ways with a known status" : "";
  const warning = (i: number) => (row(i).possibly ? ` Statens vegvesen says it may ${row(i).possibly === "closed" ? "close" : "get convoy driving"}.` : "");
  const closing = (i: number) => {
    const c = row(i).reasons.find((x) => x.code === "planned_closure");
    return c && "name" in c ? ` But ${c.name} has a planned closure during the trip.` : "";
  };
  switch (r.basis) {
    case "risk":
      return `${names[a]} (${state(a)}) has the lowest risk${r.someWithoutRisk ? " of the ways Statens vegvesen gives a risk for" : known} right now: ${risk(a)} in the next ${RISK_HOURS} hours.`;
    case "status":
      return `${names[a]} has the best road status${r.someClosing ? " of the ways without a planned closure during the trip" : known} right now: ${state(a)}.${risk(a) ? ` Its risk is ${risk(a)} in the next ${RISK_HOURS} hours.` : ""}${warning(a)}${closing(a)}`;
    case "only":
      return `${names[a]} (${state(a)}) is the only one${known || " of the ways"} that isn't closed right now.${risk(a) ? ` Its risk is ${risk(a)} in the next ${RISK_HOURS} hours.` : ""}${warning(a)}${closing(a)}`;
    case "equal":
      return `No pick: ${both} have about the same risk right now: ${r.about.map((i) => `${names[i]} (${state(i)}) ${risk(i)}`).join("; ")}, in the next ${RISK_HOURS} hours.`;
    case "mixed":
      return `No clear pick: ${names[a]} (${state(a)}) has ${risk(a)}, and ${names[b]} (${state(b)}) has ${risk(b)} in the next ${RISK_HOURS} hours.`;
    case "no_risk":
      return `No pick: Statens vegvesen doesn't give a risk in percent for all of ${both}, so they can't be compared.${r.about.map((i) => (row(i).possibly ? ` It says ${names[i]} may ${row(i).possibly === "closed" ? "close" : "get convoy driving"}.` : "")).join("")}`;
    case "all_closed":
      return "No pick: every way is closed right now.";
    case "later":
      return `No pick: the departure is more than ${RISK_HOURS} hours away, and Statens vegvesen's risk covers only the next ${RISK_HOURS} hours. The ways are in order by their status now. Check again closer to leaving.`;
    default:
      return "No pick: the status of the ways that aren't closed is unknown right now.";
  }
}
const RANKING_NOTE = `Open roads come first, with or without a warning, and the one with the lowest risk leads. A closure risk counts twice as much as a convoy risk, and a warning adds a little, more when it is about weather, a slide, an accident or a stopped vehicle. Roads with convoy driving or closures now come after. It is not by driving time or distance, which vegmcp doesn't know. The risk covers only the next ${RISK_HOURS} hours. A low risk doesn't mean a road is safe.`;

/** The places in a trip_check question. With no roads to fall back on, a place we don't know is an input error. */
function tripPlaces(input: { from?: string; to?: string }, hasRoads: boolean) {
  const [fromName, toName] = [input.from?.trim(), input.to?.trim()];
  if (!fromName && !toName) {
    if (!hasRoads) throw new InputError("Give the places the trip goes between (from and to), or the roads it uses.");
    return null;
  }
  if (!fromName || !toName) throw new InputError("Give both from and to, or leave both out and give the roads.");
  const from = findPlace(fromName);
  const to = findPlace(toName);
  if (from && to) {
    if (from.id === to.id) throw new InputError("from and to are the same place.");
    return { from, to, unknown: [] };
  }
  const unknown = [...(from ? [] : [fromName]), ...(to ? [] : [toName])];
  if (!hasRoads) throw new InputError(`No coordinates for ${unknown.map((u) => `"${u}"`).join(" or ")}. Give the roads the trip uses instead, or two of these places: ${PLACES.map((p) => p.name).join(", ")}.`);
  return { from, to, unknown };
}

export async function tripCheck(input: { roads?: string[]; from?: string; to?: string; departure?: string; arrival?: string }, signal?: AbortSignal) {
  const given = (input.roads ?? []).map((r) => {
    const n = normaliseRoad(r);
    if (!n) throw new InputError(`Could not read the road "${r}". Use forms like E16, Rv7 or Fv55.`);
    return n;
  });
  const places = tripPlaces(input, given.length > 0);
  const between = places?.from && places.to ? { from: places.from, to: places.to } : null;
  const route = between ? routeBetween(between.from, between.to) : null;
  const snap = await getMessages(signal);
  const from = parseTime(input.departure, new Date());
  const to = parseTime(input.arrival, new Date(from.getTime() + 8 * 3600_000));
  if (to < from) throw new InputError("Arrival is before departure.");
  // The roads looked at: a known route's own, else the ones given. None given means every road in the area.
  const roads = route ? roadsOn(route) : given;
  const onRoads = (r: string) => !roads.length || roads.includes(r);
  /** Between the two places. A thing with no known place counts only when its road was given or is on the route. */
  const inArea = (points: LatLon[]) => !between || (points.length ? points.some((p) => onTheWay(between.from, between.to, p)) : roads.length > 0);
  const keepPass = (v: { name: string; road: string; lat?: number; lon?: number }) =>
    route
      ? route.ways.some((w) => w.pass && bareName(v.name) === w.pass.toLowerCase() && v.road === w.road)
      : onRoads(v.road) && inArea(placeOf(v));
  const keepTunnel = (v: { name: string; road: string; lat?: number; lon?: number }) =>
    route
      ? route.ways.some((w) => w.tunnels?.some((t) => bareName(v.name) === t.name.toLowerCase() && v.road === t.road))
      : onRoads(v.road) && inArea(v.lat != null && v.lon != null ? [{ lat: v.lat, lon: v.lon }] : []);
  const datex = datexOnly(snap);
  const tripMs = Math.max(0, to.getTime() - from.getTime());
  /** A planned closure that starts after departure and before arrival, as a field and a summary line. */
  const during = (next: Planned | undefined) =>
    next ? { closesDuringTrip: { ...nextClosureOut(next, from), line: `${plannedLine(next, from)} That is during this trip.` } } : {};
  const views = snap.web ? passViews(snap, from).filter(keepPass) : [];
  const window = snap.messages.filter((m) => activeDuring(m, from, to));
  const onRoute = mergeNotices(
    window.filter((m) => {
      if (!(roads.length ? m.roads.some((r) => roads.includes(r)) : m.roads.some((r) => /^(E|Rv)\d/.test(r)))) return false;
      // A pass's own status row has no place: it goes with its pass.
      if (between && m.recordType === "webPassStatus") return views.some((v) => v.name === m.locationText && m.roads.includes(v.road));
      return inArea(m.points);
    }),
  );
  const passes = snap.web
    ? views.map((v) => {
        const row = snap.web!.passes.find((w) => webPassId(w) === v.id);
        const next = row && v.state !== "closed" && v.state !== "winter_closed" ? passNextClosure(row, datex, from, tripMs) : undefined;
        return { id: v.id, name: v.name, road: v.road, state: v.state, summary: v.summary, messages: v.messages.map((m) => m.text), page: v.page, lat: v.lat, lon: v.lon, ...during(next) };
      })
    : PASSES.filter((p) => keepPass({ name: p.name, road: p.road, ...p.point })).map((p) => {
        const ms = messagesForPass(p, window.filter((m) => m.roads.includes(p.road)));
        const state = stateFrom(ms);
        return { name: p.name, road: p.road, state, summary: STATE_TEXT[state] };
      });
  // Tunnels as they are at departure, with DATEX closures on top and a planned closure that starts on the way.
  const tunnels = snap.web?.tunnels
    ? tunnelAnswerViews(snap.web, datex, from, tripMs)
        .filter(keepTunnel)
        .map(({ nextClosure, ...t }) => ({ ...t, ...(nextClosure ? { closesDuringTrip: { ...nextClosure, line: `${nextClosure.line} That is during this trip.` } } : {}) }))
    : undefined;
  const blocking = onRoute.filter(couldStop);
  const aside = onRoute.filter(listedOnly).length;
  const closesOnTheWay = [...passes, ...(tunnels ?? [])].filter((x) => "closesDuringTrip" in x && x.closesDuringTrip).map((x) => x.name);
  const onTheWayLine = closesOnTheWay.length ? ` Planned closures start during the trip at: ${closesOnTheWay.join(", ")}.` : "";
  const asideLine = aside ? ` ${aside} more ${aside === 1 ? "notice is" : "notices are"} about ramps or animals: listed, not counted.` : "";
  // What this check couldn't see: a "no closures" verdict must not read as "all clear" for those.
  const noTunnels = !!snap.web && !snap.web.tunnels;
  const missing = snap.web?.pilotPassesMissing;
  const missingHere = missing?.passes.filter((p) => (route ? keepPass(p) : onRoads(p.road) && inArea(placeOf(p)))) ?? [];
  const passRows: TripRow[] = passes;
  const tunnelRows: TripRow[] = tunnels ?? [];
  // A route's passes and tunnels that no source lists right now: we know they are on the way, so say so.
  const unlisted = route
    ? route.ways.flatMap((w) => [
        ...(w.pass && !rowFor(passRows, w.pass, w.road) && !missingHere.some((p) => bareName(p.name) === w.pass!.toLowerCase()) ? [`${w.pass} (${w.road})`] : []),
        ...(noTunnels ? [] : (w.tunnels ?? []).filter((t) => !rowFor(tunnelRows, t.name, t.road)).map((t) => `${t.name} (${t.road})`)),
      ])
    : [];
  const gaps = [
    ...(noTunnels ? ["tunnels on these roads"] : []),
    ...missingHere.map((p) => `${p.name} (${p.road})`),
    ...new Set(unlisted),
    ...(missing?.reason === "unread" && !route ? ["passes that only vegvesen.no lists"] : []),
  ];
  const notChecked = gaps.length ? ` Not checked: ${gaps.join(", ")}, because their source isn't available right now. Their status is unknown, not open.` : "";
  const ranked = route
    ? (() => {
        const names = route.ways.map((w) => (w.pass ? `${w.road} ${w.pass}` : `${w.road} (${(w.tunnels ?? []).map((t) => t.name).join(", ")})`));
        const parts = route.ways.map((w) => {
          const pass = w.pass ? rowFor(passRows, w.pass, w.road) : undefined;
          const forecast = w.pass ? rowFor(views, w.pass, w.road)?.forecast : undefined;
          const own = (w.tunnels ?? []).map((t) => ({ ...t, row: rowFor(tunnelRows, t.name, t.road) }));
          const closing = [pass, ...own.map((t) => t.row)].find((x) => ["closed", "winter_closed"].includes(x?.closesDuringTrip?.effect ?? ""));
          const rank: RankWay = {
            state: w.pass ? pass?.state ?? "unknown" : null,
            risk: forecast ? { closure: forecast.closureRiskPercent, convoy: forecast.convoyRiskPercent } : null,
            ...(forecast?.possibly ? { possibly: forecast.possibly } : {}),
            notices: [pass, ...own.map((t) => t.row)].flatMap((x) => (x?.state === "caution" ? (x.messages ?? []).map((m) => (typeof m === "string" ? m : m.text)) : [])),
            tunnels: own.map((t) => ({ name: t.name, state: t.row?.state ?? "unknown" })),
            ...(closing ? { closesSoon: closing.name } : {}),
          };
          return { w, rank, own };
        });
        const ranking = rankWays(parts.map((p) => p.rank), { now: Date.now(), departure: from.getTime() });
        const line = pickLine(ranking, names);
        return {
          line,
          fields: {
            route: route.slug,
            pick: ranking.pick == null ? null : names[ranking.pick],
            pickBasis: ranking.basis,
            pickLine: line,
            riskHours: RISK_HOURS,
            rankingNote: RANKING_NOTE,
            ways: ranking.ways.map(({ index, state, risk, reasons }, i) => ({
              rank: i + 1,
              way: names[index],
              road: parts[index].w.road,
              ...(parts[index].w.pass ? { pass: parts[index].w.pass } : {}),
              state,
              ...(risk ? { closureRiskPercent: risk.closure, ...(risk.convoy != null ? { convoyRiskPercent: risk.convoy } : {}) } : {}),
              tunnels: parts[index].rank.tunnels,
              reasons,
            })),
          },
        };
      })()
    : null;
  const area = between ? `between ${between.from.name} and ${between.to.name}` : "";
  const where = between && !route && !roads.length ? `on E and Rv roads ${area}` : "on these roads";
  const scopeNote = route
    ? `Covers the ways over the mountains ${area} that vegmcp knows, with their passes and tunnels, and messages on those roads ${area}.${given.length ? " All the ways are here, not only the roads you gave." : ""}`
    : between
      ? `Covers ${roads.length ? `the roads ${roads.join(", ")}` : "passes and tunnels on every road, and messages on E and Rv roads,"} in the area ${area}.${roads.length ? "" : " The trip may not use all of them: give the roads too to narrow it. Anything without a known place is left out."}`
      : `Covers these road numbers in all of Norway, so it can include places far from the trip.${places?.unknown.length ? ` No coordinates for ${places.unknown.join(" or ")}, so from and to weren't used.` : " Give from and to to narrow it to the trip."}`;
  return {
    window: { from: from.toISOString(), to: to.toISOString() },
    ...(between ? { from: between.from.name, to: between.to.name } : {}),
    roads,
    verdict:
      (ranked ? `${ranked.line} ` : "") +
      (blocking.length
        ? `${blocking.length} ${blocking.length === 1 ? "message" : "messages"} ${where} could stop or delay the trip. Check ${blocking.length === 1 ? "it" : "them"} before you leave.${onTheWayLine}`
        : `No closures or convoy driving reported ${where} for this window.${onTheWayLine}`) +
      asideLine +
      notChecked,
    scopeNote,
    ...(ranked ? ranked.fields : {}),
    ...(gaps.length ? { notChecked: gaps } : {}),
    passes: [...passes, ...missingHere.map((p) => ({ id: `vegvesen-${p.id}`, name: p.name, road: p.road, state: "unknown" as const, summary: unknownPassSummary(p.name, missing!), messages: [] }))],
    ...(noTunnels ? { tunnelsUnavailable: TUNNELS_UNAVAILABLE_NOTE } : {}),
    ...(tunnels ? { tunnels } : {}),
    ...(tunnels && snap.web?.tunnelsFallback?.statusUnknown
      ? { tunnelsStatusUnknown: true, tunnelsNote: tunnelUnknownNote(snap.web.tunnelsFetchedAt ?? snap.fetchedAt, tunnels.filter((t) => t.state !== "unknown").length, from.getTime()) }
      : {}),
    messages: onRoute.sort((a, b) => Number(couldStop(b)) - Number(couldStop(a)) || effectRank(a.effect) - effectRank(b.effect)).slice(0, 40).map(out),
    plannedNote: PLANNED_NOTE,
    note: "Messages describe reported conditions, not forecasts. Closures and convoys can start at short notice.",
    ...meta(snap),
  };
}

/** Where a pass is: its own place, else the curated point for the same pass. */
function placeOf(p: { name: string; road: string; lat?: number; lon?: number }): LatLon[] {
  if (p.lat != null && p.lon != null) return [{ lat: p.lat, lon: p.lon }];
  const c = PASSES.find((x) => x.road === p.road && bareName(x.name) === bareName(p.name));
  return c ? [c.point] : [];
}

/** A pilot pass keeps the curated id (e.g. "hardangervidda") when it is the same pass, so ids stay stable. */
const TUNNEL_TEXT: Record<PassState, string> = {
  open: "No closure reported. Check conditions before you drive.",
  caution: "Open, with messages that may slow you down.",
  intermittent_closures: "Closed at times. Expect waits.",
  convoy: "Convoy driving.",
  closed: "Closed. Find another route or wait for it to open.",
  winter_closed: "Closed for the season.",
};

/**
 * Tunnel views. With DATEX messages and a time, a closure in force names the source and when
 * it lifts, and an open tunnel gets nextClosure when a planned DATEX closure starts within the
 * horizon (12 hours unless asked), named in its summary too.
 */
function tunnelViews(tunnels: WebTunnel[], datex: RoadMessage[] = [], at = new Date(), horizonMs = NEXT_CLOSURE_MS) {
  return tunnels
    .map((t) => {
      const state = stateFromWeb(t);
      const next = state !== "closed" && state !== "winter_closed" ? tunnelNextClosure(t, datex, at, horizonMs) : undefined;
      const listText = joinNotes(t.status, t.notes);
      const mismatch = !t.datexClosure ? closingTimeMismatch(listText, next) : null;
      return {
        id: `tunnel-${t.id}`,
        kind: "tunnel" as const,
        name: t.name,
        road: t.roadId ?? t.road,
        state,
        summary: summaryWith(TUNNEL_TEXT, state, next, at),
        messages: t.datexClosure
          ? [{ effect: t.effect ?? undefined, place: t.name, text: t.datexClosure.text, source: DATEX_SOURCE, ...(t.datexClosure.reopens ? { until: t.datexClosure.reopens } : {}) }]
          : [{ effect: t.effect ?? undefined, place: t.name, text: listText }],
        ...(t.datexClosure ? { closedBy: "datex" as const, ...(t.datexClosure.reopens ? { reopens: t.datexClosure.reopens } : {}) } : {}),
        ...(next ? { nextClosure: nextClosureOut(next, at) } : {}),
        ...(mismatch ? { timeCheck: mismatch } : {}),
        page: t.url,
        ...(t.lat != null && t.lon != null ? { lat: t.lat, lon: t.lon } : {}),
      };
    })
    .sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state] || a.name.localeCompare(b.name, "nb"));
}

const UNKNOWN_TUNNEL_TEXT =
  "Status unknown: vegvesen.no's tunnel list is out of date, and Statens vegvesen's traffic messages name no closure for this tunnel now. That doesn't mean it is open.";

/**
 * The tunnels for an answer. Normally the list, with DATEX closures in force on top (closed wins).
 * Once the list is too old to trust (tunnelsFallback.statusUnknown), its names only: a tunnel is
 * closed where a DATEX closure in force names it, and "unknown" otherwise, with what the old list
 * last said in lastListed. A tunnel is never called open on an old list or on DATEX alone.
 */
function tunnelAnswerViews(web: NonNullable<Snapshot["web"]>, datex: RoadMessage[], at: Date, horizonMs = NEXT_CLOSURE_MS) {
  const listed = web.tunnels ?? [];
  if (!web.tunnelsFallback?.statusUnknown) return tunnelViews(tunnelsWithMessages(listed, datex, at).tunnels, datex, at, horizonMs);
  const listedAt = new Date(web.tunnelsFetchedAt ?? 0).toISOString();
  const old = new Map(listed.map((t) => [`tunnel-${t.id}`, t]));
  const bare = listed.map((t) => ({ ...t, status: "", notes: [], effect: null }));
  return tunnelViews(tunnelsWithMessages(bare, datex, at).tunnels, datex, at, horizonMs)
    .map((v) => {
      const o = old.get(v.id);
      const lastListed = o ? { text: joinNotes(o.status, o.notes), at: listedAt } : undefined;
      if (v.closedBy === "datex") return { ...v, ...(lastListed ? { lastListed } : {}) };
      return {
        ...v,
        state: "unknown" as const,
        summary: v.nextClosure ? `${UNKNOWN_TUNNEL_TEXT} ${v.nextClosure.line}` : UNKNOWN_TUNNEL_TEXT,
        messages: [],
        ...(lastListed ? { lastListed } : {}),
      };
    })
    .sort((a, b) => (a.state === "unknown" ? 1 : 0) - (b.state === "unknown" ? 1 : 0) || a.name.localeCompare(b.name, "nb"));
}

/** What to tell the user when the tunnel list is too old to show statuses: only published closures are covered. */
export function tunnelUnknownNote(fetchedAt: number, closedNow: number, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - fetchedAt) / 60_000));
  const age = min < 90 ? `${min} minutes` : `${Math.round(min / 6) / 10} hours`;
  const closed = closedNow === 1 ? " One tunnel is closed by such a message now." : closedNow > 1 ? ` ${closedNow} tunnels are closed by such messages now.` : " None names a tunnel on the list now.";
  return `vegvesen.no's tunnel list hasn't been read since ${new Date(fetchedAt).toISOString()}, ${age} ago, so tunnel statuses are unknown. Only closures that Statens vegvesen publishes in its DATEX traffic messages are covered: a tunnel they don't name shows as unknown, not open.${closed} Check https://www.vegvesen.no/trafikk/ before driving.`;
}

/** What to tell the user when the tunnel list is older than usual: how old, and what was done about it. */
export function tunnelFallbackNote(fetchedAt: number, closedByMessage: number, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - fetchedAt) / 60_000));
  const age = min < 90 ? `${min} minutes` : `${Math.round(min / 6) / 10} hours`;
  const closed = closedByMessage === 1 ? " One tunnel is shown closed because of such a message." : closedByMessage > 1 ? ` ${closedByMessage} tunnels are shown closed because of such messages.` : "";
  return `vegvesen.no's tunnel list couldn't be read for a while: this list is from ${new Date(fetchedAt).toISOString()}, ${age} old. Any closure in force now in Statens vegvesen's DATEX traffic messages that names a tunnel is applied on top, and a tunnel shown closed stays closed.${closed} Check https://www.vegvesen.no/trafikk/ before driving.`;
}

/** Status of the tunnels vegvesen.no lists on its traffic page (about 40). Pilot source only for now. */
export async function tunnelStatus(input: { tunnel?: string; roads?: string[] }, signal?: AbortSignal) {
  const snap = await getMessages(signal);
  if (!snap.web?.tunnels) {
    throw new Error("Tunnel status isn't available right now. It comes from vegvesen.no's tunnel list, read every 15 minutes; check https://www.vegvesen.no/trafikk/ directly.");
  }
  // DATEX closures in force now go on top of the list (closed wins), checked at the time of asking,
  // since a night closure starts and ends between the list's reads.
  const at = new Date();
  const datex = datexOnly(snap);
  let tunnels = tunnelAnswerViews(snap.web, datex, at);
  if (input.roads?.length) {
    const roads = input.roads.map((r) => normaliseRoad(r) ?? r);
    tunnels = tunnels.filter((t) => roads.includes(t.road));
  }
  if (input.tunnel) {
    const q = input.tunnel.trim().toLowerCase();
    const hit = tunnels.filter((t) => t.id === q || t.name.toLowerCase() === q);
    const found = hit.length ? hit : tunnels.filter((t) => t.name.toLowerCase().includes(q));
    if (!found.length) throw new InputError(`No tunnel called "${input.tunnel}" on vegvesen.no's tunnel list. Leave tunnel empty to see all.`);
    tunnels = found;
  }
  const fetchedAt = snap.web.tunnelsFetchedAt ?? snap.fetchedAt;
  const fallback = snap.web.tunnelsFallback;
  const staleFields = !fallback
    ? {}
    : fallback.statusUnknown
      ? {
          stale: true,
          // For clients that poll: statuses are unknown, and only DATEX closures are covered.
          statusUnknown: true,
          coverage: "datex_closures_only" as const,
          staleNote: tunnelUnknownNote(fetchedAt, tunnels.filter((t) => t.state !== "unknown").length),
        }
      : { stale: true, staleNote: tunnelFallbackNote(fetchedAt, fallback.closedByMessage) };
  return {
    tunnels,
    tunnelsFetchedAt: new Date(fetchedAt).toISOString(),
    ...staleFields,
    note: "Covers the tunnels vegvesen.no lists on its traffic page, not every tunnel in Norway. A closure in force in Statens vegvesen's DATEX traffic messages that names a tunnel closes it here too (closedBy: datex, with when it lifts), and nextClosure (also in the summary) says when a planned one starts within 12 hours. timeCheck says when vegvesen.no's list names another closing time than the traffic messages. Other tunnel closures show in road_messages.",
    plannedNote: PLANNED_NOTE,
    ...meta(snap),
  };
}

/** Curated id only when the page name is that pass's own name or keyword, so a nearby stretch (Gardli - Bygdin) keeps its own id. */
function webPassId(w: WebPass): string {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s*[-–—]\s*/g, "-");
  const name = norm(w.name);
  const road = w.roadId ?? w.road;
  const c = PASSES.find(
    (p) => p.road === road && (p.id === name || norm(p.name) === name || p.keywords.includes(name)),
  );
  return c ? c.id : `vegvesen-${w.id}`;
}

/** Every pass the current source knows, as one shape. The pilot source lists more passes than the curated list. */
function passViews(snap: Snapshot, at: Date): PassView[] {
  if (snap.web) {
    const datex = datexOnly(snap);
    return snap.web.passes.map((w) => {
      const state = stateFromWeb(w);
      const next = state !== "closed" && state !== "winter_closed" ? passNextClosure(w, datex, at) : undefined;
      return {
        id: webPassId(w),
        name: w.name,
        road: w.roadId ?? w.road,
        state,
        summary: summaryWith(STATE_TEXT, state, next, at),
        ...(next ? { nextClosure: nextClosureOut(next, at) } : {}),
        messages: [webMessage(w)],
        page: w.url,
        ...(w.lat != null && w.lon != null ? { lat: w.lat, lon: w.lon } : {}),
        ...(w.heavyVehicles ? { heavyVehicles: w.heavyVehicles } : {}),
        ...(w.forecast ? { forecast: w.forecast } : {}),
        // Most passes were read at passesFetchedAt; one that only vegvesen.no's list gives has its own time.
        ...(w.source !== "datex" && snap.passFeed?.pilotAt ? { readAt: new Date(snap.passFeed.pilotAt).toISOString() } : {}),
      };
    });
  }
  const active = snap.messages.filter((m) => activeAt(m, at));
  return PASSES.map((p) => curatedView(p, active, snap.messages, at));
}

export async function passChanges(input: { since?: string; passes?: string[] }, signal?: AbortSignal) {
  // Never from the saved copy: it can be older than the caller's cursor, and would show a change backwards.
  const snap = await getMessages(signal, { saved: false });
  const at = new Date(snap.fetchedAt);
  let views = passViews(snap, new Date());
  if (input.passes?.length) {
    const wanted = input.passes.map((q) => q.trim().toLowerCase()).filter(Boolean);
    const ids = new Set(wanted.map((q) => findPass(q)?.id).filter(Boolean) as string[]);
    views = views.filter((v) => ids.has(v.id) || wanted.some((q) => v.id === q || v.name.toLowerCase().includes(q)));
    if (!views.length) throw new InputError(`None of these passes are known: ${input.passes.join(", ")}. Call list_mountain_passes to see the names.`);
  }
  const cursor = encodeCursor(at, views);
  const base = {
    checkedAt: at.toISOString(),
    cursor,
    nextCheck: snap.web && !feedOk(snap) ? "The pilot source refreshes every 15 minutes, so checking more often finds nothing new." : "Checking every 5 to 15 minutes is plenty.",
  };
  if (!input.since) {
    return {
      ...base,
      since: null,
      changes: [],
      note: "First check: this is the starting point. Call pass_changes again later with this cursor as `since` to get only what changed. Current state is in mountain_pass_status.",
      watching: views.length,
      ...meta(snap),
    };
  }
  const before = decodeCursor(input.since);
  const scope = new Set(views.map((v) => v.id));
  // With a pass filter, only compare passes in that filter.
  if (input.passes?.length) for (const id of [...before.passes.keys()]) if (!scope.has(id)) before.passes.delete(id);
  const changes = diffPasses(before.passes, views);
  return { ...base, since: before.at, changes, unchanged: views.length - changes.filter((c) => c.kind !== "no_longer_listed").length, ...meta(snap) };
}

/** One pass or tunnel as the history log stores it. */
export interface HistoryItem {
  kind: "pass" | "tunnel";
  id: string;
  name: string;
  road: string;
  state: string;
  /** Vegvesen's text for the item, joined as the tools show it. */
  text: string;
  /** Where the status came from: the DATEX pass feed, the vegvesen.no pilot read, or DATEX traffic messages. */
  source: "datex" | "pilot" | "datex-messages";
  heavyVehicles?: string;
  forecast?: PassView["forecast"];
  /** Where the item is, when the source says: the pass and tunnel pages fetch the weather there. */
  lat?: number;
  lon?: number;
}

/**
 * Every pass and tunnel the current source knows, for the history log (agent/schedules/road-history.ts).
 * Null on sample data, which must never be logged as history.
 */
export async function historyItems(signal?: AbortSignal): Promise<{ items: HistoryItem[]; tunnelsRead: boolean } | null> {
  // The log records what was read now, so it never uses the saved copy of an earlier read.
  const snap = await getMessages(signal, { saved: false });
  if (snap.demo) return null;
  const views = passViews(snap, new Date());
  const passes: HistoryItem[] = views.map((v, i) => {
    const w = snap.web?.passes[i]; // passViews keeps the web list's order
    return {
      kind: "pass",
      id: v.id,
      name: v.name,
      road: v.road,
      state: v.state,
      text: v.messages.map((m) => m.text).join(" | "),
      source: w ? (w.source === "datex" ? "datex" : "pilot") : "datex-messages",
      ...(v.heavyVehicles ? { heavyVehicles: v.heavyVehicles } : {}),
      ...(v.forecast ? { forecast: v.forecast } : {}),
      ...(v.lat != null && v.lon != null ? { lat: v.lat, lon: v.lon } : {}),
    };
  });
  // An old tunnel list with DATEX closures on top is for answers only: logging it would record changes nobody read.
  const tunnelsRead = !!snap.web?.tunnels && !snap.web.tunnelsFallback;
  const tunnels: HistoryItem[] = tunnelsRead
    ? tunnelViews(snap.web!.tunnels!).map((t) => ({
        kind: "tunnel",
        id: t.id,
        name: t.name,
        road: t.road,
        state: t.state,
        text: t.messages.map((m) => m.text).join(" | "),
        source: "pilot",
        ...(t.lat != null && t.lon != null ? { lat: t.lat, lon: t.lon } : {}),
      }))
    : [];
  return { items: [...passes, ...tunnels], tunnelsRead };
}

// ---- crossing_window ----

/** Passes that can stand in for each other on the same trip, east to west across southern Norway. */
const ALTERNATIVES: string[][] = [["hardangervidda", "haukelifjell", "hemsedalsfjellet", "filefjell"]];

/** The interior points along the pass where MET is asked: the high part, not the valleys at the ends. */
function weatherPoints(row: WebPass | undefined, view: PassView): LatLon[] {
  const pts = row?.points ?? [];
  if (pts.length >= 5) return [pts[1], pts[2], pts[3]];
  if (pts.length) return pts.slice(0, 3);
  if (view.lat != null && view.lon != null) return [{ lat: view.lat, lon: view.lon }];
  const c = findPass(view.id);
  return c ? [c.point] : [];
}

export async function crossingWindow(
  input: { pass: string; leave_after?: string; leave_before?: string; minutes_to_pass?: number; minutes_over?: number; daylight?: Daylight; since?: string },
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
) {
  const snap = await getMessages(signal);
  const now = new Date();
  const views = passViews(snap, now);
  const q = input.pass.trim().toLowerCase();
  const curated = curatedPass(snap, q);
  const view =
    views.find((v) => v.id === (curated?.id ?? q)) ??
    views.find((v) => v.name.toLowerCase() === q) ??
    views.find((v) => v.name.toLowerCase().includes(q));
  if (!view) throw new InputError(`Unknown pass "${input.pass}". Call list_mountain_passes to see the names.`);
  const row = snap.web?.passes.find((w) => webPassId(w) === view.id);

  const leaveAfter = parseTime(input.leave_after, now);
  const latest = now.getTime() + HORIZON_HOURS * 3_600_000;
  const leaveBefore = parseTime(input.leave_before, new Date(Math.min(latest, leaveAfter.getTime() + 24 * 3_600_000)));
  if (leaveBefore <= leaveAfter) throw new InputError("leave_before must be after leave_after.");
  if (leaveAfter.getTime() > latest) throw new InputError(`The forecast only ranks departures up to ${HORIZON_HOURS} hours ahead. Leave leave_after empty or earlier; the outlook still covers the week.`);
  const opts: CrossingOptions = {
    now,
    leaveAfter: new Date(Math.max(leaveAfter.getTime(), now.getTime() - 30 * 60_000)),
    leaveBefore: new Date(Math.min(leaveBefore.getTime(), latest)),
    minutesToPass: input.minutes_to_pass ?? 0,
    minutesOver: input.minutes_over ?? 45,
    daylight: input.daylight ?? "preferred",
  };

  const at = weatherPoints(row, view);
  const forecasts = (await Promise.all(at.map((p) => loadPointForecast(p.lat, p.lon, fetcher)))).filter((f): f is PointForecast => !!f);
  const passNow = { state: view.state, ...(view.forecast ? { forecast: view.forecast } : {}) };
  const centre = at[0] ?? { lat: 61, lon: 8 };
  const hours = scoreHours(mergeHours(forecasts, centre), now, passNow, opts.daylight);
  const best = pickDepartures(hours, opts);
  const avoid = avoidWindows(hours, opts);
  const days = outlook(forecasts, now);

  const group = ALTERNATIVES.find((g) => g.includes(view.id));
  const alternatives = (group ?? [])
    .filter((id) => id !== view.id)
    .map((id) => views.find((v) => v.id === id))
    .filter((v): v is PassView => !!v)
    .map((v) => ({ id: v.id, name: v.name, road: v.road, state: v.state, summary: v.summary, ...(v.forecast ? { forecast: v.forecast } : {}) }));

  const seen = input.since ? decodeSeen(input.since) : null;
  if (input.since && !seen) throw new InputError("Could not read `since`. Use the cursor from your last crossing_window call.");
  const changes = seen ? changesSince(seen, view.id, days, best[0], fmtOsloDay, fmtOsloTime) : undefined;

  const result = {
    pass: { id: view.id, name: view.name, road: view.road, state: view.state, summary: view.summary, ...(view.page ? { page: view.page } : {}), ...(view.forecast ? { forecast: view.forecast } : {}) },
    checkedAt: now.toISOString(),
    window: { leaveAfter: opts.leaveAfter.toISOString(), leaveBefore: opts.leaveBefore.toISOString(), minutesToPass: opts.minutesToPass, minutesOver: opts.minutesOver, daylight: opts.daylight },
    weatherAvailable: forecasts.length > 0,
    best,
    avoid,
    hours: hours.filter((h) => Date.parse(h.time) + 3_600_000 > now.getTime() && Date.parse(h.time) < latest),
    outlook: days,
    ...(changes ? { changes, since: new Date(seen!.at).toISOString() } : {}),
    cursor: encodeSeen(view.id, now, days, best[0]),
    alternatives,
    webcams: view.page
      ? { page: view.page, note: "Statens vegvesen's webcams along the pass are on its page for the pass. Webcam images: Statens vegvesen (NLOD)." }
      : { page: "https://www.vegvesen.no/trafikk/", note: "Statens vegvesen's webcams are on https://www.vegvesen.no/trafikk/. Webcam images: Statens vegvesen (NLOD)." },
    weatherPoints: forecasts.map((f) => ({ lat: f.lat, lon: f.lon, altitudeM: f.altitude, forecastMadeAt: f.updatedAt })),
    thresholds: THRESHOLDS,
    weatherSource: MET_CREDIT,
    caution:
      "This ranks times by MET's forecast and Statens vegvesen's own closure risk. It does not say a crossing is safe. Mountain weather changes fast and closures can come at short notice: check https://www.vegvesen.no/trafikk/ or call 175 before you drive, and carry winter gear.",
    ...meta(snap),
  };
  return { ...result, text: crossingText(result) };
}

// ---- heavy_vehicles ----

/** Winter rules for vehicles over 3,500 kg in the reader's language, and for one pass its road class and height limits. */
export async function heavyVehicles(
  input: { pass?: string; language?: HeavyLang },
  signal?: AbortSignal,
  fetcher: typeof fetch = fetch,
) {
  const lang: HeavyLang = input.language ?? "en";
  const general = {
    language: lang,
    rules: heavyRules(lang),
    guide: GUIDES[lang],
    guides: GUIDE_INDEX,
    translationNote: TRANSLATED_NOTE[lang],
    roadLists: { url: ROAD_LISTS_EN_URL, norwegian: ROAD_LISTS_URL, note: "The road lists (veglister) are the regulation for weight and length, in Norwegian only. They always come before map data." },
  };
  if (!input.pass?.trim()) {
    const result = { ...general, checkedAt: new Date().toISOString() };
    return { ...result, text: heavyText(result) };
  }

  const snap = await getMessages(signal);
  const views = passViews(snap, new Date());
  const q = input.pass.trim().toLowerCase();
  const curated = curatedPass(snap, q);
  const view =
    views.find((v) => v.id === (curated?.id ?? q)) ??
    views.find((v) => v.name.toLowerCase() === q) ??
    views.find((v) => v.name.toLowerCase().includes(q));
  if (!view) throw new InputError(`Unknown pass "${input.pass}". Call list_mountain_passes to see the names.`);
  const row = snap.web?.passes.find((w) => webPassId(w) === view.id);
  const points: LatLon[] = row?.points?.length
    ? row.points
    : view.lat != null && view.lon != null
      ? [{ lat: view.lat, lon: view.lon }]
      : curated
        ? [curated.point]
        : [];
  const road = await loadHeavyFacts(view.road, points, fetcher);
  const result = {
    ...general,
    pass: {
      id: view.id,
      name: view.name,
      road: view.road,
      state: view.state,
      summary: view.summary,
      ...(view.heavyVehicles ? { heavyVehicles: view.heavyVehicles } : {}),
      ...(view.page ? { page: view.page } : {}),
    },
    ...(road
      ? {
          roadData: road,
          ...(road.counties.some((c) => NORTHERN_COUNTIES.includes(c)) ? { northernTreadPeriod: "This pass is in Nordland, Troms or Finnmark: 5 mm tread from 16 October to 30 April." } : {}),
          roadDataSource: { title: "NVDB, Statens vegvesen's road database", url: "https://nvdb.no/", credit: NVDB_CREDIT },
        }
      : { roadDataUnavailable: "NVDB, Statens vegvesen's road database, didn't answer just now, so road class and height limits are missing. Check the road lists." }),
    checkedAt: new Date().toISOString(),
    ...meta(snap),
  };
  return { ...result, text: heavyText(result) };
}

// Pass summaries already end with a full stop, so trim it before adding one of our own.
const sentence = (s: string) => s.replace(/[.\s]+$/, "");

function fmtNum(n: number) {
  return String(n).replace(".", ",");
}

function heavyText(r: {
  rules: HeavyRule[];
  guide: Source;
  translationNote: string;
  roadLists: { url: string };
  pass?: { name: string; road: string; summary: string; heavyVehicles?: string; page?: string };
  roadData?: HeavyFacts;
  northernTreadPeriod?: string;
  roadDataUnavailable?: string;
}): string {
  const lines: string[] = [];
  if (r.pass) {
    lines.push(`${r.pass.name} (${r.pass.road}): ${sentence(r.pass.summary)}.${r.pass.heavyVehicles ? ` Heavy vehicles: ${r.pass.heavyVehicles}.` : ""}`);
    const d = r.roadData;
    if (d) {
      const parts = [
        d.maxTonnes != null ? `up to ${fmtNum(d.maxTonnes)} t total weight` : "",
        d.maxLengthM != null ? `vehicles up to ${fmtNum(d.maxLengthM)} m long` : "",
        d.lowestHeightM != null ? `lowest height ${fmtNum(d.lowestHeightM)} m${d.heights[0]?.name ? ` (${d.heights[0].name})` : ""}` : "no height limits found",
      ].filter(Boolean);
      lines.push(`Road data (NVDB): ${parts.join(", ")}. Check the road lists before you drive: ${r.roadLists.url}`);
      for (const c of d.classes.filter((c) => c.winterClass)) lines.push(`Winter class ${c.winterClass}${c.winterFrom ? ` from ${c.winterFrom}` : ""}${c.winterTo ? ` to ${c.winterTo}` : ""}${c.stretch ? ` (${c.stretch})` : ""}.`);
      if (r.northernTreadPeriod) lines.push(r.northernTreadPeriod);
    } else if (r.roadDataUnavailable) lines.push(r.roadDataUnavailable);
    if (r.pass.page) lines.push(`Statens vegvesen's page: ${r.pass.page}`);
    lines.push("");
  }
  for (const rule of r.rules) lines.push(`- ${rule.text} Source: ${rule.source.url}`);
  lines.push("", `${r.translationNote} ${r.guide.title}: ${r.guide.url}`);
  return lines.join("\n");
}

// ---- pass_profile ----

/** Passes with their line from DATEX, for measuring their profiles ahead of time (agent/schedules/road-history.ts). */
export function profileTargets(snap: Snapshot): { id: string; road: string; points: LatLon[] }[] {
  return (snap.web?.passes ?? [])
    .filter((w) => (w.points?.length ?? 0) >= 2)
    .map((w) => ({ id: webPassId(w), road: w.roadId ?? w.road, points: w.points! }));
}

const SIDE_NAME: Record<Side, string> = { north: "north", south: "south", east: "east", west: "west" };

/** The steeper of the two climbs: what a driver has to cope with, whichever way they go. */
const steepestOf = (p: PassProfile) => Math.max(p.sides[0].steepestPct, p.sides[1].steepestPct);

/** Is `b` clearly gentler than `a`: a full percentage point less steep, or three fewer hairpins and no steeper. */
function gentler(a: PassProfile, b: PassProfile): boolean {
  const da = steepestOf(a);
  const db = steepestOf(b);
  return db <= da - 1 || (b.hairpins <= a.hairpins - 3 && db <= da);
}

/** How steep and winding a pass is, from NVDB's road line, and a gentler pass for the same trip where we know one. */
export async function passProfile(input: { pass: string }, signal?: AbortSignal, fetcher: typeof fetch = fetch, opts: { live?: boolean } = {}) {
  const snap = await getMessages(signal);
  const views = passViews(snap, new Date());
  const q = input.pass.trim().toLowerCase();
  const curated = curatedPass(snap, q);
  const view =
    views.find((v) => v.id === (curated?.id ?? q)) ??
    views.find((v) => v.name.toLowerCase() === q) ??
    views.find((v) => v.name.toLowerCase().includes(q));
  if (!view) throw new InputError(`Unknown pass "${input.pass}". Call list_mountain_passes to see the names.`);
  const pointsOf = (id: string) => snap.web?.passes.find((w) => webPassId(w) === id)?.points ?? [];
  // Measured live at most once per pass at a time; page views that come meanwhile share that one
  // measurement, and one that gives up early leaves it to finish and be stored for the next view.
  const found = await profileOrGap(view.id, view.road, pointsOf(view.id), { live: opts.live ?? true, fetcher });
  const profile = "profile" in found ? found.profile : null;
  const gap = "gap" in found ? found.gap : null;

  const group = ALTERNATIVES.find((g) => g.includes(view.id));
  const others = await Promise.all(
    (group ?? [])
      .filter((id) => id !== view.id)
      .map((id) => views.find((v) => v.id === id))
      .filter((v): v is PassView => !!v)
      .map(async (v) => ({ view: v, profile: await loadProfile(v.id, v.road, pointsOf(v.id), { live: false, fetcher }) })),
  );
  const known = others.filter((o): o is { view: PassView; profile: PassProfile } => !!o.profile);
  const best = profile
    ? known.filter((o) => gentler(profile, o.profile)).sort((x, y) => steepestOf(x.profile) - steepestOf(y.profile) || x.profile.hairpins - y.profile.hairpins)[0]
    : undefined;
  const summary = (v: PassView, p: PassProfile) => ({
    id: v.id,
    name: v.name,
    road: v.road,
    state: v.state,
    summary: v.summary,
    steepestPct: steepestOf(p),
    hairpins: p.hairpins,
    highestM: p.highestM,
    lengthKm: p.lengthKm,
  });

  const result = {
    pass: { id: view.id, name: view.name, road: view.road, state: view.state, summary: view.summary, ...(view.page ? { page: view.page } : {}) },
    ...(profile
      ? { profile }
      : { profileGap: gap!, profileUnavailable: PROFILE_GAP_TEXT[gap!] }),
    ...(best ? { gentler: summary(best.view, best.profile) } : {}),
    alternatives: known.map((o) => summary(o.view, o.profile)),
    ...(group
      ? others.some((o) => !o.profile)
        ? { alternativesNote: "Some passes for the same trip haven't been measured yet, so a gentler one may be missing." }
        : {}
      : { alternativesNote: "We only compare passes that stand in for each other on the same trip, and we know none for this pass." }),
    method:
      "Measured on NVDB's road line between the ends of Statens vegvesen's stretch for the pass. Grades are averaged over 500 m, so a short ramp can be steeper. Hairpins are bends of 150 degrees or more within 160 m. Heights are measured, but not to the metre.",
    profileSource: PROFILE_SOURCE,
    checkedAt: new Date().toISOString(),
    ...meta(snap),
  };
  return { ...result, text: profileText(result) };
}

const pct = (n: number) => `${fmtNum(n)} %`;

export function climbLine(s: PassProfile["sides"][number]): string {
  if (s.climbM < 20) return `From the ${SIDE_NAME[s.from]}: nearly flat to the top.`;
  return `From the ${SIDE_NAME[s.from]}: ${s.climbM} m up over ${fmtNum(s.overKm)} km (on average ${pct(s.averagePct)}), steepest 500 m at ${pct(s.steepestPct)}, ${fmtNum(s.steepestAtKm)} km in.`;
}

function profileText(r: {
  pass: { name: string; road: string; summary: string; page?: string };
  profile?: PassProfile;
  profileUnavailable?: string;
  gentler?: { name: string; road: string; summary: string; steepestPct: number; hairpins: number };
  alternativesNote?: string;
  profileSource: { url: string };
}): string {
  const lines = [`${r.pass.name} (${r.pass.road}): ${sentence(r.pass.summary)}.`];
  const p = r.profile;
  if (p) {
    lines.push(`Highest point ${p.highestM} m above sea level; lowest ${p.lowestM} m.`);
    lines.push(climbLine(p.sides[0]), climbLine(p.sides[1]));
    const bends = p.hairpins === 0 ? "No hairpin bends" : p.hairpins === 1 ? "1 hairpin bend" : `${p.hairpins} hairpin bends`;
    lines.push(
      `The road over the pass is ${fmtNum(p.lengthKm)} km; its ends are ${fmtNum(p.straightKm)} km apart in a straight line (${fmtNum(p.windingRatio)} times as long). ${bends}, and the road turns through ${fmtNum(p.turnCircles)} full circles in all.`,
    );
  } else if (r.profileUnavailable) lines.push(r.profileUnavailable);
  if (r.gentler) {
    const g = r.gentler;
    lines.push(`A gentler pass for the same trip: ${g.name} (${g.road}), steepest 500 m at ${pct(g.steepestPct)}, ${g.hairpins} hairpin bends. It's ${sentence(g.summary.charAt(0).toLowerCase() + g.summary.slice(1))}.`);
  } else if (r.alternativesNote) lines.push(r.alternativesNote);
  lines.push(`Road line and heights: NVDB, Statens vegvesen (NLOD): ${r.profileSource.url}. Grades are averaged over 500 m, so short ramps can be steeper.`);
  if (r.pass.page) lines.push(`Statens vegvesen's page: ${r.pass.page}`);
  return lines.join("\n");
}
