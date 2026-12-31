// The whole live snapshot, kept in Blob so a fresh function instance can answer at once instead
// of waiting 3 to 10 seconds for Statens vegvesen (see `reloaded` in datex.ts). The 15-minute
// schedule saves it, and so does an instance that has read new data when the copy is old.
//
// The copy keeps every time of its own: when each source was read, never when it was saved or
// answered from. It is refused once any part of it is older than a live answer could be.
import type { Snapshot } from "./datex";
import { blobJson, envFolder, readBlobJson } from "./blob-json";

/** Raise this when Snapshot changes shape, so an old copy is never read as a new one. */
export const SNAPSHOT_VERSION = 1;
/** The oldest copy we answer from, counted from when its DATEX data was read. */
export const SAVED_MAX_MS = 20 * 60_000;
/** An instance saves its own new read when the copy it knows of is older than this. */
export const RESAVE_MS = 5 * 60_000;
const READ_MS = 1_500;
/** An instance looks for a new copy at most this often. */
const LOOK_MS = 60_000;
/** Clocks may differ a little between instances; a time further ahead than this is wrong. */
const AHEAD_MS = 60_000;

/** Which sources the snapshot is built from: the DATEX pass feed, or the pilot's passes with DATEX messages. */
export type SnapshotMode = "datex-passes" | "hybrid";
export interface SavedSnapshot {
  version: number;
  mode: SnapshotMode;
  savedAt: number;
  snapshot: Snapshot;
}
/** How old the pilot's lists may be (PILOT_MAX_AGE_MS, and TUNNEL_FALLBACK_MAX_MS with closures on top). */
export interface PilotLimits {
  passesMs: number;
  tunnelsMs: number;
}

export const savedPath = (mode: SnapshotMode) => `datex/snapshot-${envFolder()}-${mode}.json`;

const time = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/** When the snapshot's live sources were read, or null when one of them failed: such a snapshot is never saved. */
export function liveReadAt(s: Snapshot, mode: SnapshotMode): number | null {
  if (s.demo || !s.web?.passes?.length || !s.datex || !("fetchedAt" in s.datex) || !time(s.datex.fetchedAt)) return null;
  if (mode === "hybrid") return s.datex.fetchedAt;
  // The pilot's file couldn't be read: tunnels and some passes are missing, so it isn't the whole answer.
  if (s.web.pilotPassesMissing?.reason === "unread") return null;
  if (!s.passFeed || !("fetchedAt" in s.passFeed) || !time(s.passFeed.fetchedAt)) return null;
  return Math.min(s.datex.fetchedAt, s.passFeed.fetchedAt);
}

/**
 * The snapshot in a saved copy, or null when it can't stand in for a live answer now: wrong
 * version or shape, sample data, a failed source, DATEX data over SAVED_MAX_MS old, or a list from
 * the pilot that has passed its own age limit since. A live read would have marked that list as
 * old or left it out, so we wait for the live read rather than answer as if it were new.
 */
export function usableSnapshot(raw: unknown, mode: SnapshotMode, limits: PilotLimits, now = Date.now()): Snapshot | null {
  const c = raw as Partial<SavedSnapshot> | null;
  const s = c?.snapshot;
  if (!c || c.version !== SNAPSHOT_VERSION || c.mode !== mode || !s || typeof s !== "object") return null;
  if (!time(s.fetchedAt) || !Array.isArray(s.messages) || !Array.isArray(s.web?.passes)) return null;
  const at = liveReadAt(s, mode);
  if (at === null || now - at > SAVED_MAX_MS || at - now > AHEAD_MS) return null;
  const pilotAt = mode === "hybrid" ? s.fetchedAt : s.passFeed && "pilotPasses" in s.passFeed && s.passFeed.pilotPasses ? (s.passFeed.pilotAt ?? 0) : now;
  if (now - pilotAt > limits.passesMs) return null;
  if (s.web.tunnels && !s.web.tunnelsFallback?.statusUnknown) {
    const age = now - (s.web.tunnelsFetchedAt ?? 0);
    if (age > (s.web.tunnelsFallback ? limits.tunnelsMs : limits.passesMs)) return null;
  }
  return s;
}

let held: { at: number; raw: unknown } | undefined;
let looking: Promise<unknown> | undefined;
/** When the newest copy this instance knows of was saved. */
let knownSavedAt = 0;

/** The saved snapshot if it can answer now. One read at a time per instance, shared by everyone waiting. */
export async function savedSnapshot(mode: SnapshotMode, limits: PilotLimits): Promise<Snapshot | null> {
  if (!held || Date.now() - held.at > LOOK_MS) {
    looking ??= readBlobJson(savedPath(mode), READ_MS).finally(() => (looking = undefined));
    held = { at: Date.now(), raw: await looking };
    const savedAt = (held.raw as Partial<SavedSnapshot> | null)?.savedAt;
    if (time(savedAt) && savedAt <= Date.now() + AHEAD_MS) knownSavedAt = Math.max(knownSavedAt, savedAt);
  }
  return usableSnapshot(held.raw, mode, limits);
}

/** Saves a snapshot whose sources all answered. False when it isn't one, or there is nowhere to save it. */
export async function saveSnapshot(s: Snapshot, mode: SnapshotMode): Promise<boolean> {
  const store = blobJson();
  if (!store || liveReadAt(s, mode) === null) return false;
  const before = knownSavedAt;
  const copy: SavedSnapshot = { version: SNAPSHOT_VERSION, mode, savedAt: Date.now(), snapshot: s };
  // Counted as saved from the start, so two reads that end together don't both save.
  knownSavedAt = copy.savedAt;
  try {
    await store.write(savedPath(mode), copy);
    return true;
  } catch (e) {
    knownSavedAt = before;
    throw e;
  }
}

/** Whether the copy we know of is old enough for an instance to save its own new read. */
export const resaveDue = (now = Date.now()) => !!blobJson() && now - knownSavedAt > RESAVE_MS;

/** For tests. */
export function resetSavedSnapshot() {
  held = undefined;
  looking = undefined;
  knownSavedAt = 0;
}
