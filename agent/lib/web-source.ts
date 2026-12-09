// PILOT SOURCE, until the DATEX account arrives.
//
// Limited public pilot (Knut's decision, Dec 9, 2026): a machine we run reads the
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
export const WEB_USER_AGENT =
  "vegmcp-pilot/0.1 (local test; low-rate read of public vegvesen.no traffic pages)";

export const WEB_ATTRIBUTION = "Kilde: Statens vegvesen, vegvesen.no/trafikk. Source: Norwegian Public Roads Administration.";
export const WEB_PILOT_NOTE =
  "Pilot: mountain pass status read every 15 minutes from Statens vegvesen's public traffic pages (vegvesen.no/trafikk). Covers mountain passes only, not other traffic messages. Can be up to about 15 minutes behind; check vegvesen.no/trafikk before driving.";

/** Where the pilot snapshot lives in the private Blob store. */
export const PILOT_SNAPSHOT_PATH = "pilot/passes.json";
/** Older than this, the pilot data is treated as unavailable rather than served. */
export const PILOT_MAX_AGE_MS = 45 * 60_000;

export interface PilotSnapshot {
  v: 1;
  fetchedAt: number; // when the page was read
  source: string; // the page that was read
  rows: WebPassRow[];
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
}

// The pass list page loads its map data from this address. We read the response the
// page already receives; we make no extra request.
const PASS_GEO_URL = /\/fjelloverganger-backend\.atlas\.vegvesen\.no\/v\d+\/fjelloverganger(\?|$)/;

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

export function addCentres(rows: WebPassRow[], centres: Map<string, [number, number]>): WebPassRow[] {
  return rows.map((r) => {
    const c = centres.get(r.id);
    return c ? { ...r, lat: c[0], lon: c[1] } : r;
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
    return null;
  }
  return "other";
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
      text: [p.status, ...p.notes].join(". "),
      validityStatus: "active",
      points: [],
    }));
}

/** Runs inside the page. Kept as plain JS so the browser can execute it. */
export const EXTRACT = `(() => {
  const rows = [];
  for (const a of document.querySelectorAll('a[href*="/trafikk/fjelloverganger/"]')) {
    const m = a.getAttribute('href').match(/fjelloverganger\\/(\\d+)/);
    const h = a.querySelector('h3');
    if (!m || !h) continue;
    const clean = (t) => (t || '').replace(/\\s+/g, ' ').trim();
    const ps = [...a.querySelectorAll('p')].map((p) => clean(p.textContent)).filter(Boolean);
    if (ps.length < 2) continue;
    rows.push({ id: m[1], name: clean(h.textContent), road: ps[0], status: ps[1], notes: ps.slice(2) });
  }
  return rows;
})()`;

const ROW_SELECTOR = 'a[href*="/trafikk/fjelloverganger/"] h3';

/**
 * The list may render more rows as you scroll. Scroll the last row into view
 * (works for the window and for an inner scroll box) until the row count stays
 * the same three times in a row, or 30 rounds at most. Same single page load.
 */
export async function settleList(
  page: { evaluate: (js: string) => Promise<any>; waitForTimeout: (ms: number) => Promise<void> },
  { maxRounds = 30, stableRounds = 3, waitMs = 700 } = {},
): Promise<number> {
  const step = `(() => {
    const rows = document.querySelectorAll('${ROW_SELECTOR}');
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

export async function loadWebPassRows(url = WEB_LIST_URL): Promise<WebPassRow[]> {
  if (process.env.VERCEL) {
    throw new Error("The vegvesen.no pilot source is for local testing only and is switched off on Vercel. Use DATEX credentials there.");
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
    const context = await browser.newContext({ userAgent: WEB_USER_AGENT, locale: "nb-NO" });
    const page = await context.newPage();
    let geo: Promise<unknown> | undefined;
    page.on("response", (res: any) => {
      if (!geo && PASS_GEO_URL.test(res.url()) && res.ok()) geo = res.json().catch(() => null);
    });
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.waitForSelector(ROW_SELECTOR, { timeout: 45_000 });
    await settleList(page);
    const rows: WebPassRow[] = await page.evaluate(EXTRACT);
    if (!rows.length) throw new Error("vegvesen.no showed no mountain passes; the page layout may have changed.");
    // Positions are a bonus: without them the rows are still published.
    return addCentres(rows, passCentres(geo ? await geo : null));
  } finally {
    await browser.close();
  }
}
