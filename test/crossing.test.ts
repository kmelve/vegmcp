import { test } from "node:test";
import assert from "node:assert/strict";

process.env.VEGMCP_DEMO = "1";
const c = await import("../agent/lib/crossing");
const met = await import("../agent/lib/met");
const q = await import("../agent/lib/queries");
const { toolContent } = await import("../agent/lib/tool-content");

const HOUR = 3_600_000;

/** A Locationforecast complete answer: hourly for 60 hours, then 6-hourly to 9 days. `weather(i)` sets hour i. */
function fixture(start: Date, weather: (i: number) => { wind: number; gust?: number; temp: number; mm: number } , alt = 1100) {
  const series = [];
  for (let i = 0; i < 60; i++) {
    const w = weather(i);
    series.push({
      time: new Date(start.getTime() + i * HOUR).toISOString(),
      data: {
        instant: { details: { air_temperature: w.temp, wind_speed: w.wind, wind_speed_of_gust: w.gust ?? w.wind * 1.6 } },
        next_1_hours: { summary: { symbol_code: w.mm > 0 ? "snow" : "cloudy" }, details: { precipitation_amount: w.mm } },
        next_6_hours: { summary: { symbol_code: "cloudy" }, details: { precipitation_amount: w.mm * 6 } },
      },
    });
  }
  for (let i = 60; i < 9 * 24; i += 6) {
    const w = weather(i);
    series.push({
      time: new Date(start.getTime() + i * HOUR).toISOString(),
      data: {
        instant: { details: { air_temperature: w.temp, wind_speed: w.wind } },
        next_6_hours: { summary: { symbol_code: "cloudy" }, details: { precipitation_amount: w.mm * 6, air_temperature_min: w.temp - 1, air_temperature_max: w.temp + 1 } },
      },
    });
  }
  return { geometry: { coordinates: [7.4, 61.97, alt] }, properties: { meta: { updated_at: start.toISOString() }, timeseries: series } };
}

// Strynefjellet in December: the sun is up roughly 10:00 to 14:30 Oslo time.
const START = new Date("2026-12-14T00:00:00Z"); // Monday 01:00 Oslo
const AT = { lat: 61.97, lon: 7.4 };
// Calm until hour 30, then a storm with snow from hour 30 to 40.
const storm = (i: number) => (i >= 30 && i < 40 ? { wind: 18, temp: -4, mm: 2.5 } : { wind: 4, temp: -6, mm: 0 });

test("parses MET's complete answer into hourly, then 6-hour steps", () => {
  const f = met.parseComplete(fixture(START, storm), AT.lat, AT.lon)!;
  assert.equal(f.altitude, 1100);
  assert.equal(f.steps.filter((s) => s.hours === 1).length, 60);
  assert.ok(f.steps.filter((s) => s.hours === 6).length >= 20);
  assert.equal(f.steps[0].gustMs, 6.4);
});

test("scores hours by the worst factor and dark counts against them", () => {
  const f = met.parseComplete(fixture(START, storm), AT.lat, AT.lon)!;
  const hours = c.scoreHours(c.mergeHours([f], AT), START, { state: "open" }, "preferred");
  const stormHour = hours[32];
  assert.equal(stormHour.level, 2);
  assert.ok(stormHour.factors.includes("wind") && stormHour.factors.includes("drift") && stormHour.factors.includes("snow"));
  const noon = hours.find((h) => h.time === "2026-12-14T11:00:00.000Z")!; // 12:00 Oslo
  assert.equal(noon.light, "day");
  assert.equal(noon.level, 0);
  const night = hours.find((h) => h.time === "2026-12-14T22:00:00.000Z")!;
  assert.equal(night.light, "night");
  assert.equal(night.level, 1);
  assert.deepEqual(night.factors, ["dark"]);
  const ignore = c.scoreHours(c.mergeHours([f], AT), START, { state: "open" }, "ignore");
  assert.equal(ignore.find((h) => h.time === night.time)!.level, 0);
});

test("merges points: the worst wind and snow, the coldest temperature", () => {
  const low = met.parseComplete(fixture(START, () => ({ wind: 3, temp: -2, mm: 0 }), 700), AT.lat, AT.lon)!;
  const high = met.parseComplete(fixture(START, () => ({ wind: 11, temp: -9, mm: 0.6 }), 1300), AT.lat, AT.lon)!;
  const [h] = c.mergeHours([low, high], AT);
  assert.equal(h.windMs, 11);
  assert.equal(h.tempC, -9);
  assert.equal(h.snowMm, 0.6);
});

test("picks departure windows in daylight and avoids the storm", () => {
  const f = met.parseComplete(fixture(START, storm), AT.lat, AT.lon)!;
  const hours = c.scoreHours(c.mergeHours([f], AT), START, { state: "open" }, "preferred");
  const o = { now: START, leaveAfter: START, leaveBefore: new Date(START.getTime() + 48 * HOUR), minutesToPass: 60, minutesOver: 45, daylight: "preferred" as const };
  const best = c.pickDepartures(hours, o);
  assert.equal(best.length, 3);
  const good = best.filter((p) => p.level === 0);
  assert.equal(good.length, 1, "one calm daylight window: Monday. Tuesday's daylight is in the storm");
  assert.equal(good[0].leaveFrom, "2026-12-14T08:00:00.000Z");
  for (const p of good) {
    assert.equal(p.worst.light, "day");
    assert.ok(Date.parse(p.leaveFrom) <= Date.parse(p.leave) && Date.parse(p.leave) <= Date.parse(p.leaveTo));
    for (const t of [Date.parse(p.leaveFrom), Date.parse(p.leaveTo)].map((x) => x - START.getTime() + HOUR)) assert.ok(t < 30 * HOUR || t >= 40 * HOUR, "not into the storm");
  }
  assert.ok(best.every((p, i) => best.slice(0, i).every((b) => b.leaveTo < p.leaveFrom || b.leaveFrom > p.leaveTo)), "windows don't overlap");
  assert.equal(Date.parse(best[0].onTopFrom) - Date.parse(best[0].leave), HOUR);
  const avoid = c.avoidWindows(hours, o);
  assert.ok(avoid.some((a) => a.from === new Date(START.getTime() + 30 * HOUR).toISOString() && a.to === new Date(START.getTime() + 40 * HOUR).toISOString()));
  assert.match(avoid[0].reason, /drifting snow/);
});

test("a closed pass blocks Statens vegvesen's window, and winter closure blocks all", () => {
  const f = met.parseComplete(fixture(START, () => ({ wind: 3, temp: -5, mm: 0 })), AT.lat, AT.lon)!;
  const merged = c.mergeHours([f], AT);
  const closed = c.scoreHours(merged, START, { state: "closed", forecast: { hours: 6, closureRiskPercent: 80 } }, "ignore");
  assert.equal(closed[2].level, 2);
  assert.ok(closed[2].factors.includes("closed"));
  assert.equal(closed[10].level, 0, "after the 6-hour window the forecast decides");
  const winter = c.scoreHours(merged, START, { state: "winter_closed" }, "ignore");
  assert.ok(winter.every((h) => h.level === 2));
});

test("daylight required leaves out crossings in the dark", () => {
  const f = met.parseComplete(fixture(START, () => ({ wind: 3, temp: -5, mm: 0 })), AT.lat, AT.lon)!;
  const hours = c.scoreHours(c.mergeHours([f], AT), START, { state: "open" }, "required");
  const o = { now: START, leaveAfter: new Date("2026-12-14T16:00:00Z"), leaveBefore: new Date("2026-12-14T22:00:00Z"), minutesToPass: 0, minutesOver: 45, daylight: "required" as const };
  assert.equal(c.pickDepartures(hours, o).length, 0);
});

test("outlook covers the week, less sure further out, and the cursor reports changes", () => {
  const f = met.parseComplete(fixture(START, storm), AT.lat, AT.lon)!;
  const days = c.outlook([f], START);
  assert.ok(days.length >= 7);
  assert.equal(days[0].confidence, "high");
  assert.equal(days[days.length - 1].confidence, "low");
  assert.ok(days[1].snowMm > 10 && /heavy snow/.test(days[1].summary));
  const cursor = c.encodeSeen("strynefjellet", START, days);
  const seen = c.decodeSeen(cursor)!;
  const calmer = days.map((d) => ({ ...d, best: 0 as const, snowMm: 0 }));
  const lines = c.changesSince({ ...seen, d: seen.d.map(([date]) => [date, 2, 20, 18]) }, "strynefjellet", calmer, undefined, c.fmtOsloDay, c.fmtOsloTime);
  assert.ok(lines.some((l) => /better than at your last check/.test(l)));
  assert.equal(c.decodeSeen("nonsense"), null);
});

test("crossing_window answers with chat text first, in Oslo time, with credits", async () => {
  met.clearMetCache();
  const now = new Date();
  const hourStart = new Date(Math.floor(now.getTime() / HOUR) * HOUR);
  const calls: string[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push(url);
    assert.match(String((init.headers as Record<string, string>)["user-agent"]), /^vegmcp\//);
    return new Response(JSON.stringify(fixture(hourStart, () => ({ wind: 5, temp: -4, mm: 0 }))), { status: 200, headers: { expires: new Date(Date.now() + HOUR).toUTCString() } });
  }) as typeof fetch;
  const r = await q.crossingWindow({ pass: "Hardangervidda", daylight: "ignore" }, undefined, fetcher);
  assert.equal(r.pass.id, "hardangervidda");
  assert.ok(calls.length >= 1 && calls.every((u) => /lat=\d+\.\d{1,3}&lon=\d+\.\d{1,3}$/.test(u)), "at most 3 decimals");
  assert.ok(r.best.length >= 1);
  assert.equal(r.best[0].level, 0);
  assert.ok(r.hours.length >= 40 && r.hours.length <= 49);
  assert.deepEqual(r.alternatives.map((a) => a.id).sort(), ["filefjell", "haukelifjell", "hemsedalsfjellet"]);
  assert.match(r.text, /^Hardangervidda \(Rv7\):/);
  assert.match(r.text, /Best times to leave \(Oslo time/);
  assert.match(r.text, /MET Norway \(CC BY 4\.0\)/);
  assert.match(r.text, /Statens vegvesen \(NLOD\)/);
  assert.match(r.text, /call 175/);
  const content = toolContent("crossing_window", r);
  assert.equal(content.length, 2);
  assert.equal(content[0].text, r.text);
  assert.equal(toolContent("pass_changes", { a: 1 }).length, 1);
  const again = await q.crossingWindow({ pass: "Hardangervidda", daylight: "ignore", since: r.cursor }, undefined, fetcher);
  assert.ok(again.changes?.length);
  assert.equal(calls.length, r.weatherPoints.length, "the second call is served from the cache until Expires");
  await assert.rejects(q.crossingWindow({ pass: "Nowhere" }, undefined, fetcher), /Unknown pass/);
});

test("crossing_window says so when MET doesn't answer", async () => {
  met.clearMetCache();
  const fetcher = (async () => new Response("", { status: 503 })) as unknown as typeof fetch;
  const r = await q.crossingWindow({ pass: "strynefjellet" }, undefined, fetcher);
  assert.equal(r.weatherAvailable, false);
  assert.equal(r.best.length, 0);
  assert.match(r.text, /could not be read just now/);
});
