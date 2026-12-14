import { test } from "node:test";
import assert from "node:assert/strict";

test("a pass page knows why it has no climb section", async () => {
  const { parseClimb, hasClimb } = await import("../web/src/lib/profile");
  const answer = (structuredContent: unknown) => JSON.stringify({ jsonrpc: "2.0", id: 1, result: { structuredContent } });
  assert.deepEqual(parseClimb(answer({ profileGap: "no-ends", profileUnavailable: "…" })), { gap: "no-ends" });
  assert.deepEqual(parseClimb(answer({ profileGap: "no-road-line" })), { gap: "no-road-line" });
  assert.deepEqual(parseClimb(answer({ profileGap: "not-measured" })), { gap: "not-measured" });
  assert.deepEqual(parseClimb(answer({ profileGap: "something-new" })), { gap: "unavailable" });
  assert.deepEqual(parseClimb("not json"), { gap: "unavailable" });
  assert.deepEqual(parseClimb(JSON.stringify({ result: { isError: true } })), { gap: "unavailable" });
  const ok = parseClimb(`event: message\ndata: ${answer({ profile: { elevation: [1, 2], shape: [[0, 0]] } })}`);
  assert.ok(hasClimb(ok));
  assert.equal(hasClimb({ gap: "no-ends" }), false);
});

test("every language has a line for every gap", async () => {
  const { passClimb } = await import("../web/src/content/climb");
  for (const lang of ["nb", "en", "pl", "lt"] as const) {
    for (const g of ["no-ends", "no-road-line", "not-measured", "unavailable"] as const) {
      const line = passClimb[lang].gap[g];
      assert.ok(line && line.length > 20, `${lang} ${g}`);
      assert.doesNotMatch(line, /\.\./);
    }
  }
});
