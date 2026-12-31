// The last good answer for one part of a pass page (the crossing windows, the road's limits for
// heavy vehicles, the climb), kept in Blob for when the live call fails or takes too long. Only for
// parts that stay true for a while, and always shown with when it was fetched.
import { blobJson, envFolder, readBlobJson } from "./blob-json";

export type Part = "crossing" | "heavy" | "climb";
export interface Kept<T> {
  v: 1;
  /** When the part itself was fetched. */
  fetchedAt: number;
  data: T;
}

/** How old a kept part may be when we show it. */
export const PART_MAX_MS: Record<Part, number> = { crossing: 6 * 3_600_000, heavy: 30 * 86_400_000, climb: 30 * 86_400_000 };
/** An instance writes each pass's part at most this often. */
export const KEEP_EVERY_MS = 30 * 60_000;
const READ_MS = 1_500;
const written = new Map<string, number>();

const pathOf = (part: Part, id: string) => `pages/${envFolder()}/${part}/${id}.json`;
const safeId = (id: string) => /^[a-z0-9-]{1,120}$/.test(id);

/** Keeps a part that was just fetched, in the background: the page never waits for it. */
export function keepPart(part: Part, id: string, data: unknown, now = Date.now()): void {
  const store = blobJson();
  const key = `${part}:${id}`;
  if (!store || !safeId(id) || now - (written.get(key) ?? 0) < KEEP_EVERY_MS) return;
  written.set(key, now);
  const kept: Kept<unknown> = { v: 1, fetchedAt: now, data };
  const write = store.write(pathOf(part, id), kept).catch((e: unknown) => {
    written.delete(key);
    console.error(`last good ${key}: couldn't store: ${e instanceof Error ? e.message : String(e)}`);
  });
  // Without this Vercel pauses the instance once the page is sent, with the write half done.
  void import("@vercel/functions").then((f) => f.waitUntil(write)).catch(() => undefined);
}

/** The kept part, or null when there is none, it can't be read in time, or it is too old. */
export async function lastPart<T>(part: Part, id: string, now = Date.now()): Promise<Kept<T> | null> {
  if (!safeId(id)) return null;
  const k = (await readBlobJson(pathOf(part, id), READ_MS)) as Kept<T> | null;
  if (!k || k.v !== 1 || !k.data || typeof k.fetchedAt !== "number") return null;
  const age = now - k.fetchedAt;
  return age <= PART_MAX_MS[part] && age > -60_000 ? k : null;
}

/** For tests. */
export function resetLastGood() {
  written.clear();
}
