// The route page's ranking, on its own data: a live read picks, a logged status never does, and
// the layout check's made-up rows draw both the pick and a way whose live read failed.
import { test } from "node:test";
import assert from "node:assert/strict";
process.env.VEGMCP_WEB_FIXTURES = "1";
delete process.env.DATABASE_URL;

const { loadRoute, rankCrossings } = await import("../web/src/lib/route");
const { findRoute, pickParts, routeCopy, wayOver } = await import("../web/src/content/routes");

async function sentence(slug: string, lang: "nb" | "en") {
  const { crossings } = await loadRoute(findRoute(slug)!);
  const ranking = rankCrossings(crossings);
  return { crossings, ranking, line: routeCopy[lang].pick(pickParts(ranking, (i) => wayOver(crossings[i], lang), (s) => s)) };
}

test("the fixture route page leads with the pick, and lists the closed way last", async () => {
  const { line, ranking, crossings } = await sentence("oslo-bergen", "en");
  assert.equal(line, "Right now, E16 over Filefjell has the lowest risk: 1% for a closure and 3% for convoy driving in the next 6 hours.");
  assert.equal(crossings[ranking.order.at(-1)!].pass, "Haukelifjell");
  assert.equal(crossings.find((x) => x.pass === "Hemsedalsfjellet")!.planned.length, 1);
});

test("a way whose live read failed counts as unknown, however good the log's status", async () => {
  const { crossings, ranking, line } = await sentence("oslo-trondheim", "nb");
  assert.ok(crossings.find((x) => x.pass === "Kvikne")!.fromLog);
  assert.equal(ranking.someUnknown, true);
  assert.match(line, /av vegene vi har status for/);
  const down = rankCrossings(crossings.map((x) => ({ ...x, state: "open", fromLog: "2026-12-31T09:00:00Z" })));
  assert.deepEqual([down.pick, down.basis], [null, "unknown"]);
});

test("a way that is only tunnels ranks by them, and says there is no risk to compare", async () => {
  const { crossings, line } = await sentence("bergen-sogndal", "en");
  assert.equal(line, "Right now we can't tell Rv13 over Vikafjellet and E16 through the tunnels (caution) apart on risk, because Statens vegvesen doesn't give a risk in percent for all of them.");
  const same = rankCrossings(crossings.map((x) => ({ ...x, state: "open", tunnels: x.tunnels.map((t) => ({ ...t, state: "open" })) })));
  assert.deepEqual([same.pick, same.basis], [null, "no_risk"]);
});
