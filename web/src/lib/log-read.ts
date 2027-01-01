// How the road pages read the history log (Postgres) when many are asked for at once.
//
// On 31 December 2026 a crawler on thousands of addresses asked for up to 1,500 pages a minute.
// Every page made its own four or five reads, on one connection per function instance, and nothing
// limited how long the first of them could wait in that queue. Pages took up to two minutes, and
// readers gave up on them. So here:
// - pages that ask for the same thing at the same time share one read, and the answer is kept
//   for a minute, since the log itself is written every 15 minutes
// - no page waits longer than its limit; the read goes on, so the next page has the answer
// - when a read is late or fails, an answer from the last 15 minutes is used if there is one

const KEEP_MS = 60_000;
const OLDEST_MS = 15 * 60_000;
/** A read that hasn't come back by now is on a lost connection: the next page starts a new one. */
const LOST_MS = 30_000;
/** Passes and tunnels times the reads per page is about 1,000, so this is only a guard. */
const MAX_KEYS = 2000;

export class LogReadLate extends Error {}

const kept = new Map<string, { at: number; value: unknown }>();
const running = new Map<string, { at: number; read: Promise<unknown> }>();

/** The answer to `read`, shared under `key`. Throws what the read threw, or LogReadLate, when there is no earlier answer to use. */
export async function sharedRead<T>(key: string, read: () => Promise<T>, waitMs: number, keepMs = KEEP_MS): Promise<T> {
  const have = kept.get(key);
  if (have && Date.now() - have.at < keepMs) return have.value as T;
  let now = running.get(key);
  if (!now || Date.now() - now.at > LOST_MS) {
    const started = { at: Date.now(), read: Promise.resolve().then(read) as Promise<unknown> };
    now = started;
    running.set(key, started);
    const done = () => { if (running.get(key) === started) running.delete(key); };
    started.read.then((value) => {
      done();
      kept.delete(key);
      if (kept.size >= MAX_KEYS) kept.delete(kept.keys().next().value as string);
      kept.set(key, { at: Date.now(), value });
    }, done);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return (await Promise.race([
      now.read,
      new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new LogReadLate(`${key} took over ${waitMs} ms`)), waitMs))),
    ])) as T;
  } catch (err) {
    if (have && Date.now() - have.at < Math.max(OLDEST_MS, keepMs)) return have.value as T;
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** For tests. */
export function forgetReads() {
  kept.clear();
  running.clear();
}
