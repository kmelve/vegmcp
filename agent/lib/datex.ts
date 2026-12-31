import { waitUntil } from "@vercel/functions";
import { closingMessage, nextChange, tunnelClosingMessage } from "./pass-messages";
import { parseSituationPublication, type RoadMessage } from "./situations";
import { resaveDue, resetSavedSnapshot, saveSnapshot, savedSnapshot, type SnapshotMode } from "./saved-snapshot";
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
  web?: {
    passes: WebPass[];
    tunnels?: WebTunnel[];
    tunnelsFetchedAt?: number;
    /**
     * Set when vegvesen.no's tunnel list is older than PILOT_MAX_AGE_MS (the pilot missed its
     * reads) but under TUNNEL_FALLBACK_MAX_MS: the last list, with any DATEX closure message in
     * force now applied on top (closed wins). closedByMessage counts the tunnels it closed.
     * statusUnknown: the list is older than TUNNEL_FALLBACK_MAX_MS, so it gives the tunnels' names
     * and places only. A tunnel is closed where a DATEX closure in force names it, and unknown
     * otherwise: never open on an old list or on DATEX alone (tunnelAnswerViews in queries.ts).
     */
    tunnelsFallback?: { closedByMessage: number; statusUnknown?: boolean };
    /**
     * Passes only vegvesen.no's pass list gives (not DATEX's pass feed) that this answer has no
     * status for: the pilot's list is older than PILOT_MAX_AGE_MS ("stale", with its names and
     * when it was read) or couldn't be read at all ("unread", names unknown). An answer names
     * them as unknown, never as passes that don't exist, and a trip check says it couldn't check them.
     */
    pilotPassesMissing?: { reason: "stale" | "unread"; fetchedAt?: number; passes: { id: string; name: string; road: string }[] };
  };
  /** Set when messages come from DATEX while passes and tunnels still come from the pilot. */
  datex?: { fetchedAt: number } | { error: string; lastGoodAt?: number };
  /**
   * Set when pass status comes from the DATEX 3.6 mountain pass feed: when it was read,
   * how many passes it gave and how many still came from the pilot. An error means the
   * feed failed and every pass came from the pilot.
   */
  passFeed?:
    | {
        fetchedAt: number;
        datexPasses: number;
        pilotPasses: number;
        /** When the pilot read vegvesen.no's pass list, when some passes came from it. */
        pilotAt?: number;
      }
    | {
        error: string;
        /** When the feed was last read without error, if this instance still has that read (at most LAST_FEED_MAX_MS old). */
        lastGoodAt?: number;
        /** When the pilot read vegvesen.no's pass list, when its passes were used. */
        pilotAt?: number;
      };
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

// How long each DATEX read may take. Each read has its own limit, counted from when it starts.
const SITUATION_READ_MS = 15_000;
const PASS_DATA_READ_MS = 10_000;
const PASS_LOCATIONS_READ_MS = 15_000;

/** One authenticated GET against a DATEX snapshot endpoint, given up after timeoutMs. */
async function datexGet(url: string, signal: AbortSignal | undefined, timeoutMs: number): Promise<string> {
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
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 401 || res.status === 403) throw new Error(`DATEX refused the credentials (HTTP ${res.status}).`);
  if (!res.ok) throw new Error(`DATEX request failed: HTTP ${res.status} (${res.headers.get("content-type") ?? "no content type"})`);
  return res.text();
}

async function loadLive(signal?: AbortSignal): Promise<Snapshot> {
  const xml = await datexGet(SITUATION_URL, signal, SITUATION_READ_MS);
  return { fetchedAt: Date.now(), messages: await parseSituationXml(xml), demo: false };
}

async function loadWeb(): Promise<Snapshot> {
  const { loadWebPassRows, toWebPasses, webPassesToMessages } = await import("./web-source");
  const passes = toWebPasses(await loadWebPassRows());
  return { fetchedAt: Date.now(), messages: webPassesToMessages(passes), demo: false, web: { passes } };
}

export class PilotUnavailableError extends Error {}

/** The pilot snapshot as stored in Blob, or null when nothing has been read yet. */
async function readPilotSnapshot(): Promise<import("./web-source").PilotSnapshot | null> {
  const { get } = await import("@vercel/blob");
  const { PILOT_SNAPSHOT_PATH } = await import("./web-source");
  const res = await get(PILOT_SNAPSHOT_PATH, { access: "private", useCache: false });
  if (!res) return null;
  return JSON.parse(await new Response(res.stream).text()) as import("./web-source").PilotSnapshot;
}

const NO_PILOT_DATA = "The pilot has no data yet: nothing has been read from vegvesen.no. Check https://www.vegvesen.no/trafikk/ directly.";
const staleText = (at: number) =>
  `Pilot data is out of date: last read from vegvesen.no at ${new Date(at).toISOString()}. Check https://www.vegvesen.no/trafikk/ directly.`;

async function loadPilot(): Promise<Snapshot> {
  const { PILOT_MAX_AGE_MS, toWebPasses, toWebTunnels, webPassesToMessages } = await import("./web-source");
  const snap = await readPilotSnapshot();
  if (!snap) throw new PilotUnavailableError(NO_PILOT_DATA);
  if (Date.now() - snap.fetchedAt > PILOT_MAX_AGE_MS) throw new PilotUnavailableError(staleText(snap.fetchedAt));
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

/** How old vegvesen.no's tunnel list may be for us to still answer from it, with DATEX closures on top, when the pilot misses its reads. */
export const TUNNEL_FALLBACK_MAX_MS = 6 * 60 * 60_000;

/**
 * The tunnel list with DATEX closures on top: a DATEX closure message in force now that names
 * the tunnel on its road closes it (closed wins). Used on every answer, since vegvesen.no's
 * tunnel list can show a tunnel open during a closure DATEX publishes as its own record, such as
 * Lærdalstunnelen's night closure; and when the list is too old to use as it is. A tunnel the
 * list shows closed stays closed: we never call a tunnel open on DATEX alone.
 */
export function tunnelsWithMessages(tunnels: WebTunnel[], messages: RoadMessage[], at: Date): { tunnels: WebTunnel[]; closedByMessage: number } {
  let closedByMessage = 0;
  const out = tunnels.map((t) => {
    if (t.effect === "closed" || t.effect === "winter_closed") return t;
    const m = tunnelClosingMessage(t, messages, at);
    if (!m) return t;
    closedByMessage++;
    const reopens = nextChange(m, at) ?? (m.end ? new Date(m.end) : undefined);
    return {
      ...t,
      status: "Stengt",
      notes: [m.text, ...t.notes.filter((n) => n !== m.text)].slice(0, 3),
      effect: m.effect,
      datexClosure: { text: m.text, ...(reopens ? { reopens: reopens.toISOString() } : {}) },
    };
  });
  return { tunnels: out, closedByMessage };
}

/** Pilot snapshots already logged as out of date, by read time, so each is logged once per instance, not on every request. */
const loggedStale = new Set<string>();
function logPilotStale(what: string, at: number | undefined) {
  const key = `${what}:${at ?? "none"}`;
  if (loggedStale.has(key)) return;
  loggedStale.add(key);
  const when = at ? `last read ${new Date(at).toISOString()}` : "never read";
  console.warn(`Pilot ${what} out of date (${when}); answering without them from DATEX.`);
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

/**
 * Keeps the function running until a read no request waits on has finished. Without it Vercel
 * pauses the instance once the answer is sent; the read then hangs, and its time limit runs out
 * the moment the next request wakes the instance, so every read after a quiet spell "timed out".
 */
function keepAlive(p: Promise<unknown>) {
  waitUntil(p.catch(() => undefined));
}

/** One read shared by every caller while it runs. */
interface Shared<T> {
  p?: Promise<T>;
  at: number;
}
/**
 * The read already running, or a new one. A read older than maxMs is left behind: it can only be
 * one the instance was paused in the middle of, and it would fail as soon as it wakes.
 */
function shared<T>(s: Shared<T>, maxMs: number, start: () => Promise<T>): Promise<T> {
  if (s.p && Date.now() - s.at <= maxMs) return s.p;
  const p = start();
  s.p = p;
  s.at = Date.now();
  const clear = () => {
    if (s.p === p) s.p = undefined;
  };
  p.then(clear, clear);
  keepAlive(p);
  return p;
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
/** This instance's own copy is used without looking in Blob while it is this young. */
const OWN_COPY_FRESH_MS = 5 * 60_000;

interface LastGood {
  fetchedAt: number;
  messages: RoadMessage[];
}

/**
 * The newest DATEX messages we read without error and under LAST_GOOD_MAX_MS old: this
 * instance's own copy while it is under OWN_COPY_FRESH_MS old, else the newer of that copy and
 * the one the 15-minute schedule keeps in Blob. Null when neither is fresh enough.
 */
export async function lastGoodMessages(now = Date.now()): Promise<LastGood | null> {
  const own = datexCache && now - datexReadAt < LAST_GOOD_MAX_MS ? { fetchedAt: datexReadAt, messages: datexCache.messages } : null;
  if (own && now - own.fetchedAt < OWN_COPY_FRESH_MS) return own;
  const blob = await blobCopy(now);
  if (own && blob) return own.fetchedAt >= blob.fetchedAt ? own : blob;
  return own ?? blob;
}

async function blobCopy(now: number): Promise<LastGood | null> {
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
let messagesRead: Shared<RoadMessage[]> = { at: 0 };

/** DATEX 3.1 traffic messages, cached for TTL_MS. */
async function datexMessages(signal?: AbortSignal): Promise<{ at: number; messages: RoadMessage[] }> {
  if (!datexCache || Date.now() - datexCache.at >= TTL_MS) {
    const messages = await shared(messagesRead, SITUATION_READ_MS + 5_000, () => loadLive(signal).then((s) => s.messages));
    datexCache = { messages, at: Date.now() };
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

type PassLocations = Map<string, import("./mountain-pass-datex").PassLocation>;
type PassDataById = Map<string, import("./mountain-pass-datex").PassData>;
let passLocations: { at: number; byId: PassLocations } | undefined;
let passData: { at: number; byId: PassDataById } | undefined;
let locationsRead: Shared<PassLocations> = { at: 0 };
let passDataRead: Shared<PassDataById> = { at: 0 };

/**
 * DATEX 3.6 pass data (TTL_MS) and locations (PASS_LOCATIONS_TTL_MS), read side by side. When
 * the locations can't be read again, the ones we have stay in use: they change once a day.
 */
async function datexPassFeed(signal?: AbortSignal) {
  const { MOUNTAIN_PASS_DATA_URL, MOUNTAIN_PASS_LOCATIONS_URL, parsePassData, parsePassLocations } = await import("./mountain-pass-datex");
  const p = await getParser();
  const needLocations = !passLocations || Date.now() - passLocations.at >= PASS_LOCATIONS_TTL_MS;
  const needData = !passData || Date.now() - passData.at >= TTL_MS;
  const [loc, data] = await Promise.allSettled([
    needLocations
      ? shared(locationsRead, PASS_LOCATIONS_READ_MS + 5_000, async () =>
          parsePassLocations(p.parse(await datexGet(MOUNTAIN_PASS_LOCATIONS_URL, signal, PASS_LOCATIONS_READ_MS))),
        )
      : undefined,
    needData
      ? shared(passDataRead, PASS_DATA_READ_MS + 5_000, async () => parsePassData(p.parse(await datexGet(MOUNTAIN_PASS_DATA_URL, signal, PASS_DATA_READ_MS))))
      : undefined,
  ]);
  if (loc.status === "fulfilled" && loc.value) passLocations = { at: Date.now(), byId: loc.value };
  else if (loc.status === "rejected") {
    if (!passLocations) throw loc.reason;
    console.error(`DATEX pass locations read failed, keeping the ones read at ${new Date(passLocations.at).toISOString()}: ${failureReason(loc.reason)}`);
  }
  if (data.status === "fulfilled" && data.value) passData = { at: Date.now(), byId: data.value };
  else if (data.status === "rejected") throw data.reason;
  return { locations: passLocations!.byId, data: passData!.byId, at: passData!.at };
}

/** How old the last good pass feed read may be for us to answer from it when the feed fails. */
export const LAST_FEED_MAX_MS = 30 * 60_000;

const rank = (p: WebPass) =>
  p.effect === "closed" || p.effect === "winter_closed" ? 3 : p.effect === "convoy" || p.effect === "intermittent_closures" ? 2 : 0;

/**
 * Pass status when the feed didn't answer: the last good feed read and the pilot's read of
 * vegvesen.no, both older than a fresh read. Where they disagree, the more closed of the two
 * wins, and a DATEX closure message in force now closes a pass either shows open: a user is
 * never told a pass is open while one of Vegvesen's own sources says it is closed.
 */
export function mergeFallbackPasses(copy: WebPass[], pilot: WebPass[], messages: RoadMessage[], at: Date): WebPass[] {
  const pilotById = new Map(pilot.map((p) => [p.id, p]));
  const inCopy = new Set(copy.map((p) => p.id));
  const merged = [
    ...copy.map((c) => {
      const s = pilotById.get(c.id);
      return s && rank(s) > rank(c) ? { ...c, status: s.status, notes: s.notes, effect: s.effect, closedBy: "other_read" as const } : c;
    }),
    ...pilot.filter((p) => !inCopy.has(p.id)),
  ];
  return merged.map((p) => {
    if (rank(p) === 3) return p;
    const m = closingMessage(p, messages, at);
    if (!m) return p;
    return {
      ...p,
      status: m.effect === "winter_closed" ? "Vinterstengt" : "Stengt",
      notes: [m.text, ...p.notes.filter((n) => n !== m.text)].slice(0, 3),
      effect: m.effect,
      closedBy: "message" as const,
    };
  });
}

/**
 * Passes from the DATEX 3.6 feed, traffic messages from DATEX 3.1, and from the pilot
 * the tunnels and any pass the feed doesn't list, all read side by side. When the feed fails,
 * pass status comes from its last good read and the pilot's, merged so closed wins
 * (mergeFallbackPasses); without either, the read fails.
 */
async function loadDatexPasses(signal?: AbortSignal): Promise<Snapshot> {
  const [pilotRead, messagesRead, feedRead] = await Promise.allSettled([readPilotSnapshot(), datexMessages(signal), datexPassFeed(signal)]);
  const { PILOT_MAX_AGE_MS, toWebPasses, toWebTunnels } = await import("./web-source");
  const raw = pilotRead.status === "fulfilled" ? pilotRead.value : null;
  if (pilotRead.status === "rejected") console.error(`Pilot snapshot unavailable: ${failureReason(pilotRead.reason)}`);
  const now = Date.now();
  // Passes and tunnels each have their own read time: one can be fresh while the other is old.
  const pilotPassesFresh = !!raw && now - raw.fetchedAt <= PILOT_MAX_AGE_MS;
  if (pilotRead.status === "fulfilled" && !pilotPassesFresh) logPilotStale("passes", raw?.fetchedAt);
  const pilot: Snapshot | undefined = pilotPassesFresh
    ? { fetchedAt: raw!.fetchedAt, messages: [], demo: false, web: { passes: toWebPasses(raw!.rows) } }
    : undefined;
  const messages = messagesRead.status === "fulfilled" ? messagesRead.value : await datexFallback(failureReason(messagesRead.reason));
  const datex = "datex" in messages ? messages.datex : { fetchedAt: messages.at };
  // DATEX's own messages, fresh or the last good copy; the pilot's pass list only when we have neither.
  const datexMsgs: RoadMessage[] | undefined = messages.messages;
  const { webPassesToMessages } = await import("./web-source");
  const msgs = datexMsgs ?? (pilot ? webPassesToMessages(pilot.web!.passes) : []);
  const { toDatexPassRows } = await import("./mountain-pass-datex");
  const tunnels = pilotTunnels(raw, pilotRead.status === "fulfilled", datexMsgs, now, toWebTunnels, PILOT_MAX_AGE_MS);
  /** The pilot's passes that the answer has no status for, by the passes it does have (see Snapshot.web.pilotPassesMissing). */
  const missingPilot = (have: WebPass[]): NonNullable<Snapshot["web"]>["pilotPassesMissing"] => {
    if (pilotPassesFresh) return undefined;
    if (!raw) return { reason: "unread", passes: [] };
    const ids = new Set(have.map((p) => p.id));
    const passes = toWebPasses(raw.rows).filter((p) => !ids.has(p.id)).map((p) => ({ id: p.id, name: p.name, road: p.roadId ?? p.road }));
    return { reason: "stale", fetchedAt: raw.fetchedAt, passes };
  };
  if (feedRead.status === "fulfilled") {
    const feed = feedRead.value;
    // The 3.1 messages give each closed pass its Norwegian explanation and tell winter closures apart.
    const rows = toDatexPassRows(feed.data, feed.locations, datexMsgs ?? []);
    const fromFeed = new Set(rows.map((r) => r.id));
    const pilotOnly = (pilot?.web?.passes ?? []).filter((p) => !fromFeed.has(p.id));
    const passes = [...toWebPasses(rows).map(withForecastEffect), ...pilotOnly];
    return {
      fetchedAt: feed.at,
      messages: msgs,
      demo: false,
      web: { passes, ...tunnels, ...withMissing(missingPilot(passes)) },
      datex,
      passFeed: { fetchedAt: feed.at, datexPasses: rows.length, pilotPasses: pilotOnly.length, ...(pilotOnly.length ? { pilotAt: pilot!.fetchedAt } : {}) },
    };
  }
  const reason = failureReason(feedRead.reason);
  console.error(`DATEX mountain pass read failed: ${reason}`);
  const copy = passData && passLocations && now - passData.at < LAST_FEED_MAX_MS ? passData : undefined;
  if (!copy && !pilot) throw feedRead.reason;
  const copyPasses = copy ? toWebPasses(toDatexPassRows(copy.byId, passLocations!.byId, datexMsgs ?? [])).map(withForecastEffect) : [];
  const passes = mergeFallbackPasses(copyPasses, pilot?.web?.passes ?? [], datexMsgs ?? [], new Date(now));
  return {
    fetchedAt: copy?.at ?? pilot!.fetchedAt,
    messages: msgs,
    demo: false,
    web: { passes, ...tunnels, ...withMissing(missingPilot(passes)) },
    datex,
    passFeed: { error: reason, ...(copy ? { lastGoodAt: copy.at } : {}), ...(pilot ? { pilotAt: pilot.fetchedAt } : {}) },
  };
}

const withMissing = (m: NonNullable<Snapshot["web"]>["pilotPassesMissing"]) => (m ? { pilotPassesMissing: m } : {});

type PilotTunnels = Pick<NonNullable<Snapshot["web"]>, "tunnels" | "tunnelsFetchedAt" | "tunnelsFallback">;

/**
 * The pilot's tunnel list for an answer, by its age. Under PILOT_MAX_AGE_MS, as read. Under
 * TUNNEL_FALLBACK_MAX_MS, the last list with DATEX closures in force on top (tunnelsFallback).
 * Older, its names only (tunnelsFallback.statusUnknown), so DATEX closures can still be matched
 * to tunnels and the rest read as unknown. With no list or no DATEX messages, none.
 */
export function pilotTunnels(
  raw: { tunnels?: import("./web-source").WebTunnelRow[]; tunnelsFetchedAt?: number } | null,
  pilotRead: boolean,
  datexMsgs: RoadMessage[] | undefined,
  now: number,
  toWebTunnels: (rows: import("./web-source").WebTunnelRow[]) => WebTunnel[],
  maxAgeMs: number,
): PilotTunnels {
  const tunnelAge = raw?.tunnels && raw.tunnelsFetchedAt ? now - raw.tunnelsFetchedAt : Infinity;
  if (tunnelAge <= maxAgeMs) return { tunnels: toWebTunnels(raw!.tunnels!), tunnelsFetchedAt: raw!.tunnelsFetchedAt };
  if (!pilotRead) return {};
  logPilotStale("tunnels", raw?.tunnelsFetchedAt);
  if (!raw?.tunnels?.length || !datexMsgs) return {};
  if (tunnelAge <= TUNNEL_FALLBACK_MAX_MS) {
    const t = tunnelsWithMessages(toWebTunnels(raw.tunnels), datexMsgs, new Date(now));
    return { tunnels: t.tunnels, tunnelsFetchedAt: raw.tunnelsFetchedAt, tunnelsFallback: { closedByMessage: t.closedByMessage } };
  }
  // Too old to show its statuses, but its names still let DATEX closures be matched to tunnels.
  return { tunnels: toWebTunnels(raw.tunnels), tunnelsFetchedAt: raw.tunnelsFetchedAt, tunnelsFallback: { closedByMessage: 0, statusUnknown: true } };
}

/** An open pass with an operator's warning or a real chance of closing soon counts as "caution". */
function withForecastEffect(p: WebPass): WebPass {
  const f = p.forecast;
  if (p.effect !== null || !f) return p;
  const risky = !!f.possibly || (f.closureRiskPercent ?? 0) >= 50 || (f.convoyRiskPercent ?? 0) >= 50;
  return risky ? { ...p, effect: "other" } : p;
}

/** How long an answer may come from the last read while a new one runs. Older than this, the request waits for the new read. */
const STALE_MAX_MS = 5 * 60_000;
/** A whole read (pilot, messages and pass feed side by side) left behind after this long; see shared. */
const WHOLE_READ_MAX_MS = 30_000;
let snapshotRead: Shared<Snapshot> = { at: 0 };

/** How a caller wants its snapshot. saved: false never answers from the copy saved in Blob, only from this instance's own live reads. */
export interface ReadOptions {
  saved?: boolean;
}

/**
 * The last read for a minute, then a new one. Once there is a read under STALE_MAX_MS old,
 * requests get it at once while the new read runs. A fresh instance, or one that slept, has none:
 * it answers from the snapshot saved in Blob (agent/lib/saved-snapshot.ts) when that is recent
 * enough, and only waits for Vegvesen (3 to 10 seconds for the DATEX pass feed) when it isn't.
 * The live read starts at the same time either way, so a missing copy costs no extra wait. The
 * saved copy never becomes `cache`: that holds live reads only, so its age means what it says.
 * The new read isn't tied to any one request, so a client that hangs up doesn't cancel it for the others.
 */
async function reloaded(load: (signal?: AbortSignal) => Promise<Snapshot>, mode?: SnapshotMode, opts: ReadOptions = {}): Promise<Snapshot> {
  const age = Date.now() - pilotLoadedAt;
  if (cache && age < PILOT_RELOAD_MS) return cache;
  const read = shared(snapshotRead, WHOLE_READ_MAX_MS, () =>
    load().then((snap) => {
      cache = snap;
      pilotLoadedAt = Date.now();
      if (mode && resaveDue()) keepAlive(saveSnapshot(snap, mode).catch((e: unknown) => console.error(`Saved snapshot not written: ${failureReason(e)}`)));
      return snap;
    }),
  );
  const inBackground = () => read.catch((e: unknown) => console.error(`Background read failed: ${failureReason(e)}`));
  if (cache && age < STALE_MAX_MS) {
    inBackground();
    return cache;
  }
  if (!mode || opts.saved === false) return read;
  inBackground(); // a read that fails while we look for the copy is thrown below, by `return read`
  const { PILOT_MAX_AGE_MS } = await import("./web-source");
  const copy = await savedSnapshot(mode, { passesMs: PILOT_MAX_AGE_MS, tunnelsMs: TUNNEL_FALLBACK_MAX_MS });
  // The live read may have finished first.
  if (cache && Date.now() - pilotLoadedAt < PILOT_RELOAD_MS) return cache;
  // An instance that sat idle can hold a newer read than the copy: never answer with the older one.
  if (cache && copy && cache.fetchedAt >= copy.fetchedAt) return cache;
  return copy ?? read;
}

/** Which snapshot the settings give, when it is one we save: see SnapshotMode. */
const savedMode = (): SnapshotMode | undefined =>
  process.env.VEGMCP_DEMO === "1" ? undefined : useDatexPasses() ? "datex-passes" : useHybrid() ? "hybrid" : undefined;

/**
 * Saves the newest live read for fresh instances to answer from. Run by the 15-minute schedule
 * (agent/schedules/road-history.ts). False when a source failed, so a gap is never saved.
 */
export async function saveLiveSnapshot(): Promise<boolean> {
  const mode = savedMode();
  return mode ? saveSnapshot(await getMessages(undefined, { saved: false }), mode) : false;
}

export async function getMessages(signal?: AbortSignal, opts: ReadOptions = {}): Promise<Snapshot> {
  if (process.env.VEGMCP_DEMO === "1") return (cache ??= await loadDemo());
  if (useDatexPasses()) return reloaded(loadDatexPasses, "datex-passes", opts);
  if (useHybrid()) return reloaded(loadHybrid, "hybrid", opts);
  if (usePilot()) return reloaded(() => loadPilot(), undefined, opts);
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
  messagesRead = { at: 0 };
  locationsRead = { at: 0 };
  passDataRead = { at: 0 };
  snapshotRead = { at: 0 };
  resetSavedSnapshot();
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
