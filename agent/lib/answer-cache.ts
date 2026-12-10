// Short-lived cache for tool answers, kept in the function's memory.
//
// Identical calls within the window (same tool, same input) share one answer
// instead of running the query again, and identical calls that arrive at the
// same time share one run. The data under it only changes every 2 to 15
// minutes, so a minute-old answer is as good as a fresh one. Vercel's CDN
// doesn't cache MCP POST requests, so the function still starts; this saves
// the work inside it. Set VEGMCP_ANSWER_CACHE_SECONDS=0 to turn it off.

const TTL_MS = Math.max(0, Number(process.env.VEGMCP_ANSWER_CACHE_SECONDS ?? 60)) * 1000;
const MAX_ENTRIES = 500;

type Entry = { at: number; value: Promise<unknown> };
const entries = new Map<string, Entry>();

/** JSON with object keys sorted, so {a,b} and {b,a} give the same key. */
export function stableKey(name: string, input: unknown): string {
  const sort = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sort)
      : v && typeof v === "object"
        ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sort((v as Record<string, unknown>)[k])]))
        : v;
  return `${name}:${JSON.stringify(sort(input ?? {}))}`;
}

export function cachedAnswer<T>(name: string, input: unknown, run: () => Promise<T>, ttlMs = TTL_MS): Promise<T> {
  if (ttlMs <= 0) return run();
  const key = stableKey(name, input);
  const now = Date.now();
  const hit = entries.get(key);
  if (hit && now - hit.at < ttlMs) return hit.value as Promise<T>;
  const entry: Entry = { at: now, value: run() };
  entries.delete(key);
  entries.set(key, entry);
  // Errors aren't kept: the next call tries again.
  entry.value.catch(() => {
    if (entries.get(key) === entry) entries.delete(key);
  });
  while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value as string);
  return entry.value as Promise<T>;
}

export function clearAnswerCache() {
  entries.clear();
}
