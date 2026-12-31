// The "why it's closed" section on pass pages (components/WhyClosed.astro), in Norwegian, English,
// Polish and Lithuanian. Polish and Lithuanian are translated from Norwegian with AI, like the rest
// of those pages. It says what has happened, in counts and lengths; never "usually", never a promise.
// Causes are read in agent/lib/closures.ts.
import { LOCALE, type Lang } from "./langs";
import type { Cause, ClosureRecord, Lengths } from "../../../agent/lib/closures";

const TZ = "Europe/Oslo";
const at = (d: Date, lang: Lang, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE[lang], { timeZone: TZ, ...o }).format(d);
const dateKey = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: TZ });
/** "28. desember" / "28 December". */
export const dayText = (iso: string, lang: Lang) => at(new Date(iso), lang, { day: "numeric", month: "long" });
/** The time alone on the same day ("kl. 13:37"), with the date on any other day. */
export function whenText(iso: string, lang: Lang, now = new Date()): string {
  const d = new Date(iso);
  const clock = `${lang === "nb" ? "kl. " : ""}${at(d, lang, { hour: "2-digit", minute: "2-digit" })}`;
  if (dateKey(d) === dateKey(now)) return clock;
  return `${dayText(iso, lang)}${lang === "nb" ? " " : ", "}${clock}`;
}
const HOUR: Record<Lang, string> = { nb: "t", en: "h", pl: "godz.", lt: "val." };
/** "45 min", "6 t 45 min", "28 t". */
export function lengthText(minutes: number, lang: Lang): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h ? `${h} ${HOUR[lang]}` : "", m || !h ? `${m} min` : ""].filter(Boolean).join(" ");
}

export interface ClosuresCopy {
  h: { now: string; convoy: string; past: string };
  /** The cause as a noun, lower case, so it fits after a colon. */
  cause: Record<Cause, string>;
  /** The first words of the now line: the status and since when. */
  closed: (when: string, startKnown: boolean) => string;
  periodic: (when: string, startKnown: boolean) => string;
  convoy: (when: string, startKnown: boolean) => string;
  because: (cause: string) => string;
  noCause: string;
  also: (causes: string) => string;
  /** Between the last two causes in a list; the causes can hold an "or" of their own. */
  and: string;
  notLogged: string;
  reopening: (when: string) => string;
  noReopening: string;
  recordH: (since: string, whole: boolean) => string;
  total: (n: number, now: boolean) => string;
  none: (since: string, whole: boolean, now: boolean) => string;
  times: (n: number) => string;
  range: (l: Lengths) => string;
  within: (r: ClosureRecord) => string;
  noLength: (n: number) => string;
  notWhen: string;
  counted: string;
  gap: string;
  old: (when: string) => string;
  noLog: string;
  source: string;
}

/** "fra 15 min til 6 t 45 min, midterste 1 t 15 min"; the median only with three or more, else it says nothing new. */
const range = (lang: Lang, one: (a: string) => string, many: (a: string, b: string) => string, mid: (a: string) => string) => (l: Lengths) =>
  l.min === l.max ? one(lengthText(l.min, lang)) : `${many(lengthText(l.min, lang), lengthText(l.max, lang))}${l.n >= 3 ? `, ${mid(lengthText(l.median, lang))}` : ""}`;

export const closuresCopy: Record<Lang, ClosuresCopy> = {
  nb: {
    h: { now: "Hvorfor den er stengt", convoy: "Hvorfor det er kolonnekjøring", past: "Hvorfor den har vært stengt" },
    cause: { vehicle: "berging eller stanset kjøretøy", accident: "trafikkulykke", weather: "uvær eller glatt veg", slide: "ras eller skred", roadworks: "vegarbeid", planned: "planlagt stenging", other: "annen årsak", unknown: "ingen årsak oppgitt" },
    closed: (w, known) => (known ? `Stengt siden ${w}.` : `Stengt siden før ${w}, da loggen vår først så den.`),
    periodic: (w, known) => (known ? `Periodevis stengt siden ${w}.` : `Periodevis stengt siden før ${w}, da loggen vår først så den.`),
    convoy: (w, known) => (known ? `Kolonnekjøring siden ${w}.` : `Kolonnekjøring siden før ${w}, da loggen vår først så den.`),
    because: (c) => `Årsak i meldingen fra Statens vegvesen: ${c}.`,
    noCause: "Meldingen fra Statens vegvesen oppgir ingen årsak vi kjenner igjen.",
    also: (c) => `Meldingen nevner også ${c}.`,
    and: ", og ",
    notLogged: "Loggen vår har ikke fått med seg denne statusen ennå, så vi kan ikke si hvorfor eller siden når.",
    reopening: (w) => `Statens vegvesen om åpning eller ny vurdering, i meldingen vi logget ${w}:`,
    noReopening: "Meldingen sier ikke når den åpner eller vurderes på nytt.",
    recordH: (s, whole) => (whole ? `Siden ${s}` : `I endringene vi har, tilbake til ${s}`),
    total: (n, now) => `${n} ${now ? (n === 1 ? "tidligere stenging" : "tidligere stenginger") : n === 1 ? "stenging" : "stenginger"} her:`,
    none: (s, whole, now) => (whole ? `Loggen vår begynte ${s} og har ingen ${now ? "tidligere " : ""}stenginger her.` : `Ingen ${now ? "tidligere " : ""}stenginger her i endringene vi har, tilbake til ${s}.`),
    times: (n) => `${n} ${n === 1 ? "gang" : "ganger"}`,
    range: range("nb", (a) => a, (a, b) => `fra ${a} til ${b}`, (a) => `midterste ${a}`),
    within: (r) => `Av ${r.lengths!.n} med kjent lengde varte ${r.within.h1} høyst 1 time, ${r.within.h3} høyst 3 timer og ${r.within.h6} høyst 6 timer.`,
    noLength: (n) => `${n} av dem har vi ikke sikker lengde på.`,
    notWhen: "Dette sier hva som har skjedd, ikke når den åpner.",
    counted: "Nevner en melding flere årsaker, teller vi den som står som grunn til at vegen er stengt, ellers den første som nevnes. Vinterstenging og periodevis stenging er ikke med.",
    gap: "Loggen sto stille fra 23. til 24. desember 2026, så en stenging da kan mangle.",
    old: (w) => `Loggen ble sist oppdatert ${w}. Er den stengt eller åpnet etter det, mangler det her.`,
    noLog: "Vi fikk ikke hentet loggen over stenginger akkurat nå. Last siden på nytt om litt.",
    source: "Kilde: meldinger og status fra Statens vegvesen (NLOD) og vegmcp sin egen logg. Tidene er når vi så endringen, opptil 15 minutter sent. Sjekk [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) eller ring 175 før du kjører.",
  },
  en: {
    h: { now: "Why it's closed", convoy: "Why there's convoy driving", past: "Why it has been closed" },
    cause: { vehicle: "a stopped or recovered vehicle", accident: "a traffic accident", weather: "bad weather or a slippery road", slide: "a slide", roadworks: "roadworks", planned: "a planned closure", other: "another reason", unknown: "no reason given" },
    closed: (w, known) => (known ? `Closed since ${w}.` : `Closed since before ${w}, when our log first saw it.`),
    periodic: (w, known) => (known ? `Closed at times since ${w}.` : `Closed at times since before ${w}, when our log first saw it.`),
    convoy: (w, known) => (known ? `Convoy driving since ${w}.` : `Convoy driving since before ${w}, when our log first saw it.`),
    because: (c) => `The reason in Statens vegvesen's message: ${c}.`,
    noCause: "Statens vegvesen's message gives no reason we recognise.",
    also: (c) => `The message also names ${c}.`,
    and: ", and ",
    notLogged: "Our log hasn't caught this status yet, so we can't say why or since when.",
    reopening: (w) => `Statens vegvesen on opening or the next assessment, in Norwegian, from the message we logged (${w}):`,
    noReopening: "The message doesn't say when it opens or is assessed again.",
    recordH: (s, whole) => (whole ? `Since ${s}` : `In the changes we have, back to ${s}`),
    total: (n, now) => `${n} ${now ? "earlier " : ""}${n === 1 ? "closure" : "closures"} here:`,
    none: (s, whole, now) => (whole ? `Our log began on ${s} and has no ${now ? "earlier " : ""}closures here.` : `No ${now ? "earlier " : ""}closures here in the changes we have, back to ${s}.`),
    times: (n) => (n === 1 ? "once" : `${n} times`),
    range: range("en", (a) => a, (a, b) => `from ${a} to ${b}`, (a) => `median ${a}`),
    within: (r) => `Of the ${r.lengths!.n} with a known length, ${r.within.h1} lasted 1 hour or less, ${r.within.h3} lasted 3 hours or less and ${r.within.h6} lasted 6 hours or less.`,
    noLength: (n) => `We don't have a sure length for ${n} of them.`,
    notWhen: "This says what has happened, not when it opens.",
    counted: "When a message names several reasons, we count the one it gives for the road being closed, otherwise the first it names. Winter closures and passes closed at times aren't counted.",
    gap: "The log stood still from 23 to 24 December 2026, so a closure then may be missing.",
    old: (w) => `The log was last updated: ${w}. If it has closed or opened since, that is missing here.`,
    noLog: "We couldn't load the log of closures just now. Reload the page in a little while.",
    source: "Source: messages and status from Statens vegvesen (NLOD) and vegmcp's own log. Times are when we saw the change, up to 15 minutes late. Check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or call 175 before you drive.",
  },
  pl: {
    h: { now: "Dlaczego jest zamknięta", convoy: "Dlaczego jazda odbywa się w konwoju", past: "Dlaczego była zamykana" },
    cause: { vehicle: "unieruchomiony lub usuwany pojazd", accident: "wypadek drogowy", weather: "zła pogoda lub śliska droga", slide: "osuwisko lub lawina", roadworks: "roboty drogowe", planned: "planowane zamknięcie", other: "inny powód", unknown: "nie podano powodu" },
    closed: (w, known) => (known ? `Zamknięta od: ${w}.` : `Zamknięta już wcześniej, zanim nasz zapis ją objął: ${w}.`),
    periodic: (w, known) => (known ? `Okresowo zamknięta od: ${w}.` : `Okresowo zamknięta już wcześniej, zanim nasz zapis ją objął: ${w}.`),
    convoy: (w, known) => (known ? `Jazda w konwoju od: ${w}.` : `Jazda w konwoju już wcześniej, zanim nasz zapis ją objął: ${w}.`),
    because: (c) => `Powód w komunikacie Statens vegvesen: ${c}.`,
    noCause: "Komunikat Statens vegvesen nie podaje powodu, który rozpoznajemy.",
    also: (c) => `Komunikat wymienia też: ${c}.`,
    and: "; ",
    notLogged: "Nasz zapis nie objął jeszcze tego stanu, więc nie możemy podać powodu ani początku.",
    reopening: (w) => `Statens vegvesen o otwarciu lub ponownej ocenie, po norwesku, z komunikatu zapisanego przez nas (${w}):`,
    noReopening: "Komunikat nie mówi, kiedy droga zostanie otwarta lub ponownie oceniona.",
    recordH: (s, whole) => (whole ? `Od ${s}` : `W zmianach, które mamy, od ${s}`),
    total: (n, now) => `${now ? "Wcześniejsze zamknięcia" : "Zamknięcia"} tutaj: ${n}`,
    none: (s, whole, now) => (whole ? `Nasz zapis zaczął się ${s} i nie ma w nim ${now ? "wcześniejszych " : ""}zamknięć tutaj.` : `Brak ${now ? "wcześniejszych " : ""}zamknięć tutaj w zmianach, które mamy, od ${s}.`),
    times: (n) => `${n}×`,
    range: range("pl", (a) => a, (a, b) => `od ${a} do ${b}`, (a) => `mediana ${a}`),
    within: (r) => `Zamknięcia o znanej długości: ${r.lengths!.n}. Do 1 godziny: ${r.within.h1}, do 3 godzin: ${r.within.h3}, do 6 godzin: ${r.within.h6}.`,
    noLength: (n) => `Bez pewnej długości: ${n}.`,
    notWhen: "To mówi, co się wydarzyło, a nie kiedy droga zostanie otwarta.",
    counted: "Gdy komunikat wymienia kilka powodów, liczymy ten, który podano jako powód zamknięcia drogi, a jeśli go brak, pierwszy wymieniony. Nie liczymy zamknięć zimowych ani okresowych.",
    gap: "Zapis nie działał od 23 do 24 grudnia 2026, więc może brakować zamknięcia z tego czasu.",
    old: (w) => `Ostatnia aktualizacja zapisu: ${w}. Późniejszych zamknięć i otwarć tu nie ma.`,
    noLog: "Nie udało się teraz wczytać zapisu zamknięć. Odśwież stronę za chwilę.",
    source: "Źródło: komunikaty i stan od Statens vegvesen (NLOD) oraz własny zapis vegmcp. Godziny to chwile, gdy zobaczyliśmy zmianę, do 15 minut później. Przed wyjazdem sprawdź [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) lub zadzwoń pod 175.",
  },
  lt: {
    h: { now: "Kodėl uždaryta", convoy: "Kodėl važiuojama kolona", past: "Kodėl buvo uždaryta" },
    cause: { vehicle: "sustojusi ar ištraukiama transporto priemonė", accident: "eismo įvykis", weather: "blogas oras arba slidus kelias", slide: "nuošliauža arba lavina", roadworks: "kelio darbai", planned: "planuotas uždarymas", other: "kita priežastis", unknown: "priežastis nenurodyta" },
    closed: (w, known) => (known ? `Uždaryta nuo: ${w}.` : `Uždaryta dar prieš tai, kai mūsų žurnalas ją pirmą kartą užfiksavo: ${w}.`),
    periodic: (w, known) => (known ? `Kartais uždaroma nuo: ${w}.` : `Kartais uždaroma dar prieš tai, kai mūsų žurnalas ją pirmą kartą užfiksavo: ${w}.`),
    convoy: (w, known) => (known ? `Važiuojama kolona nuo: ${w}.` : `Važiuojama kolona dar prieš tai, kai mūsų žurnalas ją pirmą kartą užfiksavo: ${w}.`),
    because: (c) => `Priežastis Statens vegvesen pranešime: ${c}.`,
    noCause: "Statens vegvesen pranešime nenurodyta priežastis, kurią atpažintume.",
    also: (c) => `Pranešime taip pat minima: ${c}.`,
    and: "; ",
    notLogged: "Mūsų žurnalas šios būklės dar neužfiksavo, todėl negalime pasakyti, kodėl ir nuo kada.",
    reopening: (w) => `Statens vegvesen apie atidarymą arba kitą vertinimą, norvegiškai, iš pranešimo, kurį užfiksavome (${w}):`,
    noReopening: "Pranešime nenurodyta, kada kelias bus atidarytas arba vertinamas iš naujo.",
    recordH: (s, whole) => (whole ? `Nuo ${s}` : `Turimuose pakeitimuose, nuo ${s}`),
    total: (n, now) => `${now ? "Ankstesni uždarymai" : "Uždarymai"} čia: ${n}`,
    none: (s, whole, now) => (whole ? `Mūsų žurnalas pradėtas ${s}, ${now ? "ankstesnių " : ""}uždarymų čia jame nėra.` : `Turimuose pakeitimuose, nuo ${s}, ${now ? "ankstesnių " : ""}uždarymų čia nėra.`),
    times: (n) => `${n}×`,
    range: range("lt", (a) => a, (a, b) => `nuo ${a} iki ${b}`, (a) => `mediana ${a}`),
    within: (r) => `Uždarymai, kurių trukmė žinoma: ${r.lengths!.n}. Iki 1 valandos: ${r.within.h1}, iki 3 valandų: ${r.within.h3}, iki 6 valandų: ${r.within.h6}.`,
    noLength: (n) => `Be tikslios trukmės: ${n}.`,
    notWhen: "Tai rodo, kas įvyko, o ne kada kelias bus atidarytas.",
    counted: "Kai pranešime minimos kelios priežastys, skaičiuojame tą, kuri nurodyta kaip kelio uždarymo priežastis, o jei tokios nėra, pirmą paminėtą. Žiemos ir periodiniai uždarymai neskaičiuojami.",
    gap: "Žurnalas neveikė 2026 m. gruodžio 23–24 d., todėl to meto uždarymo gali trūkti.",
    old: (w) => `Žurnalas paskutinį kartą atnaujintas: ${w}. Vėlesnių uždarymų ir atidarymų čia nėra.`,
    noLog: "Šiuo metu nepavyko įkelti uždarymų žurnalo. Po kurio laiko atnaujinkite puslapį.",
    source: "Šaltinis: Statens vegvesen pranešimai ir būklė (NLOD) bei vegmcp žurnalas. Laikas rodo, kada pastebėjome pakeitimą, iki 15 minučių vėliau. Prieš važiuodami patikrinkite [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) arba skambinkite 175.",
  },
};

/** "a, b, og c" in the page's language. */
export const causeList = (causes: Cause[], lang: Lang): string => {
  const words = causes.map((c) => closuresCopy[lang].cause[c]);
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")}${closuresCopy[lang].and}${words[words.length - 1]}`;
};
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
