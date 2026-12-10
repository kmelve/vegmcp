import { test } from "node:test";
import assert from "node:assert/strict";

process.env.VEGMCP_DEMO = "1";
const { handleAppRequest, MAX_BODY_BYTES, MAX_BATCH } = await import("../agent/lib/app-server");
const { PASS_MAP_HTML } = await import("../agent/lib/ui/pass-map-html");
const { cachedAnswer, clearAnswerCache, stableKey } = await import("../agent/lib/answer-cache");

const post = (body: string) =>
  handleAppRequest(
    new Request("http://local/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body,
    }),
    PASS_MAP_HTML,
  );
const call = (name: string, args: unknown) =>
  post(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).then((r) => r.json());

test("bodies over the cap get 413 before the server runs", async () => {
  const res = await post(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { pad: "x".repeat(MAX_BODY_BYTES) } }));
  assert.equal(res.status, 413);
  assert.equal((await res.json()).error.code, -32600);
});

test("big batches are turned away", async () => {
  const one = { jsonrpc: "2.0", method: "tools/list", params: {} };
  const res = await post(JSON.stringify(Array.from({ length: MAX_BATCH + 1 }, (_, i) => ({ ...one, id: i }))));
  assert.equal(res.status, 400);
});

test("a normal call still works", async () => {
  const body = await call("trip_check", { roads: ["E16", "Rv7"] });
  assert.ok(!body.error, JSON.stringify(body.error));
  assert.ok(!body.result.isError, JSON.stringify(body.result));
});

test("too many roads, or overlong names, are rejected", async () => {
  const many = await call("trip_check", { roads: Array.from({ length: 21 }, (_, i) => `Fv${i}`) });
  assert.ok(many.error || many.result?.isError, "21 roads should fail");
  const long = await call("mountain_pass_status", { pass: "x".repeat(101) });
  assert.ok(long.error || long.result?.isError, "a 101-character name should fail");
});

test("identical calls share one answer within the window", async () => {
  clearAnswerCache();
  let runs = 0;
  const run = async () => ({ n: ++runs });
  const a = await cachedAnswer("t", { b: 1, a: [2] }, run, 60_000);
  const b = await cachedAnswer("t", { a: [2], b: 1 }, run, 60_000);
  assert.equal(runs, 1);
  assert.equal(a, b);
  await cachedAnswer("t", { a: [3], b: 1 }, run, 60_000);
  assert.equal(runs, 2);
  assert.equal(stableKey("t", { b: 1, a: 2 }), stableKey("t", { a: 2, b: 1 }));
});

test("failed answers aren't kept", async () => {
  clearAnswerCache();
  let runs = 0;
  const fail = async () => {
    runs++;
    throw new Error("down");
  };
  await assert.rejects(cachedAnswer("f", {}, fail, 60_000));
  await assert.rejects(cachedAnswer("f", {}, fail, 60_000));
  assert.equal(runs, 2);
});
