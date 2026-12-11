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

const roads = await import("../web/src/lib/roads");

test("slugify spells out Norwegian letters and joins words with dashes", () => {
  assert.equal(roads.slugify("Hol - Aurland"), "hol-aurland");
  assert.equal(roads.slugify("Ørskogfjellet"), "orskogfjellet");
  assert.equal(roads.slugify("Tyin–Årdal"), "tyin-ardal");
  assert.equal(roads.slugify("Værskei - Lenningen"), "vaerskei-lenningen");
});

test("withSlugs adds the road when two items share a name", () => {
  const out = roads.withSlugs([
    { name: "Storholmen", road: "Fv74" },
    { name: "Storholmen", road: "E6" },
    { name: "Haukelifjell", road: "E134" },
  ]);
  assert.deepEqual(out.map((o) => o.slug), ["storholmen-fv74", "storholmen-e6", "haukelifjell"]);
});

test("startUnknown is true until we have seen the status change ourselves", () => {
  const ev = (event: string, at: string) => ({ at, event, fromState: null, toState: "open", text: null }) as never;
  assert.equal(roads.startUnknown([ev("first_seen", "2026-12-11T08:37:00Z")]), true);
  assert.equal(roads.startUnknown([ev("messages_changed", "2026-12-11T10:00:00Z"), ev("status_changed", "2026-12-11T09:00:00Z"), ev("first_seen", "2026-12-11T08:37:00Z")]), false);
  assert.equal(roads.startUnknown([]), true);
});

test("road pages come back empty without a database", async () => {
  delete process.env.DATABASE_URL;
  assert.deepEqual(await roads.listItems("pass"), []);
  assert.equal(await roads.getItem("pass", "haukelifjell"), null);
  assert.equal(await roads.getItem("pass", "../etc"), null);
});

test("road numbers get the sign for their kind of road", () => {
  assert.equal(b.roadSign("E39"), "e");
  assert.equal(b.roadSign("E 134"), "e");
  assert.equal(b.roadSign("Rv7"), "rv");
  assert.equal(b.roadSign("Fv243"), "fv");
  assert.equal(b.roadSign(""), null);
  assert.equal(b.roadClass("road", "Rv52"), "road sign sign-rv");
  assert.equal(b.roadClass("road", "Kv12"), "road");
});

test("each part of a Vegvesen message gets its own line, words unchanged", () => {
  assert.equal(b.messageLines("Åpen. Vegarbeid.|Manuell dirigering."), "Åpen. Vegarbeid.\nManuell dirigering.");
  assert.equal(b.messageLines("Stengt."), "Stengt.");
});
