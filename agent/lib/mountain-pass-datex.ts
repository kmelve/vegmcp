// Mountain pass status from Statens vegvesen's DATEX II 3.6 feed.
//
// Vegvesen added two mountain pass publications to DATEX II 3.6 on Dec 1, 2026
// (GetMountainPassData and GetMountainPassLocations), with the same login as the
// 3.1 traffic messages. Their documentation still calls the 3.6 endpoints early
// testing, with paths that may change, so the pilot pass list stays as a fallback.
// https://git.vegvesen.no/projects/DATEX2/repos/datex2-spesifications/browse/3.6/
//
// The passes come out as the same rows the pilot reads from vegvesen.no, so the
// rest of the server needs no change. Each row says where it came from.

import type { RoadMessage } from "./situations";
import type { WebPassRow } from "./web-source";

const BASE = process.env.DATEX36_BASE_URL ?? "https://datex-server-get-v3-6.atlas.vegvesen.no/datexapi";
export const MOUNTAIN_PASS_DATA_URL = `${BASE}/GetMountainPassData/pullsnapshotdata`;
export const MOUNTAIN_PASS_LOCATIONS_URL = `${BASE}/GetMountainPassLocations/pullsnapshotdata`;

/** How far ahead the forecast summary looks. Vegvesen's pass pages show the next 6 hours too. */
export const FORECAST_HOURS = 6;

export type PassOperationalStatus = "open" | "closed" | "convoyService";

export interface PassLocation {
  id: string;
  name: string;
  road: string; // as published, e.g. "Rv 3"
  lat?: number;
  lon?: number;
  /** A few points spread along the pass's road (start, quarter, middle, three quarters, end), for the weather along it. */
  points?: { lat: number; lon: number }[];
}

export interface PassData {
  id: string;
  /** The pass's general status, the first current value Vegvesen publishes. */
  status: PassOperationalStatus;
  /** A second status for part of the traffic, when the pass has one. */
  secondStatus?: PassOperationalStatus;
  /** Status for heavy goods vehicles. */
  heavyVehicleStatus?: PassOperationalStatus;
  /** Situations (traffic messages) that explain the status. */
  situationIds: string[];
  /** A Vegvesen operator has flagged that the pass may close or go to convoy driving. */
  possibly?: "closed" | "convoy";
  /** Highest closure and convoy risk in percent over the next FORECAST_HOURS hours. */
  closureRisk?: number;
  convoyRisk?: number;
  /** When Vegvesen last set the status. */
  updated?: string;
}

export type DatexPassRow = WebPassRow & { source: "datex" };

type Node = Record<string, unknown>;
const asArray = <T>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const text = (v: unknown): string | undefined => {
  if (v == null) return undefined;
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (typeof v === "object" && "#text" in (v as Node)) return String((v as Node)["#text"]);
  return undefined;
};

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

const firstText = (node: unknown, key: string) => text(findAll(node, key)[0]);
const noValue = (node: unknown) => {
  const vs = findAll(node, "value");
  const nb = vs.find((v) => typeof v === "object" && /^(no|nb|nn)/i.test(String((v as Node)["@_lang"] ?? "")));
  return text(nb ?? vs[0])?.trim();
};

/** The pass id a value or location belongs to. */
function refId(node: unknown): string | undefined {
  const ref = findAll(node, "predefinedLocationReference")[0] ?? findAll(node, "predefinedLocationGroupReference")[0];
  const id = (ref as Node | undefined)?.["@_id"];
  return id == null ? undefined : String(id);
}

/** Middle point of the pass's road geometry and a few points along it. GML posList in CRS84: "lon lat lon lat ...". */
function centre(location: unknown): { lat: number; lon: number; points: { lat: number; lon: number }[] } | undefined {
  const pts: [number, number][] = [];
  for (const pl of findAll(location, "posList")) {
    const nums = (text(pl) ?? "").trim().split(/\s+/).map(Number);
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const [lon, lat] = [nums[i], nums[i + 1]];
      if (Number.isFinite(lat) && Number.isFinite(lon) && lat > 57 && lat < 72 && lon > 3 && lon < 32) pts.push([lat, lon]);
    }
  }
  if (!pts.length) return undefined;
  const [lat, lon] = pts[Math.floor(pts.length / 2)];
  const at = (f: number) => pts[Math.min(pts.length - 1, Math.round(f * (pts.length - 1)))];
  const points = [...new Map([0, 0.25, 0.5, 0.75, 1].map((f) => at(f)).map(([la, lo]) => [`${la},${lo}`, { lat: la, lon: lo }])).values()];
  return { lat, lon, points };
}

/** GetMountainPassLocations, parsed with fast-xml-parser (removeNSPrefix, "@_" attributes). */
export function parsePassLocations(doc: unknown): Map<string, PassLocation> {
  const out = new Map<string, PassLocation>();
  for (const loc of findAll(doc, "predefinedLocationReference") as Node[]) {
    const id = loc?.["@_id"];
    if (id == null) continue;
    const name = noValue(findAll(loc, "predefinedLocationName")[0] ?? findAll(loc, "predefinedLocationGroupName")[0]);
    if (!name) continue;
    const road = [firstText(loc, "roadName"), firstText(loc, "roadNumber")].filter(Boolean).join(" ");
    out.set(String(id), { id: String(id), name, road, ...centre(loc) });
  }
  return out;
}

const STATUSES = new Set(["open", "closed", "convoyService"]);

/** GetMountainPassData, parsed with fast-xml-parser. `now` sets the start of the forecast window. */
export function parsePassData(doc: unknown, now = new Date()): Map<string, PassData> {
  const out = new Map<string, PassData>();
  const current = new Map<string, Node[]>();
  const forecasts = new Map<string, Node[]>();
  for (const q of findAll(doc, "physicalQuantity") as Node[]) {
    const id = refId(q["pertinentLocation"]);
    if (!id) continue;
    const bucket = firstText(q, "forecast") === "true" ? forecasts : current;
    bucket.set(id, [...(bucket.get(id) ?? []), q]);
  }
  // Forecast hours start at the current full UTC hour.
  const from = Math.floor(now.getTime() / 3_600_000) * 3_600_000;
  const to = from + FORECAST_HOURS * 3_600_000;
  for (const [id, values] of current) {
    const read = values
      .map((q) => ({
        status: firstText(q, "operationalStatus") ?? "",
        heavy: findAll(q, "vehicleType").some((v) => text(v) === "heavyGoodsVehicle"),
        situations: findAll(q, "situationReference").map((s) => (s as Node)?.["@_id"]).filter((s) => s != null).map(String),
        time: firstText(q, "timeValue"),
      }))
      .filter((v) => STATUSES.has(v.status));
    if (!read.length) continue;
    const general = read.find((v) => !v.heavy) ?? read[0];
    const second = read.filter((v) => !v.heavy)[1];
    const heavy = read.find((v) => v.heavy);
    const data: PassData = {
      id,
      status: general.status as PassOperationalStatus,
      ...(second ? { secondStatus: second.status as PassOperationalStatus } : {}),
      ...(heavy ? { heavyVehicleStatus: heavy.status as PassOperationalStatus } : {}),
      situationIds: [...new Set(read.flatMap((v) => v.situations))],
      ...(general.time ? { updated: general.time } : {}),
    };
    for (const f of forecasts.get(id) ?? []) {
      const status = firstText(f, "operationalStatus");
      const p = firstText(f, "forecastProbability");
      if (p == null) {
        // An operator's "may close" or "may go to convoy" has no probability.
        if (status === "closed") data.possibly = "closed";
        else if (status === "convoyService") data.possibly ??= "convoy";
        continue;
      }
      const t = Date.parse(firstText(f, "timeValue") ?? "");
      const pct = Number(p);
      if (!Number.isFinite(t) || t < from || t >= to || !Number.isFinite(pct)) continue;
      if (status === "closed") data.closureRisk = Math.max(data.closureRisk ?? 0, pct);
      if (status === "convoyService") data.convoyRisk = Math.max(data.convoyRisk ?? 0, pct);
    }
    out.set(id, data);
  }
  return out;
}

// Vegvesen's own words for each status, as vegvesen.no shows them.
const LABEL: Record<PassOperationalStatus, string> = { open: "Åpen", closed: "Stengt", convoyService: "Kolonnekjøring" };

/**
 * Join the data and location publications into pass rows. `messages` are the 3.1
 * traffic messages: the ones a pass refers to give its Norwegian explanation and
 * tell a winter closure from any other closure.
 */
export function toDatexPassRows(data: Map<string, PassData>, locations: Map<string, PassLocation>, messages: RoadMessage[]): DatexPassRow[] {
  const bySituation = new Map<string, RoadMessage[]>();
  for (const m of messages) for (const s of m.situationIds ?? []) bySituation.set(s, [...(bySituation.get(s) ?? []), m]);
  const rows: DatexPassRow[] = [];
  for (const [id, d] of data) {
    const loc = locations.get(id);
    if (!loc) continue;
    const linked = d.situationIds.flatMap((s) => bySituation.get(s) ?? []);
    const winter = d.status === "closed" && linked.some((m) => m.effect === "winter_closed");
    const status = winter ? "Vinterstengt" : LABEL[d.status];
    // Each situation's Norwegian text once, as Vegvesen wrote it.
    const notes = [...new Set(linked.map((m) => m.text).filter(Boolean))].slice(0, 3);
    // When the newest of those messages was written, so "i dag" in them can be read against its day.
    const updated = linked.map((m) => m.updated).filter((u): u is string => !!u && Number.isFinite(Date.parse(u))).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    const forecast =
      d.closureRisk != null || d.convoyRisk != null || d.possibly
        ? {
            hours: FORECAST_HOURS,
            ...(d.closureRisk != null ? { closureRiskPercent: d.closureRisk } : {}),
            ...(d.convoyRisk != null ? { convoyRiskPercent: d.convoyRisk } : {}),
            ...(d.possibly ? { possibly: d.possibly } : {}),
          }
        : undefined;
    rows.push({
      id,
      name: loc.name,
      road: loc.road,
      status,
      notes,
      ...(loc.lat != null && loc.lon != null ? { lat: loc.lat, lon: loc.lon } : {}),
      ...(loc.points?.length ? { points: loc.points } : {}),
      source: "datex",
      ...(updated && notes.length ? { updated } : {}),
      ...(d.heavyVehicleStatus && d.heavyVehicleStatus !== d.status ? { heavyVehicles: LABEL[d.heavyVehicleStatus] } : {}),
      ...(forecast ? { forecast } : {}),
      ...(d.situationIds.length ? { situationIds: d.situationIds } : {}),
      ...(d.updated ? { statusSince: d.updated } : {}),
    });
  }
  return rows;
}
