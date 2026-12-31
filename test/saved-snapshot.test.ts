// The snapshot saved in Blob that a fresh function instance answers from (agent/lib/saved-snapshot.ts).
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import type { Snapshot } from "../agent/lib/datex";
import { setBlobJsonForTests } from "../agent/lib/blob-json";
import { liveReadAt, resaveDue, resetSavedSnapshot, SAVED_MAX_MS, savedPath, savedSnapshot, saveSnapshot, SNAPSHOT_VERSION, usableSnapshot } from "../agent/lib/saved-snapshot";

const MIN = 60_000;
const limits = { passesMs: 45 * MIN, tunnelsMs: 6 * 60 * MIN };
const snap = (at: number, over: Partial<Snapshot> = {}, webPart: Partial<NonNullable<Snapshot["web"]>> = {}): Snapshot => ({
  fetchedAt: at,
  messages: [],
  demo: false,
  web: { passes: [{ id: "haukelifjell", name: "Haukelifjell", road: "E 134", roadId: "E134", status: "Åpen", notes: [], effect: null, url: "", source: "datex" }], tunnels: [], tunnelsFetchedAt: at, ...webPart },
  datex: { fetchedAt: at },
  passFeed: { fetchedAt: at, datexPasses: 1, pilotPasses: 0 },
  ...over,
});
const copy = (s: Snapshot, over = {}) => ({ version: SNAPSHOT_VERSION, mode: "datex-passes", savedAt: Date.now(), snapshot: s, ...over });
const use = (raw: unknown, now = Date.now()) => usableSnapshot(raw, "datex-passes", limits, now);

afterEach(() => {
  setBlobJsonForTests(null);
  resetSavedSnapshot();
});

test("a copy answers for 20 minutes from when its data was read, whenever it was saved", () => {
  const now = Date.now();
  assert.equal(SAVED_MAX_MS, 20 * MIN);
  const s = snap(now - 19 * MIN);
  assert.equal(use(copy(s), now), s, "with its own times, as saved");
  assert.equal(use(copy(snap(now - 21 * MIN), { savedAt: now }), now), null);
  assert.equal(use(copy(snap(now, { datex: { fetchedAt: now - 21 * MIN } })), now), null, "the oldest source counts");
  assert.equal(use(copy(snap(now + 5 * MIN)), now), null, "a time in the future");
});

test("sample data, a failed source, another version or mode, and broken files are refused", () => {
  const now = Date.now();
  assert.equal(use(copy(snap(now, { demo: true }))), null);
  assert.equal(use(copy(snap(now, { datex: { error: "HTTP 503" } }))), null);
  assert.equal(use(copy(snap(now, { passFeed: { error: "timeout", lastGoodAt: now } }))), null);
  assert.equal(use(copy(snap(now, {}, { pilotPassesMissing: { reason: "unread", passes: [] } }))), null);
  assert.equal(use(copy(snap(now), { version: SNAPSHOT_VERSION + 1 })), null);
  assert.equal(use(copy(snap(now), { mode: "hybrid" })), null);
  for (const raw of [null, undefined, 1, "x", [], {}, { version: SNAPSHOT_VERSION }, copy({} as Snapshot), copy({ ...snap(now), messages: undefined } as never), copy({ ...snap(now), web: { passes: "no" } } as never)]) assert.equal(use(raw), null);
});

test("a list from the pilot that has passed its age limit since the save sinks the copy", () => {
  const now = Date.now();
  assert.ok(use(copy(snap(now, {}, { tunnelsFetchedAt: now - 44 * MIN })), now));
  assert.equal(use(copy(snap(now, {}, { tunnelsFetchedAt: now - 46 * MIN })), now), null, "it would read as fresh");
  assert.ok(use(copy(snap(now, {}, { tunnelsFetchedAt: now - 3 * 60 * MIN, tunnelsFallback: { closedByMessage: 0 } })), now));
  assert.equal(use(copy(snap(now, {}, { tunnelsFetchedAt: now - 7 * 60 * MIN, tunnelsFallback: { closedByMessage: 0 } })), now), null);
  assert.ok(use(copy(snap(now, {}, { tunnelsFetchedAt: now - 20 * 60 * MIN, tunnelsFallback: { closedByMessage: 0, statusUnknown: true } })), now), "names only stay names only");
  const feed = (pilotAt?: number) => snap(now, { passFeed: { fetchedAt: now, datexPasses: 1, pilotPasses: 1, pilotAt } });
  assert.ok(use(copy(feed(now - 30 * MIN)), now));
  assert.equal(use(copy(feed(now - 46 * MIN)), now), null);
  assert.equal(use(copy(feed()), now), null);
});

test("hybrid: the pilot's passes keep their own limit, DATEX messages the 20 minutes", () => {
  const now = Date.now();
  const h = (pilotAt: number, msgAt: number) => usableSnapshot(copy(snap(pilotAt, { passFeed: undefined, datex: { fetchedAt: msgAt } }, { tunnels: undefined }), { mode: "hybrid" }), "hybrid", limits, now);
  assert.ok(h(now - 30 * MIN, now));
  assert.equal(h(now - 46 * MIN, now), null);
  assert.equal(h(now, now - 21 * MIN), null);
});

test("only a snapshot whose sources all answered is saved, and then not again for 5 minutes", async () => {
  const files = new Map<string, unknown>();
  setBlobJsonForTests({ read: async (p) => files.get(p) ?? null, write: async (p, v) => void files.set(p, JSON.parse(JSON.stringify(v))) });
  const now = Date.now();
  assert.equal(await saveSnapshot(snap(now, { datex: { error: "x" } }), "datex-passes"), false);
  assert.equal(files.size, 0);
  assert.equal(resaveDue(), true);
  assert.equal(await saveSnapshot(snap(now), "datex-passes"), true);
  assert.equal(resaveDue(), false);
  assert.equal(resaveDue(now + 6 * MIN), true);
  assert.equal(liveReadAt((files.get(savedPath("datex-passes")) as any).snapshot, "datex-passes"), now);
  assert.equal((await savedSnapshot("datex-passes", limits))?.fetchedAt, now);
});

test("a store that fails or hangs gives no copy, within the time limit", async () => {
  setBlobJsonForTests({ read: async () => { throw new Error("down"); }, write: async () => {} });
  assert.equal(await savedSnapshot("datex-passes", limits), null);
  resetSavedSnapshot();
  setBlobJsonForTests({ read: () => new Promise(() => {}), write: async () => {} });
  const t = Date.now();
  assert.equal(await savedSnapshot("datex-passes", limits), null);
  assert.ok(Date.now() - t < 2500);
});
