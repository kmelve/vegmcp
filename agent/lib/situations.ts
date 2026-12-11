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
  updated?: string;
  points: LatLon[];
  /** DATEX situation ids this message belongs to (several after merging duplicates). */
  situationIds?: string[];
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

      out.push({
        id: String(record["@_id"] ?? situation["@_id"] ?? `${out.length}`),
        recordType,
        effect: classify(recordType, record, `${text} ${locationDescriptions.join(" ")}`),
        roads: [...roads],
        roadName: textOf(findAll(record, "roadName")[0]),
        locationText: [...new Set(locationDescriptions)].join(" – ") || undefined,
        text,
        severity: first(record, "severity") ?? severity,
        validityStatus: first(record, "validityStatus"),
        start: first(record, "overallStartTime"),
        end: first(record, "overallEndTime"),
        updated: first(record, "situationRecordVersionTime") ?? first(record, "situationRecordCreationTime"),
        points: points(record),
        ...(situation["@_id"] != null ? { situationIds: [String(situation["@_id"])] } : {}),
      });
    }
  }
  return dedupe(out);
}

/** Is the message in force at a given time? */
export function activeAt(m: RoadMessage, at: Date): boolean {
  if (m.validityStatus === "suspended") return false;
  const start = m.start ? Date.parse(m.start) : -Infinity;
  const end = m.end ? Date.parse(m.end) : Infinity;
  return at.getTime() >= start && at.getTime() <= end;
}

/** Does the message overlap a time window? */
export function activeDuring(m: RoadMessage, from: Date, to: Date): boolean {
  if (m.validityStatus === "suspended") return false;
  const start = m.start ? Date.parse(m.start) : -Infinity;
  const end = m.end ? Date.parse(m.end) : Infinity;
  return start <= to.getTime() && end >= from.getTime();
}

/**
 * DATEX often publishes one record per direction or road segment with the
 * same text. Keep one message per text, place, effect and time span, with the
 * points of all of them, so a reader sees each message once.
 */
export function dedupe(ms: RoadMessage[]): RoadMessage[] {
  const seen = new Map<string, RoadMessage>();
  for (const m of ms) {
    const key = [m.effect, m.text, m.locationText ?? "", m.start ?? "", m.end ?? "", [...m.roads].sort().join(",")].join("\u0000");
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
