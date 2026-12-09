import { test } from "node:test";
import assert from "node:assert/strict";

const w = await import("../agent/lib/web-source");
const datex = await import("../agent/lib/datex");
const q = await import("../agent/lib/queries");
const c = await import("../agent/lib/changes");

const ROWS = [
  { id: "81833493", name: "Hardangervidda", road: "Rv. 7", status: "Åpen", notes: [] },
  { id: "79213072", name: "Hemsedalsfjellet", road: "Rv. 52", status: "Åpen", notes: [] },
  { id: "737621248", name: "Umbukta", road: "E12", status: "Åpen", notes: ["Stenger i dag kl. 21:00"] },
  { id: "91162008", name: "Hjerkinn", road: "Fv. 29", status: "Åpen", notes: [] },
];

function use(rows: typeof ROWS, at = Date.now()) {
  const passes = w.toWebPasses(rows);
  datex.setCacheForTests({ fetchedAt: at, messages: w.webPassesToMessages(passes), demo: false, web: { passes } });
}

test("first call gives a cursor and no changes", async () => {
  use(ROWS);
  const r: any = await q.passChanges({});
  assert.equal(r.changes.length, 0);
  assert.equal(r.watching, 4);
  assert.ok(r.cursor.length > 10);
  assert.match(r.source, /Statens vegvesen/);
});

test("reports a closure, a changed note and a new pass, and nothing else", async () => {
  use(ROWS);
  const first = await q.passChanges({});
  use([
    { ...ROWS[0], status: "Kolonnekjøring", notes: ["Neste kolonne kl. 14:00"] },
    ROWS[1],
    { ...ROWS[2], notes: ["Stenger i dag kl. 22:00"] },
    { id: "91146625", name: "Valdresflye", road: "Fv. 51", status: "Stengt", notes: [] },
  ]);
  const r: any = await q.passChanges({ since: first.cursor });
  const by = Object.fromEntries(r.changes.map((x: any) => [x.name, x]));
  assert.equal(by.Hardangervidda.kind, "status_changed");
  assert.equal(by.Hardangervidda.previousState, "open");
  assert.equal(by.Hardangervidda.state, "convoy");
  assert.equal(by.Hardangervidda.messages[0].text, "Kolonnekjøring. Neste kolonne kl. 14:00", "Norwegian text untouched");
  assert.equal(by.Umbukta.kind, "messages_changed");
  assert.equal(by.Valdresflye.kind, "new_pass");
  assert.equal(by["vegvesen-91162008"].kind, "no_longer_listed");
  assert.ok(!by.Hemsedalsfjellet, "unchanged pass is left out");
  assert.equal(r.changes[0].kind, "status_changed", "status changes come first");
  assert.equal(r.unchanged, 1);
});

test("pass filter only compares those passes", async () => {
  use(ROWS);
  const first = await q.passChanges({});
  use([ROWS[0], { ...ROWS[1], status: "Stengt" }, ROWS[2]]);
  const r: any = await q.passChanges({ since: first.cursor, passes: ["hardangervidda"] });
  assert.equal(r.changes.length, 0);
  const r2: any = await q.passChanges({ since: first.cursor, passes: ["Hemsedalsfjellet"] });
  assert.equal(r2.changes[0].state, "closed");
});

test("rejects a cursor it didn't make", async () => {
  use(ROWS);
  await assert.rejects(q.passChanges({ since: "not-a-cursor" }), /isn't one this server gave out/);
  const forged = Buffer.from(JSON.stringify({ v: 1, t: "x", p: {} })).toString("base64url");
  await assert.rejects(q.passChanges({ since: forged }));
});

test("hash ignores message order", () => {
  assert.equal(c.hashMessages(["a", "b"]), c.hashMessages(["b", "a"]));
  assert.notEqual(c.hashMessages(["a"]), c.hashMessages(["b"]));
});
