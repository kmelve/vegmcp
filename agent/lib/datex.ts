import { parseSituationPublication, type RoadMessage } from "./situations";
import type { WebPass, WebTunnel } from "./web-source";

export const SITUATION_URL =
  process.env.DATEX_SITUATION_URL ??
  "https://datex-server-get-v3-1.atlas.vegvesen.no/datexapi/GetSituation/pullsnapshotdata";

export const ATTRIBUTION =
  "Kilde: Statens vegvesen (DATEX II), Norsk lisens for offentlige data (NLOD). Source: Norwegian Public Roads Administration.";

// Statens vegvesen's DATEX terms: Norwegian messages must not be translated,
// must not be distorted, and must credit Statens vegvesen as the source.
export const TERMS_NOTE =
  "Message text is Statens vegvesen's Norwegian original. Their terms say it must not be translated to other languages or changed. Quote it as is, in Norwegian; you may explain road, status and times in the user's language.";

export class MissingCredentialsError extends Error {
  constructor() {
    super(
      "No DATEX credentials configured. Set DATEX_USERNAME and DATEX_PASSWORD (free account from Statens vegvesen), or set VEGMCP_DEMO=1 to use sample data.",
    );
  }
}

export interface Snapshot {
  fetchedAt: number;
  messages: RoadMessage[];
  demo: boolean;
  /** Set when the temporary vegvesen.no pilot source is used. */
  web?: { passes: WebPass[]; tunnels?: WebTunnel[]; tunnelsFetchedAt?: number };
  /** Set when messages come from DATEX while passes and tunnels still come from the pilot. */
  datex?: { fetchedAt: number } | { error: string; lastGoodAt?: number };
  /**
   * Set when pass status comes from the DATEX 3.6 mountain pass feed: when it was read,
   * how many passes it gave and how many still came from the pilot. An error means the
   * feed failed and every pass came from the pilot.
   */
  passFeed?: { fetchedAt: number; datexPasses: number; pilotPasses: number } | { error: string };
}

const TTL_MS = Number(process.env.VEGMCP_CACHE_SECONDS ?? 120) * 1000;
// Pilot source: 15 minutes by default, never under 10, to keep the load low.
const WEB_TTL_MS = Math.max(Number(process.env.VEGMCP_WEB_CACHE_SECONDS ?? 900), 600) * 1000;
const useWeb = () => process.env.VEGMCP_SOURCE === "web";
// Pilot snapshot from Blob: explicit, or by default when there are no DATEX credentials but a Blob store is connected.
const usePilot = () =>
  process.env.VEGMCP_SOURCE === "pilot" ||
  (!process.env.VEGMCP_SOURCE && !process.env.DATEX_USERNAME && !!process.env.BLOB_READ_WRITE_TOKEN);
// DATEX for road messages while the pilot keeps the pass and tunnel lists: the default
// once both DATEX credentials and a Blob store are configured, so adding the DATEX
// credentials changes messages only, not the 83 passes or the tunnels.
const useHybrid = () =>
  process.env.VEGMCP_SOURCE === "datex+pilot" ||
  (!process.env.VEGMCP_SOURCE && !!process.env.DATEX_USERNAME && !!process.env.BLOB_READ_WRITE_TOKEN);
// Pass status from the DATEX 3.6 mountain pass feed, with the pilot for tunnels and any pass
// the feed lacks. Vegvesen still calls 3.6 early testing, so it's on by default only in
// Vercel preview deployments; VEGMCP_PASS_SOURCE=datex turns it on elsewhere, =pilot off.
const useDatexPasses = () =>
  !!process.env.DATEX_USERNAME &&
  (process.env.VEGMCP_PASS_SOURCE === "datex" || (!process.env.VEGMCP_PASS_SOURCE && process.env.VERCEL_ENV === "preview"));
// The pass locations change rarely; Vegvesen updates them once a day.
const PASS_LOCATIONS_TTL_MS = 6 * 3_600_000;
// How often a running instance re-reads the snapshot from Blob.
const PILOT_RELOAD_MS = 60_000;
let pilotLoadedAt = 0;
let cache: Snapshot | undefined;
let inflight: Promise<Snapshot> | undefined;

// fast-xml-parser is imported lazily to keep cold starts small.
let parser: { parse(x: string): unknown } | undefined;
async function getParser() {
  if (!parser) {
    const { XMLParser } = await import("fast-xml-parser");
    parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      removeNSPrefix: true,
      parseTagValue: false,
      trimValues: true,
    });
  }
  return parser;
}
function parseWith(xml: string): RoadMessage[] {
  if (!parser) throw new Error("parser not ready");
  return parseSituationPublication(parser.parse(xml));
}

export async function parseSituationXml(xml: string): Promise<RoadMessage[]> {
  await getParser();
  return parseWith(xml);
}

async function loadDemo(): Promise<Snapshot> {
  const { DEMO_SITUATION_XML } = await import("./demo-data");
  return { fetchedAt: Date.now(), messages: await parseSituationXml(DEMO_SITUATION_XML), demo: true };
}

/** One authenticated GET against a DATEX snapshot endpoint. */
async function datexGet(url: string, signal?: AbortSignal): Promise<string> {
  const user = process.env.DATEX_USERNAME;
  const pass = process.env.DATEX_PASSWORD;
  if (!user || !pass) throw new MissingCredentialsError();
  const res = await fetch(url, {
    headers: {
      Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`,
      // The server answered HTTP 406 to a bare "application/xml"; offer the
      // XML types it may label its feed with, and anything as a last resort.
      Accept: "application/xml, text/xml;q=0.9, */*;q=0.1",
    },
    signal,
  });
  if (res.status === 401 || res.status === 403) throw new Error(`DATEX refused the credentials (HTTP ${res.status}).`);
  if (!res.ok) throw new Error(`DATEX request failed: HTTP ${res.status} (${res.headers.get("content-type") ?? "no content type"})`);
  return res.text();
}

async function loadLive(signal?: AbortSignal): Promise<Snapshot> {
  const xml = await datexGet(SITUATION_URL, signal);
  return { fetchedAt: Date.now(), messages: await parseSituationXml(xml), demo: false };
}

async function loadWeb(): Promise<Snapshot> {
  const { loadWebPassRows, toWebPasses, webPassesToMessages } = await import("./web-source");
  const passes = toWebPasses(await loadWebPassRows());
  return { fetchedAt: Date.now(), messages: webPassesToMessages(passes), demo: false, web: { passes } };
}

export class PilotUnavailableError extends Error {}

async function loadPilot(): Promise<Snapshot> {
  const { get } = await import("@vercel/blob");
  const { PILOT_SNAPSHOT_PATH, PILOT_MAX_AGE_MS, toWebPasses, toWebTunnels, webPassesToMessages } = await import("./web-source");
  const res = await get(PILOT_SNAPSHOT_PATH, { access: "private", useCache: false });
  if (!res) throw new PilotUnavailableError("The pilot has no data yet: nothing has been read from vegvesen.no. Check https://www.vegvesen.no/trafikk/ directly.");
  const snap = JSON.parse(await new Response(res.stream).text()) as import("./web-source").PilotSnapshot;
  if (Date.now() - snap.fetchedAt > PILOT_MAX_AGE_MS) {
    throw new PilotUnavailableError(
      `Pilot data is out of date: last read from vegvesen.no at ${new Date(snap.fetchedAt).toISOString()}. Check https://www.vegvesen.no/trafikk/ directly.`,
    );
  }
  const passes = toWebPasses(snap.rows);
  // Tunnels are read in the same round but kept separately; drop them when their own read is too old.
  const freshTunnels = snap.tunnels && snap.tunnelsFetchedAt && Date.now() - snap.tunnelsFetchedAt <= PILOT_MAX_AGE_MS;
  const tunnels = freshTunnels ? toWebTunnels(snap.tunnels!) : undefined;
  return {
    fetchedAt: snap.fetchedAt,
    messages: webPassesToMessages(passes),
    demo: false,
    web: { passes, ...(tunnels ? { tunnels, tunnelsFetchedAt: snap.tunnelsFetchedAt } : {}) },
  };
}

/** The pilot's own read of vegvesen.no, for the spot checks (agent/lib/spot-check.ts); null when it has none fresh. */
export async function loadSitePasses(): Promise<{ passes: NonNullable<Snapshot["web"]>["passes"]; fetchedAt: number } | null> {
  try {
    const s = await loadPilot();
    return s.web ? { passes: s.web.passes, fetchedAt: s.fetchedAt } : null;
  } catch (e) {
    if (e instanceof PilotUnavailableError) return null;
    throw e;
  }
}

let datexCache: { at: number; messages: RoadMessage[] } | undefined;
/** When datexCache's messages were really read; datexCache.at is when they were stored. */
let datexReadAt = 0;

/** Where the last good DATEX messages are kept, so a fresh instance can fall back to them. */
export const LAST_GOOD_PATH = "datex/messages.json";
/** The oldest copy we answer from when DATEX doesn't answer. Older than this, we say we have none. */
export const LAST_GOOD_MAX_MS = 6 * 3_600_000;
/** How long a fallback read from Blob may take before we give up on it. */
const LAST_GOOD_READ_MS = 3_000;

interface LastGood {
  fetchedAt: number;
  messages: RoadMessage[];
}

/**
 * The newest DATEX messages we read without error and under LAST_GOOD_MAX_MS old: this
 * instance's own copy, or else the copy the 15-minute schedule keeps in Blob. Null when
 * neither is fresh enough or Blob doesn't answer in time.
 */
export async function lastGoodMessages(now = Date.now()): Promise<LastGood | null> {
  if (datexCache && now - datexReadAt < LAST_GOOD_MAX_MS) return { fetchedAt: datexReadAt, messages: datexCache.messages };
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  try {
    const { get } = await import("@vercel/blob");
    const read = (async () => {
      const res = await get(LAST_GOOD_PATH, { access: "private", useCache: false });
      return res ? (JSON.parse(await new Response(res.stream).text()) as LastGood) : null;
    })();
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), LAST_GOOD_READ_MS).unref?.());
    const copy = await Promise.race([read, timeout]);
    if (!copy || !Array.isArray(copy.messages) || now - copy.fetchedAt >= LAST_GOOD_MAX_MS) return null;
    return copy;
  } catch (e) {
    console.error(`Last good DATEX copy unavailable: ${failureReason(e)}`);
    return null;
  }
}

/**
 * Keeps the snapshot's DATEX messages in Blob as the last good copy, when they were read just
 * now without error. Run by the 15-minute schedule (agent/schedules/road-history.ts).
 */
export async function saveLastGoodMessages(snap: Snapshot): Promise<boolean> {
  if (!process.env.BLOB_READ_WRITE_TOKEN || snap.demo || !snap.datex || !("fetchedAt" in snap.datex)) return false;
  const { put } = await import("@vercel/blob");
  const copy: LastGood = { fetchedAt: snap.datex.fetchedAt, messages: snap.messages };
  await put(LAST_GOOD_PATH, JSON.stringify(copy), {
    access: "private",
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: "application/json",
    cacheControlMaxAge: 60,
  });
  return true;
}

/**
 * When DATEX fails: the last good messages and when they were read, or the bare error.
 * The error stays in the snapshot either way, so callers can say the feed didn't answer.
 */
async function datexFallback(error: string): Promise<{ datex: { error: string; lastGoodAt?: number }; messages?: RoadMessage[] }> {
  const copy = await lastGoodMessages();
  if (!copy) return { datex: { error } };
  console.error(`Answering from the DATEX copy read at ${new Date(copy.fetchedAt).toISOString()}`);
  return { datex: { error, lastGoodAt: copy.fetchedAt }, messages: copy.messages };
}
let datexInflight: Promise<RoadMessage[]> | undefined;

/** DATEX 3.1 traffic messages, cached for TTL_MS. */
async function datexMessages(signal?: AbortSignal): Promise<{ at: number; messages: RoadMessage[] }> {
  if (!datexCache || Date.now() - datexCache.at >= TTL_MS) {
    datexInflight ??= loadLive(signal)
      .then((s) => s.messages)
      .finally(() => (datexInflight = undefined));
    datexCache = { messages: await datexInflight, at: Date.now() };
    datexReadAt = datexCache.at;
  }
  return { at: datexReadAt, messages: datexCache.messages };
}

/** Our own error text (HTTP status, timeout or parse error), never the credentials. */
function failureReason(e: unknown): string {
  const cause = e instanceof Error && e.cause ? ` (${(e.cause as { code?: string; message?: string }).code ?? (e.cause as Error).message})` : "";
  return (e instanceof Error ? `${e.name}: ${e.message}${cause}` : String(e)).slice(0, 300);
}

async function loadHybrid(signal?: AbortSignal): Promise<Snapshot> {
  const pilot = await loadPilot();
  try {
    const d = await datexMessages(signal);
    return { ...pilot, messages: d.messages, datex: { fetchedAt: d.at } };
  } catch (e) {
    // Keep answering from the pilot when DATEX is down or refuses the credentials.
    const reason = failureReason(e);
    console.error(`DATEX read failed: ${reason}`);
    const fb = await datexFallback(reason);
    return { ...pilot, ...(fb.messages ? { messages: fb.messages } : {}), datex: fb.datex };
  }
}

let passLocations: { at: number; byId: Map<string, import("./mountain-pass-datex").PassLocation> } | undefined;
let passData: { at: number; byId: Map<string, import("./mountain-pass-datex").PassData> } | undefined;

/** DATEX 3.6 pass data (TTL_MS) and locations (PASS_LOCATIONS_TTL_MS). */
async function datexPassFeed(signal?: AbortSignal) {
  const { MOUNTAIN_PASS_DATA_URL, MOUNTAIN_PASS_LOCATIONS_URL, parsePassData, parsePassLocations } = await import("./mountain-pass-datex");
  const p = await getParser();
  if (!passLocations || Date.now() - passLocations.at >= PASS_LOCATIONS_TTL_MS) {
    passLocations = { at: Date.now(), byId: parsePassLocations(p.parse(await datexGet(MOUNTAIN_PASS_LOCATIONS_URL, signal))) };
  }
  if (!passData || Date.now() - passData.at >= TTL_MS) {
    passData = { at: Date.now(), byId: parsePassData(p.parse(await datexGet(MOUNTAIN_PASS_DATA_URL, signal))) };
  }
  return { locations: passLocations.byId, data: passData.byId, at: passData.at };
}

/**
 * Passes from the DATEX 3.6 feed, traffic messages from DATEX 3.1, and from the pilot
 * the tunnels and any pass the feed doesn't list. Falls back to the pilot's passes when
 * the feed fails, and answers without tunnels when the pilot has no fresh data.
 */
async function loadDatexPasses(signal?: AbortSignal): Promise<Snapshot> {
  const [pilot, messages] = await Promise.all([
    loadPilot().catch((e: unknown) => {
      console.error(`Pilot snapshot unavailable: ${failureReason(e)}`);
      return undefined;
    }),
    datexMessages(signal).catch((e: unknown) => datexFallback(failureReason(e))),
  ]);
  const datex = "datex" in messages ? messages.datex : { fetchedAt: messages.at };
  // DATEX's own messages, fresh or the last good copy; the pilot's pass list only when we have neither.
  const datexMsgs: RoadMessage[] | undefined = messages.messages;
  const msgs = datexMsgs ?? pilot?.messages ?? [];
  try {
    const { toDatexPassRows } = await import("./mountain-pass-datex");
    const { toWebPasses } = await import("./web-source");
    const feed = await datexPassFeed(signal);
    // The 3.1 messages give each closed pass its Norwegian explanation and tell winter closures apart.
    const rows = toDatexPassRows(feed.data, feed.locations, datexMsgs ?? []);
    const fromFeed = new Set(rows.map((r) => r.id));
    const pilotOnly = (pilot?.web?.passes ?? []).filter((p) => !fromFeed.has(p.id));
    const passes = [...toWebPasses(rows).map(withForecastEffect), ...pilotOnly];
    return {
      fetchedAt: feed.at,
      messages: msgs,
      demo: false,
      web: { passes, ...(pilot?.web?.tunnels ? { tunnels: pilot.web.tunnels, tunnelsFetchedAt: pilot.web.tunnelsFetchedAt } : {}) },
      datex,
      passFeed: { fetchedAt: feed.at, datexPasses: rows.length, pilotPasses: pilotOnly.length },
    };
  } catch (e) {
    const reason = failureReason(e);
    console.error(`DATEX mountain pass read failed: ${reason}`);
    if (!pilot) throw e;
    return { ...pilot, messages: msgs, datex, passFeed: { error: reason } };
  }
}

/** An open pass with an operator's warning or a real chance of closing soon counts as "caution". */
function withForecastEffect(p: WebPass): WebPass {
  const f = p.forecast;
  if (p.effect !== null || !f) return p;
  const risky = !!f.possibly || (f.closureRiskPercent ?? 0) >= 50 || (f.convoyRiskPercent ?? 0) >= 50;
  return risky ? { ...p, effect: "other" } : p;
}

/** How long an answer may come from the last read while a new one runs. */
const STALE_MAX_MS = 15 * 60_000;
/** A read that no request is waiting on gives up after this long. */
const BACKGROUND_READ_MS = 20_000;

/**
 * The last read for a minute, then a new one. Once there is a read under STALE_MAX_MS old,
 * requests get it at once while the new read runs, so only a fresh instance waits for
 * Vegvesen (3 to 10 seconds for the DATEX pass feed). The new read isn't tied to any one
 * request, so a client that hangs up doesn't cancel it for the others.
 */
function reloaded(load: (signal?: AbortSignal) => Promise<Snapshot>): Promise<Snapshot> {
  const age = Date.now() - pilotLoadedAt;
  if (cache && age < PILOT_RELOAD_MS) return Promise.resolve(cache);
  inflight ??= load(AbortSignal.timeout(BACKGROUND_READ_MS))
    .then((snap) => {
      cache = snap;
      pilotLoadedAt = Date.now();
      return snap;
    })
    .finally(() => (inflight = undefined));
  if (cache && age < STALE_MAX_MS) {
    inflight.catch((e: unknown) => console.error(`Background read failed: ${failureReason(e)}`));
    return Promise.resolve(cache);
  }
  return inflight;
}

export async function getMessages(signal?: AbortSignal): Promise<Snapshot> {
  if (process.env.VEGMCP_DEMO === "1") return (cache ??= await loadDemo());
  if (useDatexPasses()) return reloaded(loadDatexPasses);
  if (useHybrid()) return reloaded(loadHybrid);
  if (usePilot()) return reloaded(() => loadPilot());
  if (cache && Date.now() - cache.fetchedAt < (useWeb() ? WEB_TTL_MS : TTL_MS)) return cache;
  inflight ??= (useWeb() ? loadWeb() : loadLive(signal)).finally(() => (inflight = undefined));
  cache = await inflight;
  return cache;
}

/** For tests. */
export function resetCache() {
  cache = undefined;
  datexCache = undefined;
  datexReadAt = 0;
  passLocations = undefined;
  passData = undefined;
  pilotLoadedAt = 0;
}

/** For tests: use a prepared snapshot. */
export function setCacheForTests(snap: Snapshot) {
  cache = snap;
}

/** For tests: make the last read look this much older. */
export function ageCacheForTests(ms: number) {
  pilotLoadedAt -= ms;
  if (datexCache) datexCache.at -= ms;
  datexReadAt -= ms;
  if (passData) passData.at -= ms;
}
