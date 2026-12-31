// Why a pass closed and how long it took (agent/lib/closures.ts), on the messages Statens vegvesen
// had on Hardangervidda and Haukelifjell in December 2026, and what the pass page says of it in each
// language (web/src/content/closures.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { causeFields, causeOf, closureRecord, closuresFrom, nowFrom, reopening, type LogEvent } from "../agent/lib/closures";
import { causeList, closuresCopy, lengthText, whenText } from "../web/src/content/closures";

const oslo = (s: string) => new Date(`2026-12-${s}:00+01:00`).toISOString();
const change = (at: string, toState: string, text: string | null = null, fromState = "open"): LogEvent => ({ at: oslo(at), event: "status_changed", fromState, toState, text });
const seen = (at: string, toState = "open", text: string | null = null): LogEvent => ({ at: oslo(at), event: "first_seen", fromState: null, toState, text });

const STORM = "Stengt. Uvær.|Kolonnekjøring, gjelder for totalvekt større enn 7,5 tonn.|Veg stengt, gjelder for totalvekt mindre eller lik 7,5 tonn. Stedvis glatte partier Glatt veg - værrelatert.";
const HARDANGERVIDDA: [string, string, string, string][] = [
  ["14T20:52", "14T21:37", "Stengt. Berging av vogntog pågår. Trafikkulykke, vegen er stengt.", "accident"],
  ["15T03:37", "15T06:07", "Stengt. Stanset kjøretøy, vegen er stengt.", "vehicle"],
  ["15T06:37", "15T07:52", "Stengt. Glatt veg - værrelatert.|Bruk kjetting, gjelder for totalvekt større enn 7,5 tonn. Stanset kjøretøy, vegen er stengt.", "vehicle"],
  ["19T12:07", "19T18:52", "Stengt. Berging av kjøretøy, vegen er stengt.", "vehicle"],
  ["27T16:07", "27T16:37", "Stengt. Stanset kjøretøy, vegen er stengt. Stedvis glatte partier Glatt veg - værrelatert.", "vehicle"],
  ["28T06:22", "29T10:22", STORM, "weather"],
  ["30T13:37", "30T13:52", "Stengt. Berging av kjøretøy, vegen er stengt.", "vehicle"],
];
const log = (rows = HARDANGERVIDDA): LogEvent[] => [seen("11T09:22"), ...rows.flatMap(([from, to, text]) => [change(from, "closed", text), change(to, "open", "Åpen.", "closed")])];

test("causeOf reads the cause of every logged closure on Hardangervidda", () => {
  for (const [, , text, cause] of HARDANGERVIDDA) assert.equal(causeOf(text).cause, cause, text);
  assert.deepEqual(causeOf(HARDANGERVIDDA[0][2]), { cause: "accident", others: ["vehicle"] });
  assert.deepEqual(causeOf(HARDANGERVIDDA[2][2]), { cause: "vehicle", others: ["weather"] });
  assert.deepEqual(causeOf(STORM), { cause: "weather", others: [] });
});

test("the clause that says the road is closed wins, and the other causes are kept", () => {
  assert.deepEqual(causeOf("Stengt. Uvær.|Fare for kolonne. Berging av kjøretøy, vegen er stengt. Vegarbeid.|Manuell dirigering."), { cause: "vehicle", others: ["weather", "roadworks"] });
  assert.deepEqual(causeOf("Stengt. Trafikkulykke, vegen er stengt. Vegarbeid.|Manuell dirigering."), { cause: "accident", others: ["roadworks"] });
});

test("without such a clause the first cause named wins, side notes last", () => {
  assert.deepEqual(causeOf("Stengt. Stedvis glatte partier. Berging av kjøretøy."), { cause: "vehicle", others: ["weather"] });
  assert.equal(causeOf("Stengt. Fokkskavler og snøfokk.").cause, "weather");
  assert.equal(causeOf("Stengt på grunn av uvær. Ny vurdering kl. 14:00.").cause, "weather");
  assert.equal(causeOf("Stengt. Snøras over vegen.").cause, "slide");
  assert.equal(causeOf("Stengt. Fare for skred.").cause, "slide");
  assert.equal(causeOf("Stengt. Vegarbeid.").cause, "roadworks");
  assert.equal(causeOf("Nattestengt.").cause, "planned");
  assert.equal(causeOf("Stengt. Brann i bygning, vegen er stengt.").cause, "other");
});

test("no cause in the text is unknown, never a guess", () => {
  for (const text of [null, undefined, "", "Stengt.", "Vegen er stengt.", "Stengt. Vær forsiktig.", "Stengt. Kolonnekjøring, vegen er stengt for andre."]) {
    assert.deepEqual(causeOf(text), { cause: "unknown", others: [] }, String(text));
  }
});

test("reopening gives their line unchanged, or null", () => {
  assert.equal(reopening("Stengt. Åpnes for fri ferdsel kl 18.00"), "Åpnes for fri ferdsel kl 18.00");
  assert.equal(reopening("Stengt. Uvær.|Kolonne for personbiler innføres fra klokken 10:00."), "Kolonne for personbiler innføres fra klokken 10:00.");
  assert.equal(reopening("Stengt på grunn av uvær. Ny vurdering kl. 14:00."), "Ny vurdering kl. 14:00.");
  assert.equal(reopening("Stengt. Åpningstider|Mandag – fredag: 06:00-09:00"), null);
  for (const [, , text] of HARDANGERVIDDA) assert.equal(reopening(text), null, text);
  assert.equal(reopening("Åpen."), null);
  assert.equal(reopening(null), null);
});

test("closuresFrom pairs each closure with the change out of it, in any order of events", () => {
  const list = closuresFrom(log().reverse());
  assert.deepEqual(list.map((c) => c.minutes), [45, 150, 75, 405, 30, 1680, 15]);
  assert.deepEqual(list.map((c) => c.cause), HARDANGERVIDDA.map((r) => r[3]));
  assert.ok(list.every((c) => c.startKnown && !c.inLogGap && c.to));
  assert.deepEqual(closuresFrom([]), []);
});

test("closureRecord counts and measures, per cause and in all", () => {
  const r = closureRecord(closuresFrom(log()));
  assert.equal(r.total, 7);
  assert.deepEqual(r.byCause, [
    { cause: "vehicle", count: 5, lengths: { n: 5, min: 15, median: 75, max: 405 } },
    { cause: "accident", count: 1, lengths: { n: 1, min: 45, median: 45, max: 45 } },
    { cause: "weather", count: 1, lengths: { n: 1, min: 1680, median: 1680, max: 1680 } },
  ]);
  assert.deepEqual(r.lengths, { n: 7, min: 15, median: 75, max: 1680 });
  assert.deepEqual(r.within, { h1: 3, h3: 5, h6: 5 });
  assert.deepEqual(closureRecord([]), { total: 0, byCause: [], lengths: null, within: { h1: 0, h3: 0, h6: 0 } });
});

test("a closure still going has no end and no length", () => {
  const [c] = closuresFrom([seen("11T09:22"), change("30T13:37", "closed", "Stengt. Uvær.")]);
  assert.equal(c.to, null);
  assert.equal(c.minutes, null);
  assert.equal(closureRecord([c]).lengths, null);
});

test("a message during the closure that names the cause fills in an unknown one, and only that", () => {
  const edit = (at: string, text: string): LogEvent => ({ at: oslo(at), event: "messages_changed", fromState: "closed", toState: "closed", text });
  const [c] = closuresFrom([change("20T10:00", "closed", "Stengt."), edit("20T10:15", "Stengt. Trafikkulykke, vegen er stengt."), edit("20T10:30", "Stengt. Uvær."), change("20T11:00", "convoy", null, "closed")]);
  assert.equal(c.cause, "accident");
  assert.equal(c.text, "Stengt. Trafikkulykke, vegen er stengt.");
  assert.equal(c.minutes, 60);
});

test("winter closures are left out, and an end we never saw gives no length", () => {
  assert.deepEqual(closuresFrom([seen("11T09:22", "winter_closed", "Vinterstengt."), change("12T09:22", "open", null, "winter_closed")]), []);
  const [winter] = closuresFrom([change("12T09:22", "closed", "Stengt. Uvær."), change("13T09:22", "winter_closed", null, "closed")]);
  assert.equal(winter.minutes, null);
  const [first] = closuresFrom([seen("11T09:22", "closed", "Stengt. Uvær."), change("11T10:22", "open", null, "closed")]);
  assert.equal(first.startKnown, false);
  assert.equal(first.minutes, null, "it was closed before our log saw it");
  const [gone] = closuresFrom([change("12T09:22", "closed"), { at: oslo("12T10:22"), event: "gone", fromState: "closed", toState: "unknown", text: null }]);
  assert.equal(gone.minutes, null);
});

test("a closure over the gap in the log is counted but not measured", () => {
  const list = closuresFrom(log([["23T19:52", "24T18:22", "Stengt. Uvær.", "weather"], ["25T10:00", "25T11:00", "Stengt. Uvær.", "weather"]]));
  assert.deepEqual(list.map((c) => c.inLogGap), [true, false]);
  const r = closureRecord(list);
  assert.equal(r.total, 2);
  assert.deepEqual(r.lengths, { n: 1, min: 60, median: 60, max: 60 });
  assert.equal(closuresFrom(log([["23T18:00", "23T19:00", "Stengt.", "unknown"]]))[0].inLogGap, false);
  // The first run after the gap gave everything its own time, so that closure may have begun hours earlier.
  const caughtUp = closuresFrom([change("24T18:22", "closed", "Stengt. Uvær."), change("24T19:00", "open", null, "closed")]);
  assert.equal(caughtUp[0].inLogGap, true);
  assert.equal(closureRecord(caughtUp).lengths, null);
  assert.equal(closuresFrom([change("24T18:50", "closed"), change("24T19:20", "open", null, "closed")])[0].inLogGap, false);
});

test("a place before «vegen er stengt» isn't a cause when the text names one, and definite forms and nynorsk count", () => {
  assert.equal(causeOf("Mellom Haugastøl og Sysendammen: Vegen er stengt. Uvær.").cause, "weather");
  assert.equal(causeOf("Stengt. Uvær.|Haukelifjell, vegen er stengt.").cause, "weather");
  assert.equal(causeOf("Stengt på grunn av rasfaren.").cause, "slide");
  assert.equal(causeOf("Stengt grunna uvêr.").cause, "weather");
});

test("nowFrom reads the newest run of the status, and never an older message", () => {
  const base = [...log(), change("31T12:00", "closed", "Stengt. Berging av kjøretøy, vegen er stengt."), { at: oslo("31T12:30"), event: "messages_changed" as const, fromState: "closed", toState: "closed", text: "Stengt. Ny vurdering kl. 14:00." }];
  const now = nowFrom(base, "closed");
  assert.equal(now.since, oslo("31T12:00"));
  assert.equal(now.cause, "vehicle");
  assert.equal(now.reopening, "Ny vurdering kl. 14:00.");
  assert.equal(now.textAt, oslo("31T12:30"));
  const bare = nowFrom([...log(), change("31T12:00", "closed")], "closed");
  assert.deepEqual([bare.logged, bare.cause, bare.reopening], [true, "unknown", null]);
  assert.equal(nowFrom(log(), "closed").logged, false, "live says closed, our log still says open");
});

test("causeFields only for closed, convoy and closed at times, from the messages behind that status", () => {
  assert.deepEqual(causeFields({ state: "open", messages: [{ text: "Åpen. Uvær." }] }), {});
  assert.deepEqual(causeFields({ state: "closed", messages: [{ text: "Stengt." }] }), { cause: "unknown" });
  assert.deepEqual(causeFields({ state: "convoy", messages: [{ text: "Kolonnekjøring på grunn av snøfokk." }] }), { cause: "weather" });
  assert.deepEqual(
    causeFields({ state: "closed", messages: [{ effect: "closed", text: "Vegen er stengt på grunn av sterk vind. Ny vurdering kl. 12:00." }, { effect: "roadworks", text: "Vegarbeid." }] }),
    { cause: "weather", reopening: "Ny vurdering kl. 12:00." },
  );
});

test("the page's words: lengths, times and lists in each language", () => {
  assert.equal(lengthText(405, "nb"), "6 t 45 min");
  assert.equal(lengthText(1680, "en"), "28 h");
  assert.equal(lengthText(0, "en"), "0 min");
  const now = new Date(oslo("30T20:00"));
  assert.equal(whenText(oslo("30T13:37"), "nb", now), "kl. 13:37");
  assert.equal(whenText(oslo("28T06:22"), "nb", now), "28. desember kl. 06:22");
  assert.equal(whenText(oslo("28T06:22"), "en", now), "28 December, 06:22");
  assert.equal(causeList(["weather", "roadworks"], "nb"), "uvær eller glatt veg, og vegarbeid");
  const r = closureRecord(closuresFrom(log()));
  assert.equal(closuresCopy.en.range(r.byCause[0].lengths!), "from 15 min to 6 h 45 min, median 1 h 15 min");
  assert.equal(closuresCopy.nb.within(r), "Av 7 med kjent lengde varte 3 høyst 1 time, 5 høyst 3 timer og 5 høyst 6 timer.");
  assert.equal(closuresCopy.en.none("11 December", true, false), "Our log began on 11 December and has no closures here.");
  for (const lang of ["nb", "en", "pl", "lt"] as const) {
    const k = closuresCopy[lang];
    assert.match(k.source, /Statens vegvesen.*NLOD.*vegmcp.*15/s, lang);
    assert.match(k.source, /https:\/\/www\.vegvesen\.no\/trafikk\//, lang);
    assert.doesNotMatch(JSON.stringify(k), /usually|vanligvis|zwykle|paprastai/i, lang);
  }
});
