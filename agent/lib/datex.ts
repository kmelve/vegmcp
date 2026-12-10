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
  datex?: { fetchedAt: number } | { error: string };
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

async function loadLive(signal?: AbortSignal): Promise<Snapshot> {
  const user = process.env.DATEX_USERNAME;
  const pass = process.env.DATEX_PASSWORD;
  if (!user || !pass) throw new MissingCredentialsError();
  const res = await fetch(SITUATION_URL, {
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
  const xml = await res.text();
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
  if (!res) throw new PilotUnavailableError("The pilot has no data yet: nothing has been read from vegvesen.no. Check vegvesen.no/trafikk directly.");
  const snap = JSON.parse(await new Response(res.stream).text()) as import("./web-source").PilotSnapshot;
  if (Date.now() - snap.fetchedAt > PILOT_MAX_AGE_MS) {
    throw new PilotUnavailableError(
      `Pilot data is out of date: last read from vegvesen.no at ${new Date(snap.fetchedAt).toISOString()}. Check vegvesen.no/trafikk directly.`,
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

let datexCache: { at: number; messages: RoadMessage[] } | undefined;
let datexInflight: Promise<RoadMessage[]> | undefined;

async function loadHybrid(signal?: AbortSignal): Promise<Snapshot> {
  const pilot = await loadPilot();
  try {
    if (!datexCache || Date.now() - datexCache.at >= TTL_MS) {
      datexInflight ??= loadLive(signal)
        .then((s) => s.messages)
        .finally(() => (datexInflight = undefined));
      datexCache = { messages: await datexInflight, at: Date.now() };
    }
    return { ...pilot, messages: datexCache.messages, datex: { fetchedAt: datexCache.at } };
  } catch (e) {
    // Keep answering from the pilot when DATEX is down or refuses the credentials.
    // The reason is our own error text (HTTP status, timeout or parse error), never the credentials.
    const cause = e instanceof Error && e.cause ? ` (${(e.cause as { code?: string; message?: string }).code ?? (e.cause as Error).message})` : "";
    const reason = (e instanceof Error ? `${e.name}: ${e.message}${cause}` : String(e)).slice(0, 300);
    console.error(`DATEX read failed: ${reason}`);
    return { ...pilot, datex: { error: reason } };
  }
}

export async function getMessages(signal?: AbortSignal): Promise<Snapshot> {
  if (process.env.VEGMCP_DEMO === "1") return (cache ??= await loadDemo());
  if (useHybrid()) {
    if (cache && Date.now() - pilotLoadedAt < PILOT_RELOAD_MS) return cache;
    inflight ??= loadHybrid(signal).finally(() => (inflight = undefined));
    cache = await inflight;
    pilotLoadedAt = Date.now();
    return cache;
  }
  if (usePilot()) {
    if (cache && Date.now() - pilotLoadedAt < PILOT_RELOAD_MS) return cache;
    inflight ??= loadPilot().finally(() => (inflight = undefined));
    cache = await inflight;
    pilotLoadedAt = Date.now();
    return cache;
  }
  if (cache && Date.now() - cache.fetchedAt < (useWeb() ? WEB_TTL_MS : TTL_MS)) return cache;
  inflight ??= (useWeb() ? loadWeb() : loadLive(signal)).finally(() => (inflight = undefined));
  cache = await inflight;
  return cache;
}

/** For tests. */
export function resetCache() {
  cache = undefined;
  datexCache = undefined;
  pilotLoadedAt = 0;
}

/** For tests: use a prepared snapshot. */
export function setCacheForTests(snap: Snapshot) {
  cache = snap;
}
