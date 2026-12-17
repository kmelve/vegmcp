// PILOT SOURCE, until the DATEX account arrives.
//
// Limited public pilot (the maintainer's decision, Dec 9, 2026): a machine we run reads the
// page every 15 minutes (scripts/pilot-publish.ts) and uploads a snapshot to a
// private Vercel Blob store. The public deployment only reads that snapshot, so
// visitor traffic never reaches vegvesen.no. The browser below never runs on Vercel.
//
// Reads the public mountain pass list on vegvesen.no/trafikk the way any
// visitor's browser does: a real headless browser loads the page and we read
// what it shows. We send no app ID or other borrowed header, and we don't call
// Vegvesen's backend ourselves. robots.txt on www.vegvesen.no allows /trafikk
// (checked Dec 9, 2026). One page load per refresh, cached for 15 minutes by
// default (never under 10), so a few loads an hour at most.
//
// Needs Playwright on the machine that runs it (not a dependency of vegmcp):
//   npm i -D playwright && npx playwright install chromium
// Refuses to run on Vercel: this source is not for a public service.

import { normaliseRoad } from "./roads";
import type { Effect, RoadMessage } from "./situations";

export const WEB_LIST_URL = "https://www.vegvesen.no/trafikk/hvaskjer?layers=fo";
/** The same traffic page with the tunnel layer: vegvesen.no's selected tunnels and their status. */
export const WEB_TUNNEL_URL = "https://www.vegvesen.no/trafikk/hvaskjer?layers=tun";
export const WEB_USER_AGENT =
  "vegmcp-pilot/0.1 (local test; low-rate read of public vegvesen.no traffic pages)";

export const WEB_ATTRIBUTION = "Kilde: Statens vegvesen, https://www.vegvesen.no/trafikk/. Source: Norwegian Public Roads Administration.";
export const WEB_PILOT_NOTE =
  "Pilot: mountain pass and tunnel status read every 15 minutes from Statens vegvesen's public traffic pages (https://www.vegvesen.no/trafikk/). Covers mountain passes and the tunnels vegvesen.no lists, not other traffic messages. Can be up to about 15 minutes behind; check https://www.vegvesen.no/trafikk/ before driving.";

/** Where the pilot snapshot lives in the private Blob store. */
export const PILOT_SNAPSHOT_PATH = "pilot/passes.json";
/** Older than this, the pilot data is treated as unavailable rather than served. */
export const PILOT_MAX_AGE_MS = 45 * 60_000;

export interface PilotSnapshot {
  v: 1;
  fetchedAt: number; // when the pass page was read
  source: string; // the pass page that was read
  rows: WebPassRow[];
  // Tunnels, read from a second page in the same round. Missing if never read.
  tunnelsFetchedAt?: number; // when the tunnel page was last read successfully
  tunnelSource?: string;
  tunnels?: WebTunnelRow[];
}

export interface WebTunnelRow {
  id: string; // vegvesen.no tunnel page id
  name: string; // e.g. "Oslofjordtunnelen"
  road: string; // as shown, e.g. "E134"
  status: string; // as shown, e.g. "Åpen", "Stengt"
  notes: string[]; // further lines on the card, Norwegian as published
  url: string; // the tunnel's page on vegvesen.no
  lat?: number;
  lon?: number;
}

/** One row of the pass list as the page shows it. */
export interface WebPassRow {
  id: string; // vegvesen.no pass page id
  name: string; // e.g. "Hardangervidda"
  road: string; // as shown, e.g. "Rv. 7"
  status: string; // e.g. "Åpen", "Stengt", "Vinterstengt", "Stengt i perioder"
  notes: string[]; // e.g. "Neste 6t: Høy risiko", "Stenger i dag kl. 21:00"
  lat?: number; // WGS84 centre of the pass, as vegvesen.no's own map places it
  lon?: number;
  /**
   * A few points along the pass's road, first and last at its ends: from DATEX, or on the pilot from the
   * stretch line in the map data the list page already loads. Used for the weather along it and for
   * measuring the climb and bends.
   */
  points?: { lat: number; lon: number }[];
  /** Set when the row comes from the DATEX mountain pass feed rather than the pilot read. */
  source?: "datex";
  /** DATEX only: status for heavy goods vehicles when it differs from the general one. */
  heavyVehicles?: string;
  /** DATEX only: the newest version time of the traffic messages the notes come from. */
  updated?: string;
  /** DATEX only: highest closure and convoy risk over the next hours, and an operator's "may close" flag. */
  forecast?: { hours: number; closureRiskPercent?: number; convoyRiskPercent?: number; possibly?: "closed" | "convoy" };
  /** DATEX only: the traffic messages (situations) Vegvesen links to the pass's status. */
  situationIds?: string[];
  /** DATEX only: when Vegvesen last set the pass's status. */
  statusSince?: string;
  /**
   * Set when the status shown isn't the row's own: a DATEX closure message in force now closed a pass
   * an older read showed open ("message"), or another read showed it closed ("other_read").
   */
  closedBy?: "message" | "other_read";
}

// The pass list page loads its map data from this address. We read the response the
// page already receives; we make no extra request.
const PASS_GEO_URL = /\/fjelloverganger-backend\.atlas\.vegvesen\.no\/v\d+\/fjelloverganger(\?|$)/;
const TUNNEL_GEO_URL = /\/fjelloverganger-backend\.atlas\.vegvesen\.no\/v\d+\/tunneler(\?|$)/;

/** Centre points by vegvesen.no pass id, from the page's map data (GeoJSON, lon/lat). */
export function passCentres(geo: unknown): Map<string, [number, number]> {
  const out = new Map<string, [number, number]>();
  const features = (geo as { features?: unknown[] } | null)?.features;
  if (!Array.isArray(features)) return out;
  for (const f of features as any[]) {
    const c = f?.properties?.senter?.coordinates;
    const id = f?.id ?? f?.properties?.id;
    if (id == null || !Array.isArray(c) || c.length < 2) continue;
    const [lon, lat] = c.map(Number);
    if (Number.isFinite(lat) && Number.isFinite(lon) && lat > 57 && lat < 72 && lon > 3 && lon < 32) out.set(String(id), [lat, lon]);
  }
  return out;
}

type Pt = { lat: number; lon: number };
const inNorway = (lat: number, lon: number) => Number.isFinite(lat) && Number.isFinite(lon) && lat > 57 && lat < 72 && lon > 3 && lon < 32;

/** The line parts of a GeoJSON LineString or MultiLineString (lon/lat), or null for anything else. */
function lineParts(g: any): Pt[][] | null {
  const toPts = (cs: unknown) =>
    Array.isArray(cs) ? cs.map((c: any) => ({ lat: Number(c?.[1]), lon: Number(c?.[0]) })).filter((p) => inNorway(p.lat, p.lon)) : [];
  if (g?.type === "LineString") return [toPts(g.coordinates)];
  if (g?.type === "MultiLineString" && Array.isArray(g.coordinates)) return g.coordinates.map(toPts);
  if (g?.type === "GeometryCollection" && Array.isArray(g.geometries)) {
    const parts = g.geometries.flatMap((x: any) => lineParts(x) ?? []);
    return parts.length ? parts : null;
  }
  return null;
}

/**
 * Ends of a stretch and three points between them, from its line parts. With several parts the ends are
 * the two part ends furthest apart; the points between are spread along the line from one end to the other.
 */
export function stretchPoints(parts: Pt[][]): Pt[] | null {
  const all = parts.flat();
  if (all.length < 2) return null;
  const ends = parts.filter((p) => p.length).flatMap((p) => [p[0], p[p.length - 1]]);
  // Distances in degrees, with longitude scaled for latitude: plenty to pick ends and order points.
  const k = Math.cos((all[0].lat * Math.PI) / 180);
  const d2 = (a: Pt, b: Pt) => (a.lat - b.lat) ** 2 + ((a.lon - b.lon) * k) ** 2;
  let best: [Pt, Pt] = [ends[0], ends[1]];
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) if (d2(ends[i], ends[j]) > d2(...best)) best = [ends[i], ends[j]];
  const [a, b] = best;
  if (d2(a, b) === 0) return null;
  // Start in the west (or the south when the stretch runs north-south), as DATEX lines mostly do.
  const [start, end] = Math.abs(b.lon - a.lon) * k >= Math.abs(b.lat - a.lat) ? (a.lon <= b.lon ? [a, b] : [b, a]) : a.lat <= b.lat ? [a, b] : [b, a];
  const vx = (end.lon - start.lon) * k;
  const vy = end.lat - start.lat;
  const along = (p: Pt) => ((p.lon - start.lon) * k * vx + (p.lat - start.lat) * vy) / (vx * vx + vy * vy);
  const sorted = [...all].sort((x, y) => along(x) - along(y));
  const at = (f: number) => sorted[Math.min(sorted.length - 1, Math.round(f * (sorted.length - 1)))];
  const mid = [0.25, 0.5, 0.75].map(at);
  const r = (p: Pt) => ({ lat: Math.round(p.lat * 1e6) / 1e6, lon: Math.round(p.lon * 1e6) / 1e6 });
  return [...new Map([start, ...mid, end].map(r).map((p) => [`${p.lat},${p.lon}`, p])).values()];
}

/**
 * Points along each pass's stretch by vegvesen.no pass id, from the line in the page's map data: the
 * feature's own geometry, or a line kept in one of its properties. Passes without a line are left out.
 */
export function passLines(geo: unknown): Map<string, Pt[]> {
  const out = new Map<string, Pt[]>();
  const features = (geo as { features?: unknown[] } | null)?.features;
  if (!Array.isArray(features)) return out;
  for (const f of features as any[]) {
    const id = f?.id ?? f?.properties?.id;
    if (id == null) continue;
    const candidates = [f?.geometry, ...Object.values(f?.properties ?? {})];
    for (const g of candidates) {
      const parts = lineParts(g);
      const pts = parts && stretchPoints(parts);
      if (pts && pts.length >= 2) {
        out.set(String(id), pts);
        break;
      }
    }
  }
  return out;
}

export function addCentres<R extends { id: string }>(
  rows: R[],
  centres: Map<string, [number, number]>,
  lines: Map<string, Pt[]> = new Map(),
): (R & { lat?: number; lon?: number; points?: Pt[] })[] {
  return rows.map((r) => {
    const c = centres.get(r.id);
    const pts = lines.get(r.id);
    return { ...r, ...(c ? { lat: c[0], lon: c[1] } : {}), ...(pts ? { points: pts } : {}) };
  });
}

export interface WebPass extends WebPassRow {
  roadId: string | null; // normalised, e.g. "Rv7"
  effect: Effect | null; // null = open with nothing to report
  url: string;
}

export function statusEffect(status: string, notes: string[]): Effect | null {
  const s = status.toLowerCase();
  if (s.startsWith("vinterstengt")) return "winter_closed";
  if (s.includes("kolonne")) return "convoy";
  if (s.includes("stengt i perioder") || s.includes("periodevis")) return "intermittent_closures";
  if (s.startsWith("stengt")) return "closed";
  if (s.startsWith("åpen")) {
    if (notes.some((n) => /steng|kolonne/i.test(n))) return "other"; // a closure or convoy is coming
    if (notes.some((n) => /risiko/i.test(n) && !/lav risiko/i.test(n))) return "weather";
    // Any other note (slippery road, roadworks, animals on the road) is something to know about.
    // Forecast lines ("Neste 6t: Lav risiko") alone don't count.
    if (notes.some((n) => n.trim() && !/risiko/i.test(n))) return "other";
    return null;
  }
  return "other";
}

/** Status and notes as one text, without a doubled full stop ("stengt.. Nattestengt"). */
export function joinNotes(status: string, notes: string[]): string {
  // Vegvesen's text stays as written: only the separator is skipped after a full stop.
  return [status, ...notes]
    .map((t) => t.trim())
    .filter(Boolean)
    .reduce((out, t) => (out ? `${out}${/[.!?]$/.test(out) ? " " : ". "}${t}` : t), "");
}

export function toWebPasses(rows: WebPassRow[]): WebPass[] {
  const seen = new Set<string>();
  const out: WebPass[] = [];
  for (const r of rows) {
    if (!r.id || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push({
      ...r,
      roadId: normaliseRoad(r.road),
      effect: statusEffect(r.status, r.notes),
      url: `https://www.vegvesen.no/trafikk/fjelloverganger/${r.id}`,
    });
  }
  return out;
}

export interface WebTunnel extends WebTunnelRow {
  roadId: string | null;
  effect: Effect | null;
  /** Set when a DATEX closure in force now closed a tunnel the list shows open: its text, and when it ends or next lifts. */
  datexClosure?: { text: string; reopens?: string };
}

/** Tunnel rows from the pilot snapshot, deduped, with the same status reading as passes. */
export function toWebTunnels(rows: WebTunnelRow[]): WebTunnel[] {
  const seen = new Set<string>();
  const out: WebTunnel[] = [];
  for (const r of rows) {
    if (!r.id || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push({ ...r, roadId: normaliseRoad(r.road), effect: statusEffect(r.status, r.notes), url: r.url || `https://www.vegvesen.no/trafikk/tunneler/${r.id}` });
  }
  return out;
}

/** Turn passes with something to report into messages the query layer understands. */
export function webPassesToMessages(passes: WebPass[]): RoadMessage[] {
  return passes
    .filter((p) => p.effect && p.roadId)
    .map((p) => ({
      id: `web-${p.id}`,
      recordType: "webPassStatus",
      effect: p.effect!,
      roads: [p.roadId!],
      roadName: p.name,
      locationText: p.name,
      // Norwegian text exactly as the page shows it.
      text: joinNotes(p.status, p.notes),
      validityStatus: "active",
      points: [],
    }));
}

/** Runs inside the page. Kept as plain JS so the browser can execute it. */
const extractFor = (kind: string) => `(() => {
  const rows = [];
  for (const a of document.querySelectorAll('a[href*="/trafikk/${kind}/"]')) {
    const m = a.getAttribute('href').match(/${kind}\\/(\\d+)/);
    const h = a.querySelector('h3');
    if (!m || !h) continue;
    const clean = (t) => (t || '').replace(/\\s+/g, ' ').trim();
    const ps = [...a.querySelectorAll('p')].map((p) => clean(p.textContent)).filter(Boolean);
    if (ps.length < 2) continue;
    rows.push({ id: m[1], name: clean(h.textContent), road: ps[0], status: ps[1], notes: ps.slice(2) });
  }
  return rows;
})()`;
export const EXTRACT = extractFor("fjelloverganger");
export const EXTRACT_TUNNELS = extractFor("tunneler");

const rowSelector = (kind: string) => `a[href*="/trafikk/${kind}/"] h3`;
const ROW_SELECTOR = rowSelector("fjelloverganger");

/**
 * The list may render more rows as you scroll. Scroll the last row into view
 * (works for the window and for an inner scroll box) until the row count stays
 * the same three times in a row, or 30 rounds at most. Same single page load.
 */
export async function settleList(
  page: { evaluate: (js: string) => Promise<any>; waitForTimeout: (ms: number) => Promise<void> },
  { maxRounds = 30, stableRounds = 3, waitMs = 700, selector = ROW_SELECTOR } = {},
): Promise<number> {
  const step = `(() => {
    const rows = document.querySelectorAll('${selector}');
    rows[rows.length - 1]?.scrollIntoView({ block: 'end' });
    window.scrollTo(0, document.body.scrollHeight);
    return rows.length;
  })()`;
  let last = -1, same = 0, count = 0;
  for (let i = 0; i < maxRounds && same < stableRounds; i++) {
    count = await page.evaluate(step);
    same = count === last ? same + 1 : 0;
    last = count;
    await page.waitForTimeout(waitMs);
  }
  return count;
}

interface Layer { url: string; kind: string; geo: RegExp; what: string }
const LAYERS = {
  passes: { url: WEB_LIST_URL, kind: "fjelloverganger", geo: PASS_GEO_URL, what: "mountain passes" },
  tunnels: { url: WEB_TUNNEL_URL, kind: "tunneler", geo: TUNNEL_GEO_URL, what: "tunnels" },
} satisfies Record<string, Layer>;

/** One read of a vegvesen.no traffic list page: the rows it shows, with centre points from the map data the page loads. */
async function loadLayer(layer: Layer, url = layer.url): Promise<(WebPassRow & { lat?: number; lon?: number })[]> {
  if (process.env.VERCEL) {
    throw new Error("The vegvesen.no pilot reader runs only on the pilot machine, never on Vercel.");
  }
  const name = "playwright";
  let pw: any;
  try {
    pw = await import(/* @vite-ignore */ name);
  } catch {
    throw new Error("The pilot source needs Playwright: npm i -D playwright && npx playwright install chromium");
  }
  const browser = await pw.chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ userAgent: WEB_USER_AGENT, locale: "nb-NO", timezoneId: "Europe/Oslo" });
    const page = await context.newPage();
    let geo: Promise<unknown> | undefined;
    page.on("response", (res: any) => {
      if (!geo && layer.geo.test(res.url()) && res.ok()) geo = res.json().catch(() => null);
    });
    const selector = rowSelector(layer.kind);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForSelector(selector, { timeout: 90_000 });
    await settleList(page, { selector });
    const rows: WebPassRow[] = await page.evaluate(extractFor(layer.kind));
    if (!rows.length) throw new Error(`vegvesen.no showed no ${layer.what}; the page layout may have changed.`);
    // Positions and lines are a bonus: without them the rows are still published.
    const data = geo ? await geo : null;
    return addCentres(rows, passCentres(data), layer.kind === "fjelloverganger" ? passLines(data) : undefined);
  } finally {
    await browser.close();
  }
}

export function loadWebPassRows(url = WEB_LIST_URL): Promise<WebPassRow[]> {
  return loadLayer(LAYERS.passes, url);
}

export async function loadWebTunnelRows(): Promise<WebTunnelRow[]> {
  const rows = await loadLayer(LAYERS.tunnels);
  return rows.map((r) => ({ ...r, url: `https://www.vegvesen.no/trafikk/tunneler/${r.id}` }));
}
