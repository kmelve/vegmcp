// A fresh function instance answers from the saved snapshot while its own live read runs
// (reloaded in agent/lib/datex.ts), and the answer keeps the time of the data.
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { setBlobJsonForTests } from "../agent/lib/blob-json";
import { savedPath, SNAPSHOT_VERSION } from "../agent/lib/saved-snapshot";
import type { Snapshot } from "../agent/lib/datex";

const datex = await import("../agent/lib/datex");
const MIN = 60_000;
const env = { ...process.env };
let reads = 0;
let stored: unknown = null;

beforeEach(() => {
  Object.assign(process.env, { DATEX_USERNAME: "test-user", DATEX_PASSWORD: "test-password", VEGMCP_PASS_SOURCE: "datex" });
  for (const k of ["VEGMCP_DEMO", "VEGMCP_SOURCE", "BLOB_READ_WRITE_TOKEN", "VERCEL_ENV"]) delete process.env[k];
  datex.resetCache();
  reads = 0;
  setBlobJsonForTests({ read: async (p) => { assert.equal(p, savedPath("datex-passes")); reads++; return stored; }, write: async () => {} });
});
afterEach(() => {
  process.env = { ...env };
  setBlobJsonForTests(null);
  datex.resetCache();
});

const snap = (at: number): Snapshot => ({
  fetchedAt: at,
  messages: [],
  demo: false,
  web: { passes: [{ id: "haukelifjell", name: "Haukelifjell", road: "E 134", roadId: "E134", status: "Åpen", notes: [], effect: null, url: "", source: "datex" }] },
  datex: { fetchedAt: at },
  passFeed: { fetchedAt: at, datexPasses: 1, pilotPasses: 0 },
});
const save = (at: number) => (stored = JSON.parse(JSON.stringify({ version: SNAPSHOT_VERSION, mode: "datex-passes", savedAt: Date.now(), snapshot: snap(at) })));

test("answers from the copy at once, with the data's own time, while the live read runs", async (t) => {
  const at = Date.now() - 12 * MIN;
  save(at);
  let live = 0;
  t.mock.method(globalThis, "fetch", () => (live++, new Promise<Response>(() => {}))); // Vegvesen never answers
  const [a, b] = await Promise.all([datex.getMessages(), datex.getMessages()]);
  assert.equal(a.fetchedAt, at);
  assert.equal(b.fetchedAt, at);
  assert.equal(reads, 1, "one read of the copy, shared");
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(live >= 1 && live <= 3, "one live read started in the background");
});

test("a copy that is too old isn't used: the request waits for the live read", async (t) => {
  save(Date.now() - 21 * MIN);
  t.mock.method(globalThis, "fetch", async () => new Response("busy", { status: 503 }));
  await assert.rejects(datex.getMessages());
});

test("the history log and pass_changes never get the copy", async (t) => {
  save(Date.now() - 2 * MIN);
  t.mock.method(globalThis, "fetch", async () => new Response("busy", { status: 503 }));
  await assert.rejects(datex.getMessages(undefined, { saved: false }));
  assert.equal(reads, 0);
});
