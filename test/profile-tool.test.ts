import { test } from "node:test";
import assert from "node:assert/strict";
import { madeUpRoad, segments, toLatLon } from "./profile-fixture";

process.env.VEGMCP_DEMO = "1";
const q = await import("../agent/lib/queries");
const { loadProfile, resetProfileCache } = await import("../agent/lib/profile");
const { toolContent } = await import("../agent/lib/tool-content");

const all = madeUpRoad();
const points = [all[0], all[Math.floor(all.length / 2)], all[all.length - 1]].map(toLatLon);
const nvdb = (scale: number) => (async () => new Response(JSON.stringify({ objekter: segments(scale), metadata: { returnert: 10 } }))) as unknown as typeof fetch;

test("pass_profile gives the climb from each side, the hairpins and the source, and names a gentler pass for the same trip", async () => {
  resetProfileCache();
  // Measure two passes of the same trip: Haukelifjell as built, Hardangervidda at half the climb.
  await loadProfile("haukelifjell", "E134", points, { live: true, fetcher: nvdb(1) });
  await loadProfile("hardangervidda", "Rv7", points, { live: true, fetcher: nvdb(0.5) });
  const r = await q.passProfile({ pass: "Haukelifjell" }, undefined, nvdb(1), { live: false });
  assert.ok("profile" in r && r.profile);
  assert.equal(r.profile.hairpins, 3);
  assert.match(r.text, /From the west: 32\d m up over 4,8 km/);
  assert.match(r.text, /3 hairpin bends/);
  assert.match(r.text, /times as long/);
  assert.match(r.text, /NVDB, Statens vegvesen \(NLOD\): https:\/\/nvdb\.no\//);
  assert.ok("gentler" in r && r.gentler?.id === "hardangervidda");
  assert.match(r.text, /A gentler pass for the same trip: Hardangervidda/);
  assert.equal(toolContent("pass_profile", r)[0].text, r.text);
  assert.doesNotMatch(r.text, /\.\./, "no double full stops after a summary");

  // From Hardangervidda's side, Haukelifjell is steeper, so no gentler pass is named.
  const h = await q.passProfile({ pass: "Hardangervidda" }, undefined, nvdb(0.5), { live: false });
  assert.ok(!("gentler" in h) || !h.gentler);
});

test("pass_profile says so when it has no road line, and says when it knows no alternatives", async () => {
  resetProfileCache();
  const down = (async () => new Response("", { status: 500 })) as unknown as typeof fetch;
  const r = await q.passProfile({ pass: "Strynefjellet" }, undefined, down);
  assert.ok("profileUnavailable" in r && "profileGap" in r);
  // The demo passes carry no stretch line, so the answer says why rather than "try later".
  assert.equal(r.profileGap, "no-ends");
  assert.match(r.text, /doesn't say where its stretch starts and ends/);
  assert.match(r.text, /know none for this pass/);
  await assert.rejects(q.passProfile({ pass: "Nowhere" }, undefined, down), /Unknown pass/);
});

test("profileGap tells a pass without ends from one that just isn't measured yet", async () => {
  const { profileGap, PROFILE_GAP_TEXT } = await import("../agent/lib/profile");
  assert.equal(await profileGap("x", []), "no-ends");
  assert.equal(await profileGap("x", [points[0]]), "no-ends");
  assert.equal(await profileGap("x", points), "not-measured");
  for (const t of Object.values(PROFILE_GAP_TEXT)) assert.doesNotMatch(t, /\.\./);
});
