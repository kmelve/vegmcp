import { test } from "node:test";
import assert from "node:assert/strict";

const w = await import("../web/src/lib/weather");
const sc = await import("../web/src/lib/scene");
const b = await import("../web/src/lib/board");
const roads = await import("../web/src/content/roads");

const forecast = (symbol: string, extra: Record<string, number> = {}) => ({
  properties: {
    timeseries: [
      { time: "2026-12-11T09:00:00Z", data: { instant: { details: { air_temperature: -4.3, wind_speed: 7.8 } }, next_1_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: extra.mm ?? 0.4 } } } },
      { time: "2026-12-11T10:00:00Z", data: { instant: { details: { air_temperature: -5, wind_speed: 9 } }, next_1_hours: { summary: { symbol_code: "heavysnow" }, details: { precipitation_amount: 3 } } } },
    ],
  },
});

test("parseForecast reads the hour that has started", () => {
  const now = Date.parse("2026-12-11T09:30:00Z");
  const got = w.parseForecast(forecast("lightsnow"), now);
  assert.deepEqual(got, { sky: "snow", dark: false, thunder: false, tempC: -4.3, windMs: 7.8, precipMm: 0.4, symbol: "lightsnow", at: "2026-12-11T09:00:00Z" });
  assert.equal(w.parseForecast(forecast("lightsnow"), Date.parse("2026-12-11T10:05:00Z"))?.symbol, "heavysnow");
  assert.equal(w.parseForecast({}), null);
  assert.equal(w.parseForecast({ properties: { timeseries: [{ time: "x", data: {} }] } }), null);
});

test("skyOf sorts MET symbols", () => {
  assert.equal(w.skyOf("clearsky_night"), "clear");
  assert.equal(w.skyOf("fair_day"), "clear");
  assert.equal(w.skyOf("partlycloudy_polartwilight"), "cloudy");
  assert.equal(w.skyOf("lightrainshowersandthunder_day"), "rain");
  assert.equal(w.skyOf("heavysleet"), "sleet");
  assert.equal(w.skyOf("fog"), "fog");
});

test("loadWeather sends MET's headers, rounds the point, caches until Expires", async () => {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fake = (async (url: string, init: { headers: Record<string, string> }) => {
    calls.push({ url, headers: init.headers });
    return new Response(JSON.stringify(forecast("snow")), { status: 200, headers: { expires: new Date(Date.now() + 30 * 60_000).toUTCString(), "last-modified": "Thu, 11 Dec 2026 09:00:00 GMT" } });
  }) as unknown as typeof fetch;
  const a = await w.loadWeather(59.81234, 7.19876, fake);
  const again = await w.loadWeather(59.81234, 7.19876, fake);
  assert.equal(a?.sky, "snow");
  assert.equal(again?.sky, "snow");
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /lat=59\.81&lon=7\.20$/);
  assert.match(calls[0].headers["user-agent"], /vegmcp\.no/);
  assert.equal(await w.loadWeather(40, 7, fake), null, "outside Norway: no call");
  assert.equal(calls.length, 1);
  const down = (async () => { throw new Error("timeout"); }) as unknown as typeof fetch;
  assert.equal(await w.loadWeather(61.1, 8.1, down), null);
});

test("sceneFor: status drives the road, weather the sky", () => {
  const snow = w.parseForecast(forecast("heavysnow", { mm: 3 }), Date.parse("2026-12-11T09:30:00Z"));
  const closed = sc.sceneFor("pass", "closed", snow, 12);
  assert.equal(closed.traffic, "stopped");
  assert.equal(closed.barrier, true);
  assert.equal(closed.precip, "snow");
  assert.equal(closed.intensity, 1);
  assert.equal(closed.clouds, 2);
  assert.equal(closed.lamp, null);
  const winter = sc.sceneFor("pass", "winter_closed", null, 1);
  assert.deepEqual([winter.traffic, winter.barrier, winter.roadBuried, winter.snowyGround, winter.precip], ["none", true, true, true, "none"]);
  const convoy = sc.sceneFor("pass", "convoy", null, 2);
  assert.equal(convoy.traffic, "convoy");
  assert.equal(convoy.barrier, false);
  const clear = { sky: "clear", dark: true, thunder: false, tempC: 6, windMs: 2, precipMm: 0, symbol: "clearsky_night", at: "" } as const;
  const summer = sc.sceneFor("tunnel", "open", clear, 7);
  assert.deepEqual([summer.traffic, summer.snowyGround, summer.lamp, summer.dark, summer.clouds], ["flowing", false, "moon", true, 0]);
  assert.equal(sc.sceneFor("pass", "caution", null, 3).warning, true);
  assert.equal(sc.sceneFor("pass", "mystery", null, 3).traffic, "none");
});

test("sceneFor: a lorry drives, queues or waits in a lay-by, with chains on a snowy pass", () => {
  const clear = { sky: "clear", dark: false, thunder: false, tempC: 12, windMs: 2, precipMm: 0, symbol: "clearsky_day", at: "" } as const;
  const winter = sc.sceneFor("pass", "open", null, 1);
  assert.deepEqual([winter.truck, winter.chains], ["drive", true]);
  const summer = sc.sceneFor("pass", "open", clear, 7);
  assert.deepEqual([summer.truck, summer.chains], ["drive", false]);
  assert.equal(sc.sceneFor("pass", "convoy", null, 2).truck, "drive");
  assert.equal(sc.sceneFor("pass", "closed", null, 2).truck, "queue");
  // Closed to heavy vehicles while open to cars: the lorry waits by the road.
  const heavyClosed = sc.sceneFor("pass", "open", null, 2, null, "Stengt");
  assert.deepEqual([heavyClosed.traffic, heavyClosed.truck, heavyClosed.chains], ["flowing", "wait", true]);
  assert.equal(sc.sceneFor("pass", "open", null, 2, null, "Kolonnekjøring").truck, "drive");
  // No lorry on a road nobody drives, or at a light that lets cars through in turns.
  assert.deepEqual([sc.sceneFor("pass", "winter_closed", null, 1).truck, sc.sceneFor("pass", "winter_closed", null, 1).chains], ["none", false]);
  assert.equal(sc.sceneFor("pass", "intermittent_closures", null, 12).truck, "none");
  // Chains are for passes: a tunnel's lorry drives without them.
  assert.deepEqual([sc.sceneFor("tunnel", "open", null, 1).truck, sc.sceneFor("tunnel", "open", null, 1).chains], ["drive", false]);
});

test("parseItem finds the pass or tunnel and its coordinates", () => {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, result: { structuredContent: { passes: [
    { name: "Sognefjellet (Fv55)", road: "Fv55", state: "winter_closed", lat: 61.56, lon: 7.99 },
    { name: "Haukelifjell", road: "E134", state: "open", lat: 59.81, lon: 7.2 },
  ] } } });
  assert.deepEqual(b.parseItem(body, "pass", "Haukelifjell", "E134"), { state: "open", lat: 59.81, lon: 7.2 });
  assert.deepEqual(b.parseItem(body, "pass", "Sognefjellet", "Fv55"), { state: "winter_closed", lat: 61.56, lon: 7.99 });
  assert.equal(b.parseItem(body, "pass", "Valdresflye", "Fv51"), null);
  const t = JSON.stringify({ result: { structuredContent: { tunnels: [{ name: "Oslofjordtunnelen", road: "E134", state: "closed" }] } } });
  assert.deepEqual(b.parseItem(t, "tunnel", "Oslofjordtunnelen", "E134"), { state: "closed", lat: undefined, lon: undefined });
});

test("the weather line reads naturally in both languages", () => {
  const snow = w.parseForecast(forecast("lightsnowshowers_day"), Date.parse("2026-12-11T09:30:00Z"))!;
  assert.equal(roads.roadCopy.nb.weather("Haukelifjell", snow), "Været ved Haukelifjell neste time: lett snøbyger, −4 °C, vind 8 m/s.");
  assert.equal(roads.roadCopy.en.weather("Haukelifjell", snow), "Weather at Haukelifjell for the next hour: light snow showers, −4 °C, wind 8 m/s.");
});

test("sceneFor: a pass that closes in periods lets cars through at a light", () => {
  const s = sc.sceneFor("pass", "intermittent_closures", null, 12);
  assert.equal(s.traffic, "periodic");
  assert.equal(s.barrier, true);
  assert.equal(sc.sceneFor("pass", "closed", null, 12).traffic, "stopped");
});

test("sunElevation and the light follow the sun at the place", async () => {
  const sun = await import("../web/src/lib/sun");
  // Oslo on December 11: the sun peaks a little above 6° around 11:17 UTC.
  const noon = sun.sunElevation(59.91, 10.75, new Date("2026-12-11T11:17:00Z"));
  assert.ok(noon > 5.5 && noon < 7.5, `Oslo noon ${noon}`);
  assert.ok(sun.sunElevation(59.91, 10.75, new Date("2026-12-11T21:00:00Z")) < -30);
  // Midsummer noon in Oslo: about 53°.
  const june = sun.sunElevation(59.91, 10.75, new Date("2026-06-21T11:20:00Z"));
  assert.ok(june > 52 && june < 54.5, `June ${june}`);
  // Tromsø in polar night: twilight at noon, never day.
  const tromso = sun.sunElevation(69.65, 18.96, new Date("2026-12-11T10:45:00Z"));
  assert.equal(sun.lightOf(tromso), "twilight");
  assert.equal(sun.lightOf(10), "day");
  assert.equal(sun.lightOf(-3), "twilight");
  assert.equal(sun.lightOf(-10), "night");
  const clear = { sky: "clear", dark: false, thunder: false, tempC: -2, windMs: 2, precipMm: 0, symbol: "clearsky_day", at: "" } as const;
  assert.deepEqual(pick(sc.sceneFor("pass", "open", clear, 12, 5)), ["day", false, "sun"]);
  assert.deepEqual(pick(sc.sceneFor("pass", "open", clear, 12, -3)), ["twilight", false, null]);
  assert.deepEqual(pick(sc.sceneFor("pass", "open", clear, 12, -20)), ["night", true, "moon"]);
  // Without the sun's height, MET's night symbol decides.
  assert.equal(sc.sceneFor("pass", "open", { ...clear, dark: true, symbol: "clearsky_night" }, 12).light, "night");
  assert.equal(sc.sceneFor("pass", "open", { ...clear, thunder: true }, 7).thunder, true);
});
const pick = (s: { light: string; dark: boolean; lamp: string | null }) => [s.light, s.dark, s.lamp];
