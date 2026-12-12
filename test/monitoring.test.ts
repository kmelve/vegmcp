import { test } from "node:test";
import assert from "node:assert/strict";

// Sentry is set up once per process, so these tests run in their own file with a
// transport that keeps envelopes here instead of sending them.
process.env.VEGMCP_DEMO = "1";
const sent: unknown[] = [];
const transport = () => ({
  send: async (envelope: unknown) => {
    sent.push(envelope);
    return {};
  },
  flush: async () => true,
});

const { handleAppRequest } = await import("../agent/lib/app-server");
const { PASS_MAP_HTML } = await import("../agent/lib/ui/pass-map-html");
const { startMonitor, setMonitor, FEEDBACK_TOOL } = await import("../agent/lib/monitoring");

assert.equal(await startMonitor(undefined), null, "no DSN, no monitor");
setMonitor(await startMonitor("https://public@o0.ingest.sentry.io/0", { transport }));

async function rpc(method: string, params: Record<string, unknown> = {}) {
  const res = await handleAppRequest(
    new Request("http://local/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "user-agent": "test-agent/1.0" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
    PASS_MAP_HTML,
  );
  assert.equal(res.status, 200, await res.clone().text());
  const body = await res.json();
  assert.ok(!body.error, JSON.stringify(body.error));
  return body.result;
}

/** Items of every envelope sent so far, as [type, payload]. */
function items(): Array<[string, any]> {
  return (sent as Array<[unknown, Array<[{ type: string }, unknown]>]>).flatMap(([, list]) => list.map(([h, p]) => [h.type, p] as [string, any]));
}
const everything = () => JSON.stringify(sent);
const text = (r: any) => r.content.map((c: any) => c.text).join("\n");

test("with a DSN, report_problem joins the seven tools", async () => {
  const { tools } = await rpc("tools/list");
  const names = tools.map((t: any) => t.name);
  assert.equal(tools.length, 8);
  assert.ok(names.includes(FEEDBACK_TOOL));
  assert.ok(!names.includes("submit_feedback"));
  const fb = tools.find((t: any) => t.name === FEEDBACK_TOOL);
  assert.equal(fb.title, "Report a problem");
  assert.equal(fb.annotations.readOnlyHint, false);
  assert.equal(fb.annotations.destructiveHint, false);
  assert.equal(fb.annotations.openWorldHint, false, "it only writes to our own Sentry project");
});

test("tool calls are traced without their inputs or outputs", async () => {
  sent.length = 0;
  const r = await rpc("tools/call", { name: "trip_check", arguments: { roads: ["Fv7777"], departure: "2026-12-09T10:00:00+01:00" } });
  assert.ok(!r.isError);
  const spans = JSON.stringify(items().filter(([type]) => type === "transaction" || type === "span"));
  assert.match(spans, /trip_check/);
  assert.doesNotMatch(everything(), /Fv7777|FV7777/i, "the road asked about is not sent");
  assert.doesNotMatch(everything(), /verdict/, "the answer is not sent");
});

test("a caller's mistake is not reported and gets no report_problem hint", async () => {
  sent.length = 0;
  const r = await rpc("tools/call", { name: "mountain_pass_status", arguments: { pass: "Ingenstedsfjellet" } });
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, /^Unknown pass/);
  assert.doesNotMatch(text(r), /report_problem/);
  assert.equal(items().filter(([type]) => type === "event").length, 0);
});

test("a failure on the server's side is reported and points at report_problem", async () => {
  sent.length = 0;
  // The demo data has no tunnel list, so tunnel_status fails the way it would if the pilot read stopped.
  const r = await rpc("tools/call", { name: "tunnel_status", arguments: {} });
  assert.equal(r.isError, true);
  assert.match(r.content[0].text, /^Tunnel status isn't available/);
  assert.match(text(r), /report_problem/);
  const events = items().filter(([type]) => type === "event");
  assert.equal(events.length, 1);
  assert.match(JSON.stringify(events[0][1]), /Tunnel status isn't available/);
});

test("report_problem sends a feedback report to Sentry", async () => {
  sent.length = 0;
  const r = await rpc("tools/call", {
    name: FEEDBACK_TOOL,
    arguments: {
      task: "Check if Hardangervidda is open tonight",
      kind: "broken",
      impact: "worked_around",
      description: "mountain_pass_status returned an old message for Hardangervidda; vegvesen.no showed it open.",
      toolName: "mountain_pass_status",
    },
  });
  assert.ok(!r.isError, JSON.stringify(r));
  assert.equal(typeof r.structuredContent.feedbackId, "string");
  const feedback = items().filter(([type]) => type === "feedback");
  assert.equal(feedback.length, 1);
  const body = JSON.stringify(feedback[0][1]);
  assert.match(body, /Hardangervidda/);
  assert.match(body, /"feedback.kind":"broken"/);
  assert.match(body, /"user_agent":"test-agent\/1.0"/);
});

test("Vercel's ping checks are not traced, other requests are", async () => {
  const { createServer } = await import("node:http");
  const { isIgnoredPath } = await import("../agent/lib/monitoring");
  assert.ok(isIgnoredPath("/_vercel/ping"));
  assert.ok(!isIgnoredPath("/mcp"));
  const server = createServer((_req, res) => res.end("ok"));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  try {
    sent.length = 0;
    await (await fetch(`http://127.0.0.1:${port}/_vercel/ping`)).text();
    await (await fetch(`http://127.0.0.1:${port}/elsewhere`)).text();
    const Sentry = await import("@sentry/node");
    await Sentry.flush(2000);
    // Only the server's side counts; the test's own fetch calls are traced as clients.
    const served = items()
      .filter(([type]) => type === "span")
      .flatMap(([, p]) => p.items as any[])
      .filter((s) => s.attributes?.["sentry.op"]?.value === "http.server")
      .map((s) => s.attributes["url.path"].value);
    assert.deepEqual(served, ["/elsewhere"], "the ordinary request is traced, the ping is not");
  } finally {
    server.close();
  }
});

test("a browser opening /mcp gets its 406 but isn't reported as an error", async () => {
  sent.length = 0;
  const res = await handleAppRequest(
    new Request("http://local/mcp", { method: "GET", headers: { accept: "text/html", "user-agent": "Mozilla/5.0" } }),
    PASS_MAP_HTML,
  );
  assert.equal(res.status, 406);
  assert.equal(items().filter(([type]) => type === "event").length, 0);
});
