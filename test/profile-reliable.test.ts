import { test } from "node:test";
import assert from "node:assert/strict";
import { madeUpRoad, segments, toLatLon } from "./profile-fixture";

// Climb data for passes NVDB is slow for, or has no line for (Filefjell and Imingfjell, Dec 2026):
// a page view must not wait on NVDB again and again, and when NVDB is down the answer says so.
const { profileOrGap, measurePass, resetProfileCache, PROFILE_GAP_TEXT } = await import("../agent/lib/profile");

const all = madeUpRoad();
const points = [all[0], all[Math.floor(all.length / 2)], all[all.length - 1]].map(toLatLon);
const counted = (answer: () => Response | Promise<Response>) => {
  const f = Object.assign(async () => (f.calls++, answer()), { calls: 0 });
  return f as unknown as typeof fetch & { calls: number };
};
const good = () => new Response(JSON.stringify({ objekter: segments(), metadata: { returnert: 10 } }));

test("NVDB down: the answer is 'unavailable', and the pass isn't sent to NVDB again for ten minutes", async () => {
  resetProfileCache();
  const down = counted(() => new Response("", { status: 503 }));
  const now = Date.UTC(2026, 11, 31, 8);
  assert.deepEqual(await profileOrGap("madeup", "Rv15", points, { live: true, fetcher: down, now }), { gap: "unavailable" });
  assert.deepEqual(await profileOrGap("madeup", "Rv15", points, { live: true, fetcher: down, now: now + 60_000 }), { gap: "unavailable" });
  assert.equal(down.calls, 1, "the second view doesn't ask NVDB");
  const up = counted(good);
  const later = await profileOrGap("madeup", "Rv15", points, { live: true, fetcher: up, now: now + 11 * 60_000 });
  assert.ok("profile" in later, "after ten minutes it tries again and measures");
  assert.match(PROFILE_GAP_TEXT.unavailable, /NVDB/);
  assert.match(PROFILE_GAP_TEXT.unavailable, /Try again/);
});

test("page views that arrive together share one live measurement", async () => {
  resetProfileCache();
  const slow = counted(() => new Promise<Response>((resolve) => setTimeout(() => resolve(good()), 50)));
  const results = await Promise.all([1, 2, 3, 4].map(() => profileOrGap("madeup", "Rv15", points, { live: true, fetcher: slow })));
  assert.equal(slow.calls, 1);
  for (const r of results) assert.ok("profile" in r && r.profile.hairpins === 3);
});

test("a road NVDB has no line for is remembered, not fetched on every view", async () => {
  resetProfileCache();
  const elsewhere = counted(() => new Response(JSON.stringify({ objekter: segments().slice(0, 2), metadata: { returnert: 2 } })));
  const far = [{ lat: 62.9, lon: 6.1 }, { lat: 62.95, lon: 6.2 }];
  const warn = console.warn;
  const lines: string[] = [];
  console.warn = (...a: unknown[]) => void lines.push(a.join(" "));
  try {
    assert.deepEqual(await profileOrGap("faraway", "Rv15", far, { live: true, fetcher: elsewhere }), { gap: "no-road-line" });
    assert.deepEqual(await profileOrGap("faraway", "Rv15", far, { live: true, fetcher: elsewhere }), { gap: "no-road-line" });
  } finally {
    console.warn = warn;
  }
  assert.equal(elsewhere.calls, 1);
  assert.ok(lines.some((l) => /profile faraway: no road line: RV15, 2 pieces in 1 page\(s\)/.test(l)), "the log says why");
});

test("one time budget covers every NVDB page of a measurement", async () => {
  const signals: (AbortSignal | null | undefined)[] = [];
  const segs = segments();
  const paged = (async (url: string, init?: RequestInit) => {
    signals.push(init?.signal);
    const more = !url.includes("start=");
    return new Response(JSON.stringify(more ? { objekter: segs.slice(0, 10), metadata: { returnert: 1000, neste: { start: "x" } } } : { objekter: segs.slice(10), metadata: { returnert: 5 } }));
  }) as unknown as typeof fetch;
  await measurePass("madeup", "Rv15", points, paged, 6000);
  assert.equal(signals.length, 2);
  assert.ok(signals[0] && signals[0] === signals[1], "both pages share the same deadline");
});

test("no ends: nothing is fetched", async () => {
  resetProfileCache();
  const f = counted(good);
  assert.deepEqual(await profileOrGap("x", "Rv15", [points[0]], { live: true, fetcher: f }), { gap: "no-ends" });
  assert.equal(f.calls, 0);
});
