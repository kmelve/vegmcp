// How steep and how winding the road over a pass is, from the road's own line in NVDB, Statens
// vegvesen's road database. NVDB's road network (vegnett) gives each stretch of road as a line
// with a height for every point ("LINESTRING Z"), so the climb, the steepest stretch and the
// bends all come from the same measured line.
//
// The pass's own stretch comes from DATEX (start and end of Vegvesen's line for the pass). We
// fetch the road's segments in a box around it, put them in road order (strekning, delstrekning,
// metre), cut the line at the points nearest the pass's start and end, and measure that.
//
// NVDB API Les v4 is open but asks for an X-Client header, and its data is under NLOD with credit
// to Statens vegvesen. Heights are measured, but not to the metre, and grades here are averaged
// over 500 m, so a short ramp can be steeper than the steepest figure.
//
// Fetching a long pass's road can take several seconds, so the 15-minute schedule fills a copy
// per pass in Blob (warmProfiles), and pages and the tool read that copy first.

import type { LatLon } from "./geo";
import { distanceKm } from "./geo";
import { NVDB_CLIENT, NVDB_CREDIT, roadRef } from "./nvdb";

const BASE = process.env.NVDB_API_URL ?? "https://nvdbapiles.atlas.vegvesen.no";
/** Bump when the way we measure changes, so stored copies are measured again. */
export const PROFILE_VERSION = 2;
const STORE_PREFIX = `profiles/v${PROFILE_VERSION}/`;
/** Stored copies are measured again after this long; roads rarely change. */
export const PROFILE_MAX_AGE_MS = 30 * 24 * 3_600_000;
const PAGE_SIZE = 1000;
const MAX_PAGES = 8;
const STEP_M = 20;
const STEEP_WINDOW_M = 500;
/** A pass's end must be this close to NVDB's road line, or we don't trust the match. */
const MAX_END_GAP_KM = 2;
/** Steeper than this over 500 m is a broken line, not a road. */
const MAX_PLAUSIBLE_PCT = 15;
const MEMORY_TTL_MS = 6 * 3_600_000;

export const PROFILE_SOURCE = {
  title: "NVDB, Statens vegvesen's road database: road network with heights",
  url: "https://nvdb.no/",
  map: "https://vegkart.atlas.vegvesen.no/",
  credit: NVDB_CREDIT,
};

export type Side = "north" | "south" | "east" | "west";

export interface ClimbSide {
  /** The end of the pass you start from, as a compass side. */
  from: Side;
  /** Metres from that end up to the highest point. */
  climbM: number;
  /** Road kilometres from that end to the highest point. */
  overKm: number;
  /** Average grade from that end to the top, in percent. */
  averagePct: number;
  /** Steepest 500 m going up from that end, in percent, and where it starts (km from that end). */
  steepestPct: number;
  steepestAtKm: number;
}

export interface PassProfile {
  version: number;
  passId: string;
  road: string;
  /** Road length over the pass, and the straight line between its ends. */
  lengthKm: number;
  straightKm: number;
  /** How many times longer the road is than the straight line. */
  windingRatio: number;
  lowestM: number;
  highestM: number;
  /** Where the highest point is, in km from the start of `elevation`. */
  highestAtKm: number;
  /** The side `elevation` and `shape` start from, and the side they end at. */
  startSide: Side;
  endSide: Side;
  /** Climb to the top from each end: [from startSide, from endSide]. */
  sides: [ClimbSide, ClimbSide];
  /** Total metres up and down driving from startSide to endSide. */
  ascentM: number;
  descentM: number;
  /** Bends of 150 degrees or more within 160 m, and where (km from the start). */
  hairpins: number;
  hairpinsAtKm: number[];
  /** All the turning of the wheel along the road, in full circles. */
  turnCircles: number;
  /** Heights at even steps from start to end, in metres, for a sparkline. */
  elevation: number[];
  /** The road seen from above, in metres east and north of the start, simplified. */
  shape: [number, number][];
  /** Where the hairpins are on `shape`: indexes into it. */
  hairpinsOnShape: number[];
  start: LatLon;
  end: LatLon;
  measuredAt: string;
}

// ---- reading NVDB's road network ----

interface Segment {
  type?: string;
  topologinivå?: string;
  geometri?: { wkt?: string };
  vegsystemreferanse?: {
    vegsystem?: { fase?: string };
    strekning?: { strekning?: number; delstrekning?: number; arm?: boolean; trafikantgruppe?: string; retning?: string; fra_meter?: number };
  };
}

interface Pt3 { lat: number; lon: number; z: number }

/** "LINESTRING Z (lat lon z, ...)" in srid 4326. NVDB writes latitude first there; we check anyway. */
export function parseLine(wkt: string): Pt3[] {
  const m = wkt.match(/\(([^()]*)\)/);
  if (!m) return [];
  const out: Pt3[] = [];
  for (const part of m[1].split(",")) {
    const [a, b, z] = part.trim().split(/\s+/).map(Number);
    if (![a, b, z].every(Number.isFinite)) continue;
    // Norway is at 57–72° north and 4–32° east, so the larger number is the latitude.
    const [lat, lon] = a > b ? [a, b] : [b, a];
    out.push({ lat, lon, z });
  }
  return out;
}

/** The pieces NVDB returns that belong to the road itself: one carriageway, no ramps or paths, as built. */
function mainRoad(segments: Segment[]): Segment[] {
  return segments.filter((s) => {
    const ref = s.vegsystemreferanse;
    if (!s.geometri?.wkt || !ref?.strekning) return false;
    if (s.type && s.type !== "HOVED") return false;
    if (s.topologinivå && s.topologinivå !== "Vegtrase") return false;
    if (ref.vegsystem?.fase && ref.vegsystem.fase !== "V") return false;
    if (ref.strekning.arm) return false;
    if (ref.strekning.trafikantgruppe && ref.strekning.trafikantgruppe !== "K") return false;
    return true;
  });
}

/** Road ends closer than this are taken as joined, so a small gap in NVDB doesn't break the road. */
const JOIN_M = 25;

/**
 * The road from the point nearest `start` to the point nearest `end`, following how NVDB's pieces
 * actually join. NVDB numbers a road's stretches per county, so sorting by those numbers mixes up
 * a pass that crosses a county line (Strynefjellet, Haukelifjell). Following the joins also leaves
 * out side spurs and loops that carry the same road number. Empty when the two ends don't connect.
 */
export function roadLine(segments: Segment[], start: LatLon, end: LatLon): Pt3[] {
  const edges = mainRoad(segments)
    .map((s) => parseLine(s.geometri!.wkt!))
    .filter((pts) => pts.length > 1);
  if (!edges.length) return [];

  // Nodes are the pieces' end points; ends within JOIN_M of each other become one node.
  const nodePts: Pt3[] = [];
  // A grid of cells a little larger than JOIN_M, so finding a nearby end looks at 9 cells, not every end.
  const cells = new Map<string, number[]>();
  const cellOf = (p: Pt3) => [Math.floor(p.lat / 0.0003), Math.floor(p.lon / 0.0006)];
  const nodeOf = (p: Pt3): number => {
    const [cy, cx] = cellOf(p);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const i of cells.get(`${cy + dy}:${cx + dx}`) ?? []) if (distanceKm(nodePts[i], p) * 1000 < JOIN_M) return i;
      }
    }
    nodePts.push(p);
    const key = `${cy}:${cx}`;
    cells.set(key, [...(cells.get(key) ?? []), nodePts.length - 1]);
    return nodePts.length - 1;
  };
  const lengthM = (pts: Pt3[]) => pts.slice(1).reduce((sum, p, i) => sum + distanceKm(pts[i], p) * 1000, 0);
  const graph = edges.map((pts) => ({ pts, a: nodeOf(pts[0]), b: nodeOf(pts[pts.length - 1]), len: lengthM(pts) }));
  const touching: number[][] = nodePts.map(() => []);
  graph.forEach((e, i) => {
    touching[e.a].push(i);
    touching[e.b].push(i);
  });

  // The piece and point nearest each end of the pass.
  const snap = (p: LatLon) => {
    let best = { e: -1, i: 0, km: Infinity };
    graph.forEach((e, ei) => e.pts.forEach((q, i) => {
      const km = distanceKm(q, p);
      if (km < best.km) best = { e: ei, i, km };
    }));
    return best;
  };
  const s = snap(start);
  const t = snap(end);
  if (s.e < 0 || t.e < 0) return [];
  if (s.e === t.e) return graph[s.e].pts;

  // Shortest way through the joins (Dijkstra; a few thousand pieces at most).
  const dist = new Array<number>(nodePts.length).fill(Infinity);
  const via = new Array<number>(nodePts.length).fill(-1);
  const done = new Uint8Array(nodePts.length);
  const se = graph[s.e];
  const along = (pts: Pt3[], from: number, to: number) => lengthM(pts.slice(Math.min(from, to), Math.max(from, to) + 1));
  dist[se.a] = along(se.pts, s.i, 0);
  dist[se.b] = along(se.pts, s.i, se.pts.length - 1);
  for (;;) {
    let u = -1;
    for (let i = 0; i < dist.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) break;
    done[u] = 1;
    for (const ei of touching[u]) {
      if (ei === s.e) continue;
      const e = graph[ei];
      const v = e.a === u ? e.b : e.a;
      if (dist[u] + e.len < dist[v]) {
        dist[v] = dist[u] + e.len;
        via[v] = ei;
      }
    }
  }
  const te = graph[t.e];
  const endCost = (node: number, idx: number) => dist[node] + along(te.pts, idx, t.i);
  const toNode = endCost(te.a, 0) <= endCost(te.b, te.pts.length - 1) ? te.a : te.b;
  if (dist[toNode] === Infinity) return [];

  // Walk back from the end piece to the start piece, then lay the pieces out start to end.
  const chain: Pt3[][] = [toNode === te.a ? te.pts : [...te.pts].reverse()];
  let node = toNode;
  while (via[node] >= 0) {
    const e = graph[via[node]];
    chain.push(e.b === node ? e.pts : [...e.pts].reverse());
    node = e.a === node ? e.b : e.a;
  }
  chain.push(node === se.b ? se.pts : [...se.pts].reverse());
  chain.reverse();
  const line: Pt3[] = [];
  for (const pts of chain) {
    for (const p of pts) {
      const last = line[line.length - 1];
      if (last && distanceKm(last, p) * 1000 < 0.5) continue;
      line.push(p);
    }
  }
  return line;
}

/** A box around the pass's points with room for the road to wander between them (about 3 km). */
export function profileBbox(points: LatLon[]): [number, number, number, number] | null {
  const pts = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (pts.length < 2) return null;
  const lats = pts.map((p) => p.lat);
  const lons = pts.map((p) => p.lon);
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return [r(Math.min(...lons) - 0.06), r(Math.min(...lats) - 0.03), r(Math.max(...lons) + 0.06), r(Math.max(...lats) + 0.03)];
}

export function vegnettUrl(ref: string, bbox: [number, number, number, number], start?: string): string {
  const q = new URLSearchParams({ vegsystemreferanse: ref, kartutsnitt: bbox.join(","), srid: "4326", antall: String(PAGE_SIZE) });
  if (start) q.set("start", start);
  return `${BASE}/vegnett/api/v4/veglenkesekvenser/segmentert?${q}`;
}

/**
 * All of the road's pieces in the box, page by page. `timeoutMs` covers the whole fetch, every page
 * together: it used to apply to each page, so eight slow pages could run on for nearly a minute
 * after the page that asked had given up. `signal` stops it early when the caller no longer needs it.
 */
async function fetchSegments(ref: string, bbox: [number, number, number, number], fetcher: typeof fetch, timeoutMs: number, signal?: AbortSignal): Promise<{ segments: Segment[]; pages: number; truncated: boolean }> {
  const all: Segment[] = [];
  let start: string | undefined;
  const budget = signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
  for (let page = 0; page < MAX_PAGES; page++) {
    const r = await fetcher(vegnettUrl(ref, bbox, start), {
      headers: { "X-Client": NVDB_CLIENT, accept: "application/json" },
      signal: budget,
    });
    if (!r.ok) throw new Error(`NVDB vegnett answered HTTP ${r.status}`);
    const body = (await r.json()) as { objekter?: Segment[]; metadata?: { returnert?: number; neste?: { start?: string } } };
    all.push(...(body.objekter ?? []));
    const next = body.metadata?.neste?.start;
    if (!next || (body.metadata?.returnert ?? 0) < PAGE_SIZE) return { segments: all, pages: page + 1, truncated: false };
    start = next;
  }
  return { segments: all, pages: MAX_PAGES, truncated: true };
}

// ---- measuring ----

interface Step { x: number; y: number; z: number; d: number }

function project(origin: LatLon) {
  const kx = 111_320 * Math.cos((origin.lat * Math.PI) / 180);
  return (p: LatLon) => ({ x: (p.lon - origin.lon) * kx, y: (p.lat - origin.lat) * 110_540 });
}

function nearestIndex(line: Pt3[], p: LatLon): { i: number; km: number } {
  let best = { i: 0, km: Infinity };
  line.forEach((q, i) => {
    const km = distanceKm(q, p);
    if (km < best.km) best = { i, km };
  });
  return best;
}

/** The line at even steps of STEP_M along the road, in local metres. */
function resample(line: Pt3[]): Step[] {
  const proj = project(line[0]);
  const xy = line.map((p) => ({ ...proj(p), z: p.z }));
  const out: Step[] = [{ x: xy[0].x, y: xy[0].y, z: xy[0].z, d: 0 }];
  let travelled = 0;
  let nextAt = STEP_M;
  for (let i = 1; i < xy.length; i++) {
    const a = xy[i - 1];
    const b = xy[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    while (len > 0 && nextAt <= travelled + len) {
      const t = (nextAt - travelled) / len;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, d: nextAt });
      nextAt += STEP_M;
    }
    travelled += len;
  }
  const last = xy[xy.length - 1];
  if (travelled - out[out.length - 1].d > 1) out.push({ x: last.x, y: last.y, z: last.z, d: travelled });
  return out;
}

const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

function sideOf(from: { x: number; y: number }, to: { x: number; y: number }): Side {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? "west" : "east";
  return dy > 0 ? "south" : "north";
}

/** Douglas–Peucker: keeps the corners that matter at this size and drops the rest. */
function simplify(pts: [number, number][], tolerance: number): number[] {
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let far = -1;
    let farD = 0;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
      if (d > farD) [far, farD] = [i, d];
    }
    if (far > 0 && farD > tolerance) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  return [...keep.keys()].filter((i) => keep[i]);
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Measures the road between the pass's start and end. Null when the road line doesn't reach both ends. */
export function measureProfile(passId: string, road: string, line: Pt3[], start: LatLon, end: LatLon, now = new Date()): PassProfile | null {
  if (line.length < 2) return null;
  const a = nearestIndex(line, start);
  const b = nearestIndex(line, end);
  if (a.km > MAX_END_GAP_KM || b.km > MAX_END_GAP_KM || a.i === b.i) return null;
  const cut = line.slice(Math.min(a.i, b.i), Math.max(a.i, b.i) + 1);
  // Keep the pass's own direction (DATEX start to end).
  if (a.i > b.i) cut.reverse();
  const steps = resample(cut);
  if (steps.length < 10) return null;

  // Heights smoothed over 100 m, so survey noise doesn't count as climbing.
  const z = steps.map((_, i) => {
    const w = steps.slice(Math.max(0, i - 2), i + 3);
    return w.reduce((s, p) => s + p.z, 0) / w.length;
  });
  const n = steps.length;
  const lengthM = steps[n - 1].d;
  let hi = 0;
  let lo = 0;
  for (let i = 1; i < n; i++) {
    if (z[i] > z[hi]) hi = i;
    if (z[i] < z[lo]) lo = i;
  }
  let ascent = 0;
  let descent = 0;
  for (let i = 1; i < n; i++) {
    const dz = z[i] - z[i - 1];
    if (dz > 0) ascent += dz;
    else descent -= dz;
  }

  // Steepest 500 m going up towards the top, from each end.
  const win = Math.round(STEEP_WINDOW_M / STEP_M);
  const steepest = (from: number, to: number, dir: 1 | -1) => {
    let best = { pct: 0, at: from };
    for (let i = from; dir === 1 ? i + win <= to : i - win >= to; i += dir) {
      const rise = z[i + dir * win] - z[i];
      const pct = (rise / STEEP_WINDOW_M) * 100;
      if (pct > best.pct) best = { pct, at: i };
    }
    return best;
  };
  const up = steepest(0, hi, 1);
  const down = steepest(n - 1, hi, -1);
  // No public road in Norway climbs this steeply over 500 m; a figure like this means the line is wrong.
  if (Math.max(up.pct, down.pct) > MAX_PLAUSIBLE_PCT) return null;
  const startSide = sideOf(steps[0], steps[n - 1]);
  const endSide = sideOf(steps[n - 1], steps[0]);
  const side = (from: Side, climb: number, overM: number, st: { pct: number; at: number }, atFromEndM: number): ClimbSide => ({
    from,
    climbM: Math.max(0, Math.round(climb)),
    overKm: round1(overM / 1000),
    averagePct: overM > 0 ? round1((Math.max(0, climb) / overM) * 100) : 0,
    steepestPct: round1(st.pct),
    steepestAtKm: round1(atFromEndM / 1000),
  });

  // Headings every 20 m; turning is the sum of the changes, a hairpin is 150° or more within 160 m.
  const heading: number[] = [];
  for (let i = 1; i < n; i++) heading.push((Math.atan2(steps[i].y - steps[i - 1].y, steps[i].x - steps[i - 1].x) * 180) / Math.PI);
  const turn = heading.slice(1).map((h, i) => wrap(h - heading[i]));
  const turning = turn.reduce((s, t) => s + Math.abs(t), 0);
  const hairpinSteps: number[] = [];
  const reach = Math.round(160 / STEP_M);
  for (let i = 0; i < turn.length; i++) {
    let sum = 0;
    for (let j = i; j < Math.min(turn.length, i + reach); j++) {
      sum += turn[j];
      if (Math.abs(sum) >= 150) {
        hairpinSteps.push(Math.round((i + j) / 2) + 1);
        i = j + 4;
        break;
      }
    }
  }

  const samples = 64;
  const elevation = Array.from({ length: samples }, (_, k) => Math.round(z[Math.round((k / (samples - 1)) * (n - 1))]));
  const pts: [number, number][] = steps.map((p) => [p.x - steps[0].x, p.y - steps[0].y]);
  const extent = Math.max(...pts.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y)))) || 1;
  let idx = simplify(pts, extent * 0.002);
  // Keep every hairpin's own corner in the picture.
  idx = [...new Set([...idx, ...hairpinSteps])].sort((p, q) => p - q);
  const shape = idx.map((i) => [Math.round(pts[i][0]), Math.round(pts[i][1])] as [number, number]);
  const hairpinsOnShape = hairpinSteps.map((s) => idx.indexOf(s));

  const first = cut[0];
  const last = cut[cut.length - 1];
  const straight = distanceKm(first, last);
  return {
    version: PROFILE_VERSION,
    passId,
    road,
    lengthKm: round1(lengthM / 1000),
    straightKm: round1(straight),
    windingRatio: straight > 0 ? Math.round((lengthM / 1000 / straight) * 100) / 100 : 0,
    lowestM: Math.round(z[lo]),
    highestM: Math.round(z[hi]),
    highestAtKm: round1(steps[hi].d / 1000),
    startSide,
    endSide,
    sides: [
      side(startSide, z[hi] - z[0], steps[hi].d, up, steps[up.at].d),
      side(endSide, z[hi] - z[n - 1], lengthM - steps[hi].d, down, lengthM - steps[down.at].d),
    ],
    ascentM: Math.round(ascent),
    descentM: Math.round(descent),
    hairpins: hairpinSteps.length,
    hairpinsAtKm: hairpinSteps.map((s) => round1(steps[s].d / 1000)),
    turnCircles: Math.round((turning / 360) * 10) / 10,
    elevation,
    shape,
    hairpinsOnShape,
    start: { lat: first.lat, lon: first.lon },
    end: { lat: last.lat, lon: last.lon },
    measuredAt: now.toISOString(),
  };
}

// ---- loading, with a copy in Blob ----

const memory = new Map<string, { at: number; profile: PassProfile }>();
export function resetProfileCache() {
  memory.clear();
  misses.clear();
  inflight.clear();
}

const storePath = (passId: string) => `${STORE_PREFIX}${passId}.json`;
/** Marks a pass NVDB couldn't give us a line for, so the schedule tries others first. */
const nonePath = (passId: string) => `${STORE_PREFIX}${passId}.none`;
/** How long before we try such a pass again. */
const NONE_RETRY_MS = 7 * 24 * 3_600_000;

/**
 * The stored copy; null when there is none (or it is from an older way of measuring); "failed" when
 * Blob didn't answer in time or answered with an error. A failed read must not count as "never
 * measured", or every page view of a measured pass goes to NVDB while Blob is slow (Hardangervidda,
 * Dec 30 2026: Blob answered 429 in the morning, and the page then timed out on NVDB).
 */
async function readStored(passId: string): Promise<PassProfile | null | "failed"> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  try {
    const { get } = await import("@vercel/blob");
    const read = (async () => {
      const res = await get(storePath(passId), { access: "private", useCache: false });
      return res ? (JSON.parse(await new Response(res.stream).text()) as PassProfile) : null;
    })();
    const timeout = new Promise<"failed">((resolve) => setTimeout(() => resolve("failed"), 2500).unref?.());
    const p = await Promise.race([read, timeout]);
    if (p === "failed") return p;
    return p && p.version === PROFILE_VERSION ? p : null;
  } catch {
    return "failed";
  }
}

async function store(p: PassProfile): Promise<void> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return;
  const { put } = await import("@vercel/blob");
  await put(storePath(p.passId), JSON.stringify(p), {
    access: "private",
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: "application/json",
  });
}

/**
 * Fetches the road from NVDB and measures it. Null when NVDB has no line that reaches both ends;
 * then it logs why, so the log says what went wrong for a pass that never gets a profile.
 */
export async function measurePass(
  passId: string,
  road: string,
  points: LatLon[],
  fetcher: typeof fetch = fetch,
  timeoutMs = 8000,
  now = new Date(),
  signal?: AbortSignal,
): Promise<PassProfile | null> {
  const ref = roadRef(road);
  const bbox = profileBbox(points);
  if (!ref || !bbox) {
    console.warn(`profile ${passId}: no road line: ${!ref ? `road "${road}" has no NVDB reference` : "no box around its points"}`);
    return null;
  }
  const start = points[0];
  const end = points[points.length - 1];
  const got = await fetchSegments(ref, bbox, fetcher, timeoutMs, signal);
  const line = roadLine(got.segments, start, end);
  const p = measureProfile(passId, road, line, start, end, now);
  if (!p) {
    const gap = (q: LatLon) => (line.length ? `${nearestKm(line, q).toFixed(1)} km` : "-");
    console.warn(
      `profile ${passId}: no road line: ${ref}, ${got.segments.length} pieces in ${got.pages} page(s)${got.truncated ? " (cut off at the page limit)" : ""}, ` +
        `joined line ${line.length} points, start ${gap(start)} and end ${gap(end)} from it (limit ${MAX_END_GAP_KM} km)`,
    );
  }
  return p;
}

const nearestKm = (line: Pt3[], p: LatLon) => nearestIndex(line, p).km;

/**
 * Why a pass has no profile, for the page and the chat to say so plainly:
 * - "no-ends": the data we read for it doesn't say where its stretch starts and ends, so there is nothing to measure;
 * - "no-road-line": NVDB had no connected road line between those ends when we last tried (we try again weekly);
 * - "not-measured": we know the ends but haven't measured it yet;
 * - "unavailable": we couldn't read the stored copy or reach NVDB just now.
 */
export type ProfileGap = "no-ends" | "no-road-line" | "not-measured" | "unavailable";
export type ProfileResult = { profile: PassProfile } | { gap: ProfileGap };

/** Passes we just found without a profile, so a wave of page views doesn't ask Blob and NVDB each time. */
const misses = new Map<string, { at: number; gap: ProfileGap }>();
const MISS_MS: Partial<Record<ProfileGap, number>> = {
  "no-road-line": MEMORY_TTL_MS,
  // Long enough that a busy page doesn't hammer NVDB while it is down, short enough to recover soon.
  unavailable: 10 * 60_000,
};
/** One live measurement per pass at a time in this process: page views that arrive meanwhile share it. */
const inflight = new Map<string, Promise<ProfileResult>>();
/** All the time a live measurement gets, every NVDB page together. The schedule has longer (warmProfiles). */
export const LIVE_BUDGET_MS = 6000;

/**
 * The pass's profile, or why there is none: from memory, else the copy in Blob, else (when `live`
 * and the pass has its line from DATEX) measured now and stored. A pass NVDB has no line for is
 * not measured live again until the weekly retry, and a failed Blob read is "unavailable", not
 * a reason to go to NVDB.
 */
export async function profileOrGap(
  passId: string,
  road: string,
  points: LatLon[],
  opts: { live?: boolean; fetcher?: typeof fetch; now?: number; signal?: AbortSignal } = {},
): Promise<ProfileResult> {
  const now = opts.now ?? Date.now();
  const hit = memory.get(passId);
  if (hit && now - hit.at < MEMORY_TTL_MS) return { profile: hit.profile };
  if (points.length < 2) return { gap: "no-ends" };
  const miss = misses.get(passId);
  if (miss && now - miss.at < (MISS_MS[miss.gap] ?? 0)) return { gap: miss.gap };
  const keep = (p: PassProfile): ProfileResult => {
    memory.set(passId, { at: now, profile: p });
    misses.delete(passId);
    return { profile: p };
  };
  const gap = (g: ProfileGap): ProfileResult => {
    if (MISS_MS[g]) misses.set(passId, { at: now, gap: g });
    return { gap: g };
  };

  const stored = await readStored(passId);
  if (stored === "failed") return gap("unavailable");
  if (stored) return keep(stored);
  const known = await profileGap(passId, points, now);
  if (known === "no-road-line") return gap(known);
  if (!opts.live) return { gap: known };

  const running = inflight.get(passId);
  if (running) return running;
  const job = (async (): Promise<ProfileResult> => {
    try {
      const p = await measurePass(passId, road, points, opts.fetcher ?? fetch, LIVE_BUDGET_MS, new Date(now), opts.signal);
      if (!p) {
        await markNone(passId, now).catch(() => {});
        return gap("no-road-line");
      }
      await store(p).catch((e) => console.error(`profile ${passId}: could not store`, e));
      return keep(p);
    } catch (e) {
      // A caller that gave up isn't NVDB being down: say nothing, and don't remember it as a miss.
      if (opts.signal?.aborted) return { gap: "unavailable" };
      console.error(`profile ${passId}: NVDB unavailable`, e);
      return gap("unavailable");
    } finally {
      inflight.delete(passId);
    }
  })();
  inflight.set(passId, job);
  return job;
}

/** The pass's profile, or null when there is none (profileOrGap says why). */
export async function loadProfile(
  passId: string,
  road: string,
  points: LatLon[],
  opts: { live?: boolean; fetcher?: typeof fetch; now?: number; signal?: AbortSignal } = {},
): Promise<PassProfile | null> {
  const r = await profileOrGap(passId, road, points, opts);
  return "profile" in r ? r.profile : null;
}

/** Note that NVDB gave no usable line for this pass, so the schedule waits a week before trying again. */
async function markNone(passId: string, now: number): Promise<void> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return;
  const { put } = await import("@vercel/blob");
  await put(nonePath(passId), new Date(now).toISOString(), { access: "private", allowOverwrite: true, addRandomSuffix: false, contentType: "text/plain" });
}

/** Which of the gaps applies to a pass with no stored profile: no ends, no road line (tried within a week), or not yet measured. */

export async function profileGap(passId: string, points: LatLon[], now = Date.now()): Promise<Exclude<ProfileGap, "unavailable">> {
  if (points.length < 2) return "no-ends";
  if (!process.env.BLOB_READ_WRITE_TOKEN) return "not-measured";
  try {
    const { head } = await import("@vercel/blob");
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000).unref?.());
    const meta = await Promise.race([head(nonePath(passId)).catch(() => null), timeout]);
    return meta && now - new Date(meta.uploadedAt).getTime() < NONE_RETRY_MS ? "no-road-line" : "not-measured";
  } catch {
    return "not-measured";
  }
}

/** The plain-English line for each gap, for chat answers. Pages have their own, in four languages. */
export const PROFILE_GAP_TEXT: Record<ProfileGap, string> = {
  "no-ends":
    "We can't measure the climb and the bends for this pass yet: the data we read from Statens vegvesen doesn't say where its stretch starts and ends.",
  "no-road-line":
    "NVDB, Statens vegvesen's road database, had no connected road line between this pass's ends when we last tried, so the climb and the bends are missing. We try again every week.",
  "not-measured": "We haven't measured this pass yet. We measure a few passes every 15 minutes, so try again later.",
  unavailable:
    "We couldn't read the climb and the bends for this pass just now: NVDB, Statens vegvesen's road database, or our stored copy didn't answer in time. Try again in a few minutes.",
};

/**
 * Run by the 15-minute schedule: measures up to `max` passes that have no stored profile, or one
 * older than PROFILE_MAX_AGE_MS, so pages can show them without waiting for NVDB.
 */
export async function warmProfiles(
  passes: { id: string; road: string; points?: LatLon[] }[],
  max = 2,
  fetcher: typeof fetch = fetch,
  now = Date.now(),
): Promise<string[]> {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return [];
  const { list } = await import("@vercel/blob");
  const age = new Map<string, number>();
  const none = new Map<string, number>();
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: STORE_PREFIX, cursor, limit: 1000 });
    for (const b of page.blobs) {
      const name = b.pathname.slice(STORE_PREFIX.length);
      const ms = now - new Date(b.uploadedAt).getTime();
      if (name.endsWith(".json")) age.set(name.slice(0, -5), ms);
      else if (name.endsWith(".none")) none.set(name.slice(0, -5), ms);
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  const due = passes.filter(
    (p) =>
      (p.points?.length ?? 0) >= 2 &&
      (!age.has(p.id) || age.get(p.id)! > PROFILE_MAX_AGE_MS) &&
      !(none.has(p.id) && none.get(p.id)! < NONE_RETRY_MS),
  );
  const { put } = await import("@vercel/blob");
  const done: string[] = [];
  // One pass at a time, each on its own: a pass NVDB is slow for no longer stops the others in the run.
  // An older copy stays in Blob until a new measurement replaces it, so a failed re-measure loses nothing.
  for (const p of due.slice(0, max)) {
    try {
      const profile = await measurePass(p.id, p.road, p.points!, fetcher, 15_000, new Date(now));
      if (profile) {
        await store(profile);
        done.push(p.id);
      } else {
        await markNone(p.id, now);
      }
    } catch (e) {
      console.error(`profile ${p.id}: NVDB unavailable on the schedule`, e);
    }
  }
  return done;
}
