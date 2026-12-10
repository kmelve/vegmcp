import { test } from "node:test";
import assert from "node:assert/strict";

// Sentry is set up once per process, so the pilot monitor gets its own file.
const sent: unknown[] = [];
const transport = () => ({
  send: async (envelope: unknown) => {
    sent.push(envelope);
    return {};
  },
  flush: async () => true,
});
const { withPilotMonitor, PILOT_MONITOR_SLUG } = await import("../scripts/pilot-monitor");
const dsn = "https://public@o0.ingest.sentry.io/0";

function items(): Array<[string, any]> {
  return (sent as Array<[unknown, Array<[{ type: string }, unknown]>]>).flatMap(([, list]) => list.map(([h, p]) => [h.type, p] as [string, any]));
}
const checkIns = () => items().filter(([type]) => type === "check_in").map(([, p]) => p);

test("without a DSN the run just runs", async () => {
  assert.equal(await withPilotMonitor(async () => 42), 42);
  assert.equal(sent.length, 0);
});

test("a good run checks in as started, then ok, with the 15-minute schedule", async () => {
  sent.length = 0;
  await withPilotMonitor(async () => "done", { dsn, transport });
  const list = checkIns();
  assert.deepEqual(list.map((c) => c.status), ["in_progress", "ok"]);
  assert.equal(list[0].monitor_slug, PILOT_MONITOR_SLUG);
  assert.deepEqual(list[0].monitor_config.schedule, { type: "interval", value: 15, unit: "minute" });
  assert.equal(list[0].monitor_config.failure_issue_threshold, 2);
});

test("a failed run checks in as error and sends the error", async () => {
  sent.length = 0;
  await assert.rejects(withPilotMonitor(async () => { throw new Error("only 3 passes on the page; not uploading"); }, { dsn, transport }), /only 3 passes/);
  assert.deepEqual(checkIns().map((c) => c.status), ["in_progress", "error"]);
  const events = items().filter(([type]) => type === "event").map(([, p]) => p);
  assert.equal(events.length, 1);
  assert.match(JSON.stringify(events[0]), /only 3 passes/);
});
