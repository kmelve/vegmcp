// The answer at the top of pass and tunnel pages (web/src/content/answer.ts), state by state.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerText, historySummary, keptText, type AnswerInput } from "../web/src/content/answer";
import { LANGS } from "../web/src/content/langs";

const now = Date.parse("2026-12-31T22:24:00Z"); // 23:24 in Oslo
const base: AnswerInput = { kind: "pass", name: "Haukelifjell", road: "E134", state: "caution", readAt: "2026-12-31T22:22:00Z", now, risk: { hours: 6, closure: 3, convoy: 20 } };
const nb = (over: Partial<AnswerInput> = {}, dated = false) => answerText("nb", { ...base, ...over }, dated);
const en = (over: Partial<AnswerInput> = {}, dated = false) => answerText("en", { ...base, ...over }, dated);

test("the whole answer, with status, risk and when it was checked", () => {
  assert.equal(nb(), "Haukelifjell (E134) er åpen, med varsel. Statens vegvesen anslår 3 % sjanse for stenging og 20 % for kolonnekjøring de neste 6 timene. Sjekket kl. 23:22 i dag.");
  assert.equal(en(), "Haukelifjell (E134) is open, with a warning. Statens vegvesen puts the chance of closure at 3% and of convoy driving at 20% over the next 6 hours. Checked at 23:22 today.");
});

test("each state in plain words, with no risk of closing for a pass that is closed", () => {
  const first = (s: string, f = nb) => f({ state: s, risk: null });
  assert.match(first("open"), /^Haukelifjell \(E134\) er åpen\. Sjekket/);
  assert.match(first("convoy"), /^Det er kolonnekjøring over Haukelifjell \(E134\)\./);
  assert.match(first("intermittent_closures"), /er stengt i perioder\./);
  assert.match(first("closed", en), /^Haukelifjell \(E134\) is closed\. Checked/);
  assert.match(first("winter_closed", en), /is closed for the winter\. Checked/);
  assert.match(nb({ kind: "tunnel", name: "Lærdalstunnelen", road: "E16", state: "convoy", risk: null }), /gjennom Lærdalstunnelen/);
  for (const s of ["closed", "winter_closed"]) assert.doesNotMatch(nb({ state: s }), /anslår/, s);
  assert.doesNotMatch(nb({ state: "convoy" }), /for kolonnekjøring/, "it is convoy driving already");
  assert.match(nb({ risk: { hours: 6, convoy: 20 } }), /anslår 20 % sjanse for kolonnekjøring de neste/);
});

test("unknown, or a state we have no words for, is never open, and says where to check", () => {
  for (const l of LANGS) for (const state of ["unknown", "something_new", "toString"]) {
    const a = answerText(l, { ...base, state });
    assert.match(a, /\[vegvesen\.no\/trafikk\]\(https:\/\/www\.vegvesen\.no\/trafikk\/\)/);
    assert.match(a, /175/);
    assert.doesNotMatch(a, /\d %|\d%/);
  }
  assert.match(nb({ state: "unknown" }), /^Vi vet ikke om/);
});

test("an old status is told in the past tense with its own time, and no risk", () => {
  const a = nb({ state: "open", readAt: "2026-12-31T13:05:00Z" });
  assert.equal(a, "Sist kjent status for Haukelifjell (E134), kl. 14:05 i dag, var åpen. Vi har ikke fått nyere data fra Statens vegvesen. Sjekk [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) eller ring 175 før du kjører.");
  assert.match(en({ state: "open", readAt: "2026-12-29T13:05:00Z" }), /, at 14:05 on 29 December 2026, was open\./);
  assert.doesNotMatch(nb({ state: "open", readAt: "not a time" }).slice(0, 5), /Hauke/, "a time we can't read is not a fresh one");
});

test("a planned closure is in the answer, unless it has started or the pass is closed", () => {
  const next = { effect: "closed", from: "2027-01-01T17:00:00Z", until: "2027-01-02T05:00:00Z" };
  assert.match(nb({ state: "open", next }), /er åpen\. Stenger kl\. 18:00 i morgen/);
  assert.doesNotMatch(nb({ state: "closed", next }), /Stenger/);
  assert.doesNotMatch(nb({ next: { ...next, from: "2026-12-31T20:00:00Z" } }), /Stenger/);
});

test("the description's times have dates, since search engines keep it for days", () => {
  const next = { effect: "closed", from: "2027-01-01T17:00:00Z" };
  for (const l of LANGS) {
    const a = answerText(l, { ...base, next }, true);
    assert.match(a, /2026/, l);
    assert.doesNotMatch(a, /i dag|i morgen|today|tomorrow|dziś|jutro|šiandien|rytoj/, l);
  }
});

test("every language has every state, fresh and old", () => {
  for (const l of LANGS) for (const kind of ["pass", "tunnel"] as const) for (const state of ["open", "caution", "convoy", "intermittent_closures", "closed", "winter_closed", "unknown"]) {
    const fresh = answerText(l, { ...base, kind, state });
    const old = answerText(l, { ...base, kind, state, readAt: "2026-12-30T01:00:00Z" });
    for (const a of [fresh, old]) assert.ok(a.includes("Haukelifjell (E134)") && !/undefined|NaN|Invalid/.test(a), `${l} ${state}: ${a}`);
    if (state !== "unknown") assert.notEqual(fresh, old);
  }
  for (const l of LANGS) for (const p of ["crossing", "heavy"] as const) assert.match(keptText(l, p, "2026-12-31T20:00:00Z", now), /21:00/);
});

test("the folded history says how many changes it holds, in each language's plural", () => {
  assert.equal(historySummary("nb", 1), "Vis den ene endringen");
  assert.equal(historySummary("en", 23), "Show 23 changes");
  assert.deepEqual([1, 3, 5, 12, 22].map((n) => historySummary("pl", n)), ["Pokaż 1 zmianę", "Pokaż 3 zmiany", "Pokaż 5 zmian", "Pokaż 12 zmian", "Pokaż 22 zmiany"]);
  assert.deepEqual([1, 3, 10, 11, 21].map((n) => historySummary("lt", n)), ["Rodyti 1 pakeitimą", "Rodyti 3 pakeitimus", "Rodyti 10 pakeitimų", "Rodyti 11 pakeitimų", "Rodyti 21 pakeitimą"]);
});
