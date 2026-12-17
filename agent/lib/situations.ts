import { normaliseRoad, roadsInText } from "./roads";
import type { LatLon } from "./geo";

export type Effect =
  | "closed"
  | "winter_closed"
  | "convoy"
  | "intermittent_closures"
  | "lane_restriction"
  | "roadworks"
  | "weather"
  | "road_surface"
  | "obstruction"
  | "accident"
  | "other";

export interface RoadMessage {
  id: string;
  recordType: string; // DATEX situationRecord xsi:type, without prefix
  effect: Effect;
  roads: string[];
  roadName?: string;
  locationText?: string;
  text: string; // Norwegian public comment, joined
  severity?: string;
  validityStatus?: string;
  start?: string;
  end?: string;
  /**
   * DATEX validPeriod: the hours, days and months inside start and end when the message
   * is in force, such as a road works closure from 09:00 to 11:00 Monday to Saturday.
   * Absent when the message holds for the whole of start to end.
   */
  periods?: ValidPeriod[];
  /** DATEX exceptionPeriod: times inside start and end when the message is not in force. */
  exceptions?: ValidPeriod[];
  updated?: string;
  points: LatLon[];
  /** DATEX situation ids this message belongs to (several after merging duplicates). */
  situationIds?: string[];
}

/** A time of day as minutes after midnight, with the zone it was given in (null: Norwegian local time). */
export interface TimeOfDay {
  minutes: number;
  offsetMinutes: number | null;
}

/** One DATEX validPeriod or exceptionPeriod. Each part left out puts no limit on the time. */
export interface ValidPeriod {
  start?: string;
  end?: string;
  /** Times of day; when end is before start, the window runs past midnight. */
  times?: { from: TimeOfDay; to: TimeOfDay }[];
  /** 0 = Sunday … 6 = Saturday, as Date.getDay. */
  days?: number[];
  /** 1 = January … 12 = December. */
  months?: number[];
}

// Ordered by how much an effect matters to a driver; the first match wins.
const EFFECT_RANK: Effect[] = [
  "closed",
  "winter_closed",
  "convoy",
  "intermittent_closures",
  "obstruction",
  "accident",
  "lane_restriction",
  "road_surface",
  "weather",
  "roadworks",
  "other",
];

export function effectRank(e: Effect): number {
  return EFFECT_RANK.indexOf(e);
}

type Node = Record<string, unknown>;

const asArray = <T>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const localType = (v: unknown) => (typeof v === "string" ? v.replace(/^.*:/, "") : "");

/** Depth-first search for every value under a given local element name. */
function findAll(node: unknown, key: string, out: unknown[] = [], depth = 0): unknown[] {
  if (depth > 40 || node == null || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const n of node) findAll(n, key, out, depth + 1);
    return out;
  }
  for (const [k, v] of Object.entries(node as Node)) {
    if (k === key) out.push(...asArray(v));
    findAll(v, key, out, depth + 1);
  }
  return out;
}

const textOf = (v: unknown): string | undefined => {
  if (v == null) return undefined;
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (typeof v === "object" && "#text" in (v as Node)) return String((v as Node)["#text"]);
  return undefined;
};

const first = (node: unknown, key: string) => textOf(findAll(node, key)[0]);

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

/** "09:00", "09:00:00", "09:00:00Z" or "09:00:00+01:00". Without a zone the time is Norwegian local time. */
export function parseTimeOfDay(v: string | undefined): TimeOfDay | null {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec((v ?? "").trim());
  if (!m) return null;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  if (minutes > 24 * 60) return null;
  let offsetMinutes: number | null = null;
  if (m[4] === "Z") offsetMinutes = 0;
  else if (m[4]) {
    const z = /([+-])(\d{2}):?(\d{2})/.exec(m[4])!;
    offsetMinutes = (z[1] === "-" ? -1 : 1) * (Number(z[2]) * 60 + Number(z[3]));
  }
  return { minutes, offsetMinutes };
}

function periods(record: Node, which: "validPeriod" | "exceptionPeriod"): ValidPeriod[] {
  const out: ValidPeriod[] = [];
  for (const p of findAll(record, which) as Node[]) {
    if (p == null || typeof p !== "object") continue;
    const times = findAll(p, "recurringTimePeriodOfDay")
      .map((t) => ({ from: parseTimeOfDay(first(t, "startTimeOfPeriod")), to: parseTimeOfDay(first(t, "endTimeOfPeriod")) }))
      .filter((t): t is { from: TimeOfDay; to: TimeOfDay } => !!t.from && !!t.to);
    const dwm = findAll(p, "recurringDayWeekMonthPeriod");
    const days = [...new Set(dwm.flatMap((d) => findAll(d, "applicableDay").map((x) => DAYS.indexOf(String(textOf(x)).toLowerCase())).filter((i) => i >= 0)))];
    const months = [...new Set(dwm.flatMap((d) => findAll(d, "applicableMonth").map((x) => MONTHS.indexOf(String(textOf(x)).toLowerCase()) + 1).filter((i) => i > 0)))];
    const period: ValidPeriod = {
      ...(first(p, "startOfPeriod") ? { start: first(p, "startOfPeriod") } : {}),
      ...(first(p, "endOfPeriod") ? { end: first(p, "endOfPeriod") } : {}),
      ...(times.length ? { times } : {}),
      ...(days.length ? { days } : {}),
      ...(months.length ? { months } : {}),
    };
    if (Object.keys(period).length) out.push(period);
  }
  return out;
}

function comments(record: Node, which: string): string[] {
  const out: string[] = [];
  for (const c of findAll(record, which)) {
    const values = findAll(c, "value");
    const nb = values.filter((v) => typeof v === "object" && (v as Node)["@_lang"] && /^(no|nb|nn)/i.test(String((v as Node)["@_lang"])));
    for (const v of nb.length ? nb : values) {
      const t = textOf(v)?.trim();
      if (t) out.push(t);
    }
  }
  return out;
}

function points(record: Node): LatLon[] {
  const pts: LatLon[] = [];
  for (const c of findAll(record, "pointCoordinates")) {
    const lat = Number(first(c, "latitude"));
    const lon = Number(first(c, "longitude"));
    if (Number.isFinite(lat) && Number.isFinite(lon)) pts.push({ lat, lon });
  }
  // GML line strings: "lat lon lat lon ..." (srsDimension 2), WGS84 in DATEX
  for (const pl of findAll(record, "posList")) {
    const nums = (textOf(pl) ?? "").trim().split(/\s+/).map(Number);
    for (let i = 0; i + 1 < nums.length; i += 2) {
      if (Number.isFinite(nums[i]) && Number.isFinite(nums[i + 1])) pts.push({ lat: nums[i], lon: nums[i + 1] });
    }
  }
  // Thin long geometries: keep at most ~40 points.
  if (pts.length > 40) {
    const step = Math.ceil(pts.length / 40);
    return pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
  }
  return pts;
}

export function classify(recordType: string, record: Node, text: string): Effect {
  const mgmt = findAll(record, "roadOrCarriagewayOrLaneManagementType").map(textOf).join(" ");
  const general = findAll(record, "generalNetworkManagementType").map(textOf).join(" ");
  const t = text.toLowerCase();

  if (/closedPermanentlyForTheWinter/i.test(mgmt) || /vinterstengt/.test(t)) return "winter_closed";
  if (/convoyService/i.test(general) || /kolonne/.test(t)) return "convoy";
  if (/intermittentShortTermClosures|overnightClosures/i.test(mgmt) || /periodevis stengt|perioder stengt|nattestengt|stengt i perioder|korte stenginger/.test(t)) return "intermittent_closures";
  if (/roadClosed|carriagewayClosures/i.test(mgmt)) return "closed";
  // "Ett stengt kjørefelt" closes a lane, not the road: check lanes before the plain word "stengt".
  if (/laneClosures|narrowLanes|singleAlternateLineTraffic/i.test(mgmt) || /stengt kjørefelt|kjørefelt (er )?stengt|stengt felt|felt (er )?stengt|ett felt|manuell dirigering|lysregulering/.test(t)) return "lane_restriction";
  if (/\bstengt\b/.test(t)) return "closed";
  if (recordType === "Accident" || /ulykke|trafikkulykke/.test(t)) return "accident";
  if (recordType === "EnvironmentalObstruction" || recordType === "AnimalPresenceObstruction" || recordType === "VehicleObstruction" || recordType === "GeneralObstruction" || /ras|skred|flom/.test(t)) return "obstruction";
  if (/laneClosures|narrowLanes|singleAlternateLineTraffic|laneOrCarriagewayClosed/i.test(mgmt) || /manuell dirigering|lysregulering|redusert framkommelighet/.test(t)) return "lane_restriction";
  if (recordType === "WeatherRelatedRoadConditions" || recordType === "NonWeatherRelatedRoadConditions" || /glatt|isete|snødekke|sludd på vegen/.test(t)) return "road_surface";
  if (recordType === "PoorEnvironmentConditions" || /vind|uvær|snøfokk|tåke|kraftig snø/.test(t)) return "weather";
  if (/Roadworks|MaintenanceWorks|ConstructionWorks/i.test(recordType) || /vegarbeid|vedlikehold|asfalt/.test(t)) return "roadworks";
  return "other";
}

/**
 * A night closure ("Nattestengt tunnel 18:00 - 06:00", or DATEX overnightClosures) whose record
 * carries its own hours is only in force during those hours, and then the road is shut: closed,
 * not "closed at times". Statens vegvesen often publishes such a closure as its own record
 * beside a daytime one (manual direction, one lane), as for Lærdalstunnelen in December 2026.
 * Short closures within a window ("periodevis stengt", "korte stenginger") stay intermittent.
 */
export function closedInItsHours(effect: Effect, record: Node, text: string, valid: ValidPeriod[]): Effect {
  if (effect !== "intermittent_closures" || !valid.some((p) => p.times?.length)) return effect;
  const mgmt = findAll(record, "roadOrCarriagewayOrLaneManagementType").map(textOf).join(" ");
  const t = text.toLowerCase();
  if (/periodevis|perioder stengt|stengt i perioder|korte stenginger/.test(t) || /intermittentShortTermClosures/i.test(mgmt)) return effect;
  return /overnightClosures/i.test(mgmt) || /nattestengt/.test(t) ? "closed" : effect;
}

/**
 * Parse a DATEX II v3 SituationPublication (already turned into a JS object
 * by fast-xml-parser with removeNSPrefix and "@_" attributes) into messages.
 * Written against the DATEX II v3 schema; tolerant of missing fields.
 */
export function parseSituationPublication(doc: unknown): RoadMessage[] {
  const out: RoadMessage[] = [];
  for (const situation of findAll(doc, "situation") as Node[]) {
    const severity = first(situation, "overallSeverity");
    for (const record of asArray(situation["situationRecord"]) as Node[]) {
      const recordType = localType(record["@_type"]);
      const publicText = comments(record, "generalPublicComment");
      const locationDescriptions = [
        ...findAll(record, "locationDescription").flatMap((d) => findAll(d, "value").map(textOf)),
        ...findAll(record, "roadName").map(textOf),
        ...findAll(record, "name").flatMap((d) => findAll(d, "value").map(textOf)),
      ].filter((x): x is string => !!x && x.trim().length > 0);
      const text = publicText.join(" ");
      const roads = new Set<string>();
      for (const r of findAll(record, "roadNumber")) {
        const n = normaliseRoad(textOf(r));
        if (n) roads.add(n);
      }
      if (roads.size === 0) for (const r of roadsInText(`${text} ${locationDescriptions.join(" ")}`)) roads.add(r);
      const valid = periods(record, "validPeriod");
      const except = periods(record, "exceptionPeriod");
      const classifyText = `${text} ${locationDescriptions.join(" ")}`;

      out.push({
        id: String(record["@_id"] ?? situation["@_id"] ?? `${out.length}`),
        recordType,
        effect: closedInItsHours(classify(recordType, record, classifyText), record, classifyText, valid),
        roads: [...roads],
        roadName: textOf(findAll(record, "roadName")[0]),
        locationText: [...new Set(locationDescriptions)].join(" – ") || undefined,
        text,
        severity: first(record, "severity") ?? severity,
        validityStatus: first(record, "validityStatus"),
        start: first(record, "overallStartTime"),
        end: first(record, "overallEndTime"),
        ...(valid.length ? { periods: valid } : {}),
        ...(except.length ? { exceptions: except } : {}),
        updated: first(record, "situationRecordVersionTime") ?? first(record, "situationRecordCreationTime"),
        points: points(record),
        ...(situation["@_id"] != null ? { situationIds: [String(situation["@_id"])] } : {}),
      });
    }
  }
  return dedupe(out);
}

const osloParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Oslo",
  hourCycle: "h23",
  weekday: "short",
  month: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Clock time, weekday and month at an instant: in Norwegian local time, or at a fixed offset from UTC. */
function clock(at: Date, offsetMinutes: number | null): { minutes: number; day: number; month: number } {
  if (offsetMinutes != null) {
    const d = new Date(at.getTime() + offsetMinutes * 60_000);
    return { minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), day: d.getUTCDay(), month: d.getUTCMonth() + 1 };
  }
  const parts = Object.fromEntries(osloParts.formatToParts(at).map((p) => [p.type, p.value]));
  return { minutes: Number(parts.hour) * 60 + Number(parts.minute), day: WEEKDAY[parts.weekday] ?? 0, month: Number(parts.month) };
}

/** Is an instant inside one validPeriod or exceptionPeriod? */
export function inPeriod(p: ValidPeriod, at: Date): boolean {
  const t = at.getTime();
  if (p.start && t < Date.parse(p.start)) return false;
  if (p.end && t > Date.parse(p.end)) return false;
  const zone = p.times?.[0]?.from.offsetMinutes ?? null;
  const now = clock(at, zone);
  if (p.months && !p.months.includes(now.month)) return false;
  const dayOk = (d: number) => !p.days || p.days.includes(d);
  if (!p.times) return dayOk(now.day);
  return p.times.some(({ from, to }) => {
    const c = from.offsetMinutes === zone ? now : clock(at, from.offsetMinutes);
    if (from.minutes < to.minutes) return dayOk(c.day) && c.minutes >= from.minutes && c.minutes < to.minutes;
    // Past midnight (20:00 to 06:00): the day is the evening it starts.
    if (c.minutes >= from.minutes) return dayOk(c.day);
    return c.minutes < to.minutes && dayOk((c.day + 6) % 7);
  });
}

/** Is the message in force at a given time? */
export function activeAt(m: RoadMessage, at: Date): boolean {
  if (m.validityStatus === "suspended") return false;
  const start = m.start ? Date.parse(m.start) : -Infinity;
  const end = m.end ? Date.parse(m.end) : Infinity;
  if (at.getTime() < start || at.getTime() > end) return false;
  if (m.periods?.length && !m.periods.some((p) => inPeriod(p, at))) return false;
  if (m.exceptions?.some((p) => inPeriod(p, at))) return false;
  return true;
}

/** Does the message overlap a time window? */
export function activeDuring(m: RoadMessage, from: Date, to: Date): boolean {
  if (m.validityStatus === "suspended") return false;
  const start = m.start ? Date.parse(m.start) : -Infinity;
  const end = m.end ? Date.parse(m.end) : Infinity;
  if (start > to.getTime() || end < from.getTime()) return false;
  if (!m.periods?.length && !m.exceptions?.length) return true;
  // Recurring hours: look every 5 minutes across the overlap, at most two weeks of it.
  const step = 5 * 60_000;
  const a = Math.max(from.getTime(), start);
  const b = Math.min(to.getTime(), end, a + 14 * 86_400_000);
  for (let t = a; t <= b; t += step) if (activeAt(m, new Date(t))) return true;
  return activeAt(m, new Date(b));
}

/**
 * DATEX often publishes one record per direction or road segment with the
 * same text. Keep one message per text, place, effect and time span, with the
 * points of all of them, so a reader sees each message once.
 */
export function dedupe(ms: RoadMessage[]): RoadMessage[] {
  const seen = new Map<string, RoadMessage>();
  for (const m of ms) {
    const key = [m.effect, m.text, m.locationText ?? "", m.start ?? "", m.end ?? "", [...m.roads].sort().join(","), JSON.stringify(m.periods ?? null), JSON.stringify(m.exceptions ?? null)].join("\u0000");
    const kept = seen.get(key);
    if (!kept) {
      seen.set(key, { ...m, points: [...m.points], ...(m.situationIds ? { situationIds: [...m.situationIds] } : {}) });
      continue;
    }
    if (kept.points.length < 80) kept.points.push(...m.points.slice(0, 80 - kept.points.length));
    for (const s of m.situationIds ?? []) if (!kept.situationIds?.includes(s)) (kept.situationIds ??= []).push(s);
  }
  return [...seen.values()];
}
