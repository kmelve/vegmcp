import { test } from "node:test";
import assert from "node:assert/strict";

test("a pass page knows why it has no climb section", async () => {
  const { climbFrom, hasClimb } = await import("../web/src/lib/profile");
  assert.deepEqual(climbFrom({ profileGap: "no-ends", profileUnavailable: "…" }), { gap: "no-ends" });
  assert.deepEqual(climbFrom({ profileGap: "no-road-line" }), { gap: "no-road-line" });
  assert.deepEqual(climbFrom({ profileGap: "not-measured" }), { gap: "not-measured" });
  assert.deepEqual(climbFrom({ profileGap: "something-new" }), { gap: "unavailable" });
  // No answer: the tool failed or took too long.
  assert.deepEqual(climbFrom(null), { gap: "unavailable" });
  const ok = climbFrom({ profile: { elevation: [1, 2], shape: [[0, 0]] } });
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
