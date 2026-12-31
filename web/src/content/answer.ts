// The answer at the top of a pass or tunnel page: is it open, how likely is that to change, and
// when was it checked. One sentence each, from the data on the page, in every language. Pure, so
// test/answer.test.ts can hold every state to its words. The time is always the data's own.
import { LOCALE, type Lang } from "./langs";
import { nextClosureText } from "./roads";

/** Past this without a new read, a status is only the last one we know: said in the past tense. */
export const ANSWER_STALE_MS = 35 * 60_000;
export const isStale = (readAt: string, now: number) => !(now - Date.parse(readAt) <= ANSWER_STALE_MS);

export interface AnswerInput {
  kind: "pass" | "tunnel";
  name: string;
  road: string;
  state: string;
  /** When the status was read from Statens vegvesen. */
  readAt: string;
  now: number;
  risk?: { hours: number; closure?: number; convoy?: number } | null;
  next?: { effect: string; from: string; until?: string } | null;
}

type Kind = AnswerInput["kind"];
type State = "open" | "caution" | "convoy" | "intermittent_closures" | "closed" | "winter_closed" | "unknown";
interface Words {
  /** What the status is now, as a whole sentence. */
  now: Record<State, (n: string, k: Kind) => string>;
  /** The status as an adjective, for the last one we know. */
  last: Record<Exclude<State, "unknown">, (k: Kind) => string>;
  stale: (n: string, when: string, state: string) => string;
  risk: (closure: number | undefined, convoy: number | undefined, hours: number) => string;
  checked: (when: string) => string;
  today: (clock: string) => string;
  on: (day: string, clock: string) => string;
  check: string;
}

const MAP = "[vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/)";
const W: Record<Lang, Words> = {
  nb: {
    now: {
      open: (n) => `${n} er åpen.`,
      caution: (n) => `${n} er åpen, med varsel.`,
      convoy: (n, k) => `Det er kolonnekjøring ${k === "pass" ? "over" : "gjennom"} ${n}.`,
      intermittent_closures: (n) => `${n} er stengt i perioder.`,
      closed: (n) => `${n} er stengt.`,
      winter_closed: (n) => `${n} er vinterstengt.`,
      unknown: (n) => `Vi vet ikke om ${n} er åpen eller stengt akkurat nå.`,
    },
    last: { open: () => "åpen", caution: () => "åpen, med varsel", convoy: () => "kolonnekjøring", intermittent_closures: () => "stengt i perioder", closed: () => "stengt", winter_closed: () => "vinterstengt" },
    stale: (n, when, state) => `Sist kjent status for ${n}, ${when}, var ${state}. Vi har ikke fått nyere data fra Statens vegvesen.`,
    risk: (c, v, h) => `Statens vegvesen anslår ${c != null ? `${c} % sjanse for stenging` : ""}${c != null && v != null ? ` og ${v} % for kolonnekjøring` : v != null ? `${v} % sjanse for kolonnekjøring` : ""} de neste ${h} timene.`,
    checked: (when) => `Sjekket ${when}.`,
    today: (clock) => `kl. ${clock} i dag`,
    on: (day, clock) => `${day} kl. ${clock}`,
    check: `Sjekk ${MAP} eller ring 175 før du kjører.`,
  },
  en: {
    now: {
      open: (n) => `${n} is open.`,
      caution: (n) => `${n} is open, with a warning.`,
      convoy: (n, k) => `Convoy driving ${k === "pass" ? "over" : "through"} ${n} now.`,
      intermittent_closures: (n) => `${n} is closed at times.`,
      closed: (n) => `${n} is closed.`,
      winter_closed: (n) => `${n} is closed for the winter.`,
      unknown: (n) => `We don't know whether ${n} is open or closed right now.`,
    },
    last: { open: () => "open", caution: () => "open, with a warning", convoy: () => "convoy driving", intermittent_closures: () => "closed at times", closed: () => "closed", winter_closed: () => "closed for the winter" },
    stale: (n, when, state) => `The last known status for ${n}, at ${when}, was ${state}. We haven't had newer data from Statens vegvesen.`,
    risk: (c, v, h) => `Statens vegvesen puts the chance of ${c != null ? `closure at ${c}%` : ""}${c != null && v != null ? ` and of convoy driving at ${v}%` : v != null ? `convoy driving at ${v}%` : ""} over the next ${h} hours.`,
    checked: (when) => `Checked at ${when}.`,
    today: (clock) => `${clock} today`,
    on: (day, clock) => `${clock} on ${day}`,
    check: `Check ${MAP} or call 175 before you drive.`,
  },
  pl: {
    now: {
      open: (n, k) => `${n}: ${k === "pass" ? "przełęcz jest otwarta" : "tunel jest otwarty"}.`,
      caution: (n, k) => `${n}: ${k === "pass" ? "przełęcz jest otwarta" : "tunel jest otwarty"}, z ostrzeżeniem.`,
      convoy: (n) => `${n}: teraz jazda w konwoju.`,
      intermittent_closures: (n, k) => `${n}: ${k === "pass" ? "przełęcz jest okresowo zamknięta" : "tunel jest okresowo zamknięty"}.`,
      closed: (n, k) => `${n}: ${k === "pass" ? "przełęcz jest zamknięta" : "tunel jest zamknięty"}.`,
      winter_closed: (n, k) => `${n}: ${k === "pass" ? "przełęcz jest zamknięta na zimę" : "tunel jest zamknięty na zimę"}.`,
      unknown: (n, k) => `${n}: nie wiemy, czy ${k === "pass" ? "przełęcz jest teraz otwarta, czy zamknięta" : "tunel jest teraz otwarty, czy zamknięty"}.`,
    },
    last: {
      open: (k) => (k === "pass" ? "przełęcz otwarta" : "tunel otwarty"),
      caution: (k) => `${k === "pass" ? "przełęcz otwarta" : "tunel otwarty"}, z ostrzeżeniem`,
      convoy: () => "jazda w konwoju",
      intermittent_closures: (k) => (k === "pass" ? "przełęcz okresowo zamknięta" : "tunel okresowo zamknięty"),
      closed: (k) => (k === "pass" ? "przełęcz zamknięta" : "tunel zamknięty"),
      winter_closed: (k) => (k === "pass" ? "przełęcz zamknięta na zimę" : "tunel zamknięty na zimę"),
    },
    stale: (n, when, state) => `${n}, ostatni znany stan (${when}): ${state}. Nie mamy nowszych danych od Statens vegvesen.`,
    risk: (c, v, h) => `Statens vegvesen szacuje szansę ${c != null ? `zamknięcia na ${c}%` : ""}${c != null && v != null ? `, a jazdy w konwoju na ${v}%` : v != null ? `jazdy w konwoju na ${v}%` : ""} (najbliższe ${h} godz.).`,
    checked: (when) => `Sprawdzono: ${when}.`,
    today: (clock) => `dziś o ${clock}`,
    on: (day, clock) => `${day} o ${clock}`,
    check: `Przed wyjazdem sprawdź ${MAP} lub zadzwoń pod numer 175.`,
  },
  lt: {
    now: {
      open: (n, k) => `${n}: ${k === "pass" ? "perėja atvira" : "tunelis atviras"}.`,
      caution: (n, k) => `${n}: ${k === "pass" ? "perėja atvira" : "tunelis atviras"}, yra įspėjimas.`,
      convoy: (n) => `${n}: dabar važiuojama kolona.`,
      intermittent_closures: (n, k) => `${n}: ${k === "pass" ? "perėja kartais uždaroma" : "tunelis kartais uždaromas"}.`,
      closed: (n, k) => `${n}: ${k === "pass" ? "perėja uždaryta" : "tunelis uždarytas"}.`,
      winter_closed: (n, k) => `${n}: ${k === "pass" ? "perėja uždaryta žiemai" : "tunelis uždarytas žiemai"}.`,
      unknown: (n, k) => `${n}: nežinome, ar ${k === "pass" ? "perėja dabar atvira, ar uždaryta" : "tunelis dabar atviras, ar uždarytas"}.`,
    },
    last: {
      open: (k) => (k === "pass" ? "perėja atvira" : "tunelis atviras"),
      caution: (k) => `${k === "pass" ? "perėja atvira" : "tunelis atviras"}, su įspėjimu`,
      convoy: () => "važiavimas kolona",
      intermittent_closures: (k) => (k === "pass" ? "perėja kartais uždaroma" : "tunelis kartais uždaromas"),
      closed: (k) => (k === "pass" ? "perėja uždaryta" : "tunelis uždarytas"),
      winter_closed: (k) => (k === "pass" ? "perėja uždaryta žiemai" : "tunelis uždarytas žiemai"),
    },
    stale: (n, when, state) => `${n}, paskutinė žinoma būklė (${when}): ${state}. Naujesnių duomenų iš Statens vegvesen negavome.`,
    risk: (c, v, h) => `Statens vegvesen vertina ${c != null ? `uždarymo tikimybę ${c} %` : ""}${c != null && v != null ? `, o važiavimo kolona ${v} %` : v != null ? `važiavimo kolona tikimybę ${v} %` : ""} (artimiausios ${h} val.).`,
    checked: (when) => `Tikrinta: ${when}.`,
    today: (clock) => `šiandien ${clock}`,
    on: (day, clock) => `${day} ${clock}`,
    check: `Prieš važiuodami pasitikrinkite ${MAP} arba skambinkite 175.`,
  },
};

const TZ = "Europe/Oslo";
const dayKey = (t: number) => new Date(t).toLocaleDateString("sv-SE", { timeZone: TZ });

/** "kl. 23:22 i dag", or with the date when it wasn't today or the text is read later (dated). */
export function whenText(lang: Lang, iso: string, now: number, dated = false): string {
  const t = Date.parse(iso);
  const clock = new Date(t).toLocaleTimeString(LOCALE[lang], { hour: "2-digit", minute: "2-digit", timeZone: TZ });
  if (!dated && dayKey(t) === dayKey(now)) return W[lang].today(clock);
  const day = new Date(t).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "long", year: "numeric", timeZone: TZ });
  return W[lang].on(day, clock);
}

/**
 * The answer, as sentences. May hold a [label](https://…) link where there is nothing sure to say.
 * dated: with dates instead of "today", for the meta description, which search engines keep for days.
 */
export function answerText(lang: Lang, a: AnswerInput, dated = false): string {
  const w = W[lang];
  const n = a.road ? `${a.name} (${a.road})` : a.name;
  const state = (Object.hasOwn(w.now, a.state) ? a.state : "unknown") as State;
  if (state === "unknown") return `${w.now.unknown(n, a.kind)} ${w.check}`;
  const when = whenText(lang, a.readAt, a.now, dated);
  if (isStale(a.readAt, a.now)) return `${w.stale(n, when, w.last[state](a.kind))} ${w.check}`;
  const shut = state === "closed" || state === "winter_closed";
  const parts = [w.now[state](n, a.kind)];
  // nextClosureText says "today" by the time it is given; the start of time gives the day itself.
  if (a.next && !shut && Date.parse(a.next.from) > a.now) parts.push(nextClosureText(lang, a.next, new Date(dated ? 0 : a.now).toISOString()));
  const closure = a.risk?.closure;
  const convoy = state === "convoy" ? undefined : a.risk?.convoy; // it is convoy driving already
  if (a.risk && !shut && (closure != null || convoy != null)) parts.push(w.risk(closure, convoy, a.risk.hours));
  parts.push(w.checked(when));
  return parts.join(" ");
}

/** The line over a page part we show from the last time it was fetched. */
export function keptText(lang: Lang, part: "crossing" | "heavy", fetchedAt: string, now: number): string {
  const when = whenText(lang, fetchedAt, now);
  const forecast = part === "crossing";
  switch (lang) {
    case "nb": return forecast ? `Dette varselet er hentet ${when}. Vi fikk ikke hentet et nyere akkurat nå.` : `Disse vegfaktaene er hentet ${when}. Vi fikk ikke hentet nyere akkurat nå.`;
    case "en": return forecast ? `This forecast was fetched at ${when}. We couldn't get a newer one just now.` : `These road facts were fetched at ${when}. We couldn't get newer ones just now.`;
    case "pl": return forecast ? `Prognoza pobrana: ${when}. Nie udało się teraz pobrać nowszej.` : `Dane o drodze pobrane: ${when}. Nie udało się teraz pobrać nowszych.`;
    case "lt": return forecast ? `Prognozė gauta: ${when}. Naujesnės dabar gauti nepavyko.` : `Kelio duomenys gauti: ${when}. Naujesnių dabar gauti nepavyko.`;
  }
}

/** What the folded history says before it is opened: how many changes are in it. */
export function historySummary(lang: Lang, n: number): string {
  const ten = n % 10;
  const teen = n % 100 >= 11 && n % 100 <= 19;
  switch (lang) {
    case "nb": return n === 1 ? "Vis den ene endringen" : `Vis ${n} endringer`;
    case "en": return n === 1 ? "Show the one change" : `Show ${n} changes`;
    case "pl": return n === 1 ? "Pokaż 1 zmianę" : `Pokaż ${n} ${ten >= 2 && ten <= 4 && !teen ? "zmiany" : "zmian"}`;
    case "lt": return `Rodyti ${n} ${ten === 1 && !teen ? "pakeitimą" : ten >= 2 && !teen ? "pakeitimus" : "pakeitimų"}`;
  }
}
