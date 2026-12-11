import { test } from "node:test";
import assert from "node:assert/strict";

const b = await import("../web/src/lib/board");

const answer = {
  jsonrpc: "2.0",
  id: 1,
  result: {
    structuredContent: {
      dataFetchedAt: "2026-12-11T08:00:00.000Z",
      passes: [
        { name: "Sognefjellet (Fv55)", road: "Fv55", state: "closed", messages: [{ text: "Stengt. Vinterstengt." }] },
        { name: "Haukelifjell", road: "E134", state: "open", messages: [] },
      ],
    },
  },
};

test("parseBoard reads a JSON answer and an event-stream answer alike", () => {
  const want = {
    passes: [
      { name: "Sognefjellet", road: "Fv55", state: "closed", text: "Stengt. Vinterstengt." },
      { name: "Haukelifjell", road: "E134", state: "open", text: undefined },
    ],
    fetchedAt: "2026-12-11T08:00:00.000Z",
  };
  assert.deepEqual(b.parseBoard(JSON.stringify(answer)), want);
  assert.deepEqual(b.parseBoard(`event: message\ndata: ${JSON.stringify(answer)}\n\n`), want);
});

test("parseBoard gives null for errors and junk, so the browser loads the board instead", () => {
  assert.equal(b.parseBoard(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { isError: true, content: [] } })), null);
  assert.equal(b.parseBoard("<html>"), null);
  assert.equal(b.parseBoard(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { structuredContent: {} } })), null);
});

test("loadBoard gives null when /mcp doesn't answer", async () => {
  assert.equal(await b.loadBoard(new URL("http://127.0.0.1:9/")), null);
});

test("readTime shows Oslo time", () => {
  assert.equal(b.readTime("2026-12-11T08:00:00.000Z", "nb"), "09:00");
});

test("publicOrigin prefers the host the visitor used over the deployment address", () => {
  const url = new URL("https://vegmcp-abc123-knut.vercel.app/");
  assert.equal(b.publicOrigin(url, new Headers({ "x-forwarded-host": "vegmcp.no", "x-forwarded-proto": "https" })).href, "https://vegmcp.no/");
  assert.equal(b.publicOrigin(url, new Headers()).href, url.href);
  assert.equal(b.publicOrigin(url, new Headers({ "x-forwarded-host": "evil.example/path" })).href, url.href);
});
