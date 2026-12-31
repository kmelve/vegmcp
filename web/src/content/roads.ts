import type { Kind } from "../lib/roads";
import type { Weather } from "../lib/weather";
import { LOCALE, type Lang } from "./langs";

// MET's symbol codes in plain words: what falls (or doesn't), and how hard.
type SkyKey = "clear" | "fair" | "partlycloudy" | "cloudy" | "fog" | "rain" | "sleet" | "snow";
type Strength = "light" | "heavy" | "";
const skyWords: Record<Lang, Record<SkyKey, string>> = {
  nb: { clear: "klart", fair: "lettskyet", partlycloudy: "delvis skyet", cloudy: "skyet", fog: "tåke", rain: "regn", sleet: "sludd", snow: "snø" },
  en: { clear: "clear", fair: "mostly clear", partlycloudy: "partly cloudy", cloudy: "cloudy", fog: "fog", rain: "rain", sleet: "sleet", snow: "snow" },
  pl: { clear: "bezchmurnie", fair: "przeważnie bezchmurnie", partlycloudy: "częściowe zachmurzenie", cloudy: "pochmurno", fog: "mgła", rain: "deszcz", sleet: "deszcz ze śniegiem", snow: "śnieg" },
  lt: { clear: "giedra", fair: "beveik giedra", partlycloudy: "debesuota su pragiedruliais", cloudy: "debesuota", fog: "rūkas", rain: "lietus", sleet: "šlapdriba", snow: "sniegas" },
};
// Polish says "opady" (precipitation) with the kind in the genitive, so one plural adjective fits every kind.
const plGen: Partial<Record<SkyKey, string>> = { rain: "deszczu", sleet: "deszczu ze śniegiem", snow: "śniegu" };
// Lithuanian adjectives follow the noun's gender: šlapdriba is feminine, the rest masculine.
const ltAdj = { light: ["silpnas", "silpna"], heavy: ["stiprus", "stipri"], showers: ["trumpalaikis", "trumpalaikė"] };
/** The words for one sky, with how hard it falls and whether it falls in showers. */
function skyPhrase(lang: Lang, key: SkyKey, strength: Strength, showers: boolean): string {
  const what = skyWords[lang][key];
  if (lang === "nb") return `${strength === "light" ? "lett " : strength === "heavy" ? "kraftig " : ""}${showers ? `${what}byger` : what}`;
  if (lang === "en") return `${strength === "light" ? "light " : strength === "heavy" ? "heavy " : ""}${showers ? `${what} showers` : what}`;
  if (lang === "pl") {
    const gen = plGen[key];
    if (!gen || (!strength && !showers)) return what;
    return [strength === "light" ? "słabe" : strength === "heavy" ? "intensywne" : "", showers ? "przelotne" : "", "opady", gen].filter(Boolean).join(" ");
  }
  const g = key === "sleet" ? 1 : 0;
  return [strength ? ltAdj[strength][g] : "", showers ? ltAdj.showers[g] : "", what].filter(Boolean).join(" ");
}
const thunderWord: Record<Lang, string> = { nb: " og torden", en: " and thunder", pl: " i burza", lt: " ir perkūnija" };
function skyText(lang: Lang, w: Weather): string {
  const base = w.symbol.replace(/_(day|night|polartwilight)$/, "");
  const key: SkyKey = base === "fair" || base === "partlycloudy" ? base : base === "clearsky" ? "clear" : w.sky;
  const strength: Strength = base.startsWith("light") ? "light" : base.startsWith("heavy") ? "heavy" : "";
  return `${skyPhrase(lang, key, strength, base.includes("showers"))}${w.thunder ? thunderWord[lang] : ""}`;
}
const loc = (lang: Lang) => LOCALE[lang];
const num = (n: number, lang: Lang) => n.toLocaleString(loc(lang), { maximumFractionDigits: 0 }).replace("-", "−");

// Small words the weather and crossing lines share.
const words: Record<Lang, {
  wind: string; gusts: string; snow: string; perHour: string; noSnow: string; watch: string;
  windUpTo: string; inDaylight: string; snowDay: string; littleSnow: string; to: string;
  weather: (name: string, list: string, that: boolean) => string;
}> = {
  nb: {
    wind: "vind", gusts: "kast", snow: "snø", perHour: "t", noSnow: "ingen snø", watch: "Pass på",
    windUpTo: "vind opptil", inDaylight: "i dagslys", snowDay: "snø i døgnet", littleSnow: "lite eller ingen snø", to: "til",
    weather: (name, list, that) => `Været ved ${name} ${that ? "den timen" : "neste time"}: ${list}.`,
  },
  en: {
    wind: "wind", gusts: "gusts", snow: "snow", perHour: "h", noSnow: "no snow", watch: "Watch for",
    windUpTo: "wind up to", inDaylight: "in daylight", snowDay: "snow over the day", littleSnow: "little or no snow", to: "to",
    weather: (name, list, that) => `Weather at ${name} ${that ? "for that hour" : "for the next hour"}: ${list}.`,
  },
  pl: {
    wind: "wiatr", gusts: "porywy", snow: "śnieg", perHour: "h", noSnow: "bez śniegu", watch: "Uwaga na",
    windUpTo: "wiatr do", inDaylight: "za dnia", snowDay: "śniegu w ciągu doby", littleSnow: "mało śniegu lub wcale", to: "do",
    weather: (name, list, that) => `Pogoda: ${name}, ${that ? "w tej godzinie" : "najbliższa godzina"}: ${list}.`,
  },
  lt: {
    wind: "vėjas", gusts: "gūsiai", snow: "sniegas", perHour: "h", noSnow: "be sniego", watch: "Atsargiai",
    windUpTo: "vėjas iki", inDaylight: "šviesiuoju paros metu", snowDay: "sniego per parą", littleSnow: "mažai sniego arba visai nėra", to: "iki",
    weather: (name, list, that) => `Orai: ${name}, ${that ? "tą valandą" : "kitą valandą"}: ${list}.`,
  },
};
function weatherLine(lang: Lang, name: string, w: Weather, that = false): string {
  const parts = [skyText(lang, w)];
  if (w.tempC != null) parts.push(`${num(w.tempC, lang)} °C`);
  if (w.windMs != null) parts.push(`${words[lang].wind} ${num(w.windMs, lang)} m/s`);
  return words[lang].weather(name, parts.join(", "), that);
}

// The "when to cross" section. Level and factor words follow agent/lib/crossing.ts.
type Lvl = 0 | 1 | 2;
type CrossWords = { level: Record<Lvl, string>; factor: Record<string, string>; light: Record<string, string>; sure: Record<string, string> };
const crossWords: Record<Lang, CrossWords> = {
  nb: {
    level: ["Bra", "Tvilsomt", "Dårlig"] as Record<Lvl, string>,
    factor: { dark: "mørkt", twilight: "skumring", wind: "sterk vind", gust: "kraftige vindkast", snow: "snø", drift: "snøfokk", risk: "risiko for stenging eller kolonne", closed: "stengt nå", convoy: "kolonnekjøring nå", periodic: "stengt i perioder nå" },
    light: { day: "i dagslys", twilight: "i skumringen", night: "i mørket" },
    sure: { high: "ganske sikkert", medium: "mindre sikkert", low: "grov pekepinn" },
  },
  en: {
    level: ["Good", "Marginal", "Bad"] as Record<Lvl, string>,
    factor: { dark: "dark", twilight: "twilight", wind: "strong wind", gust: "strong gusts", snow: "snow", drift: "drifting snow", risk: "closure or convoy risk", closed: "closed now", convoy: "convoy driving now", periodic: "closed at times now" },
    light: { day: "in daylight", twilight: "in twilight", night: "in the dark" },
    sure: { high: "fairly sure", medium: "less sure", low: "rough guide" },
  },
  pl: {
    level: ["Dobrze", "Niepewnie", "Źle"] as Record<Lvl, string>,
    factor: { dark: "ciemno", twilight: "zmierzch", wind: "silny wiatr", gust: "silne porywy", snow: "śnieg", drift: "zamieć śnieżna", risk: "ryzyko zamknięcia lub konwoju", closed: "teraz zamknięta", convoy: "teraz jazda w konwoju", periodic: "teraz okresowo zamknięta" },
    light: { day: "za dnia", twilight: "o zmierzchu", night: "po ciemku" },
    sure: { high: "dość pewne", medium: "mniej pewne", low: "tylko orientacyjnie" },
  },
  lt: {
    level: ["Gerai", "Abejotinai", "Blogai"] as Record<Lvl, string>,
    factor: { dark: "tamsu", twilight: "prieblanda", wind: "stiprus vėjas", gust: "stiprūs gūsiai", snow: "sniegas", drift: "pustymas", risk: "uždarymo ar kolonos rizika", closed: "dabar uždaryta", convoy: "dabar važiuojama kolona", periodic: "dabar kartais uždaroma" },
    light: { day: "šviesiuoju paros metu", twilight: "prieblandoje", night: "tamsoje" },
    sure: { high: "gana tikra", medium: "mažiau tikra", low: "tik apytikriai" },
  },
};
const TZ = "Europe/Oslo";
const dayOf = (lang: Lang, iso: string) => new Date(iso).toLocaleDateString(loc(lang), { weekday: "short", day: "numeric", month: lang === "lt" ? "long" : "short", timeZone: TZ });
const clockOf = (lang: Lang, iso: string) => new Date(iso).toLocaleTimeString(loc(lang), { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const osloDay = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: TZ });
/** "lør. 12. des. 09:15–12:45", with the second day only when the span crosses midnight. */
function spanText(lang: Lang, from: string, to: string): string {
  if (from === to) return `${dayOf(lang, from)} ${clockOf(lang, from)}`;
  return osloDay(from) === osloDay(to)
    ? `${dayOf(lang, from)} ${clockOf(lang, from)}–${clockOf(lang, to)}`
    : `${dayOf(lang, from)} ${clockOf(lang, from)} – ${dayOf(lang, to)} ${clockOf(lang, to)}`;
}
interface PickLike { leaveFrom: string; leaveTo: string; level: Lvl; worst: { light: string; windMs: number | null; gustMs: number | null; snowMm: number; tempC: number | null }; factors: string[]; confidence: string }
function pickWhy(lang: Lang, p: PickLike): string {
  const w = crossWords[lang];
  const k = words[lang];
  const parts = [w.light[p.worst.light] ?? ""];
  if (p.worst.windMs != null) parts.push(`${k.wind} ${num(p.worst.windMs, lang)} m/s${p.worst.gustMs != null ? ` (${k.gusts} ${num(p.worst.gustMs, lang)})` : ""}`);
  parts.push(p.worst.snowMm >= 0.1 ? `${k.snow} ${p.worst.snowMm.toLocaleString(loc(lang))} mm/${k.perHour}` : k.noSnow);
  if (p.worst.tempC != null) parts.push(`${num(p.worst.tempC, lang)} °C`);
  const watch = p.factors.filter((f) => f !== "dark" && f !== "twilight").map((f) => w.factor[f] ?? f);
  const first = parts.filter(Boolean).join(", ");
  const text = first.charAt(0).toUpperCase() + first.slice(1);
  return watch.length ? `${text}. ${k.watch}: ${watch.join(", ")}.` : `${text}.`;
}
interface DayLike { date: string; best: Lvl; worst: Lvl; windMaxMs: number | null; snowMm: number; tempMinC: number | null; tempMaxC: number | null; confidence: string }
function dayDetail(lang: Lang, d: DayLike): string {
  const k = words[lang];
  const parts: string[] = [];
  if (d.windMaxMs != null) parts.push(`${k.windUpTo} ${num(d.windMaxMs, lang)} m/s ${k.inDaylight}`);
  parts.push(d.snowMm >= 0.5 ? `${d.snowMm.toLocaleString(loc(lang), { maximumFractionDigits: 0 })} mm ${k.snowDay}` : k.littleSnow);
  if (d.tempMinC != null && d.tempMaxC != null) parts.push(`${num(d.tempMinC, lang)} ${k.to} ${num(d.tempMaxC, lang)} °C`);
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const sure = crossWords[lang].sure[d.confidence];
  return `${cap(parts.join(", "))}.${sure ? ` ${cap(sure)}.` : ""}`;
}

type Rel = "today" | "tomorrow" | null;
/** A planned closure, as the road page says it: "Stenger kl. 18:00 i dag, og åpner igjen kl. 06:00 i morgen." */
export function nextClosureText(lang: Lang, next: { effect: string; from: string; until?: string }, nowIso: string): string {
  const today = osloDay(nowIso);
  const tomorrow = osloDay(new Date(Date.parse(nowIso) + 24 * 60 * 60_000).toISOString());
  const at = (iso: string) => {
    const d = osloDay(iso);
    const rel: Rel = d === today ? "today" : d === tomorrow ? "tomorrow" : null;
    return roadCopy[lang].nextAt(rel, dayOf(lang, iso), clockOf(lang, iso));
  };
  return roadCopy[lang].nextLine(next.effect, at(next.from), next.until ? at(next.until) : undefined);
}

export const roadCopy = {
  nb: {
    navLabel: { pass: "Fjelloverganger", tunnel: "Tunneler" } as Record<Kind, string>,
    kindName: { pass: "fjellovergang", tunnel: "tunnel" } as Record<Kind, string>,
    listTitle: { pass: "Fjelloverganger: er de åpne nå?", tunnel: "Tunneler: status og historikk" } as Record<Kind, string>,
    listLead: {
      pass: "Status nå for hver fjellovergang vi følger, med Statens vegvesens fare for stenging og kolonnekjøring de neste timene, nærmeste hurtiglader og meldingene over tid.",
      tunnel: "Hver tunnel vi følger, med siste status og meldingene fra Statens vegvesen over tid.",
    } as Record<Kind, string>,
    title: (name: string, road: string) => `${name} (${road}): er det åpent? Status og historikk`,
    description: (name: string, road: string) => `Status for ${name} på ${road} nå, og meldingene fra Statens vegvesen over tid. Oppdatert hvert 15. minutt.`,
    now: "Nå",
    since: "Siden",
    sinceUnknown: "Vi begynte å følge med",
    checked: "Sist sjekket",
    stale: (since: string) => `Vi har ikke fått nye data fra Statens vegvesen siden ${since}, så dette er den siste statusen vi så. Sjekk [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) eller ring 175 for det nyeste.`,
    lastKnown: "Sist kjent",
    staleLead: (name: string, road: string) => `Siste status vi har for ${name} på ${road}, og meldingene fra Statens vegvesen over tid. Vi får ikke nye data fra Statens vegvesen akkurat nå.`,
    crossNone: "Vi fikk ikke hentet værvarselet langs vegen akkurat nå, så vi kan ikke si når det er best å kjøre over. Prøv igjen om litt.",
    chargersNone: "Vi fikk ikke hentet hurtigladerne nær fjellovergangen akkurat nå. Prøv igjen om litt.",
    heavyNone: "Vi fikk ikke hentet fakta for tunge kjøretøy på denne vegen akkurat nå. Prøv igjen om litt.",
    latest: "Siste melding fra Statens vegvesen",
    msgSeen: (time: string) => `Først logget av oss ${time}`,
    msgSeenStart: (time: string) => `Lå ute allerede da vi begynte å følge med, ${time}`,
    nextAt: (rel: Rel, day: string, clock: string) => (rel === "today" ? `kl. ${clock} i dag` : rel === "tomorrow" ? `kl. ${clock} i morgen` : `${day} kl. ${clock}`),
    nextLine: (effect: string, when: string, until?: string) =>
      effect === "convoy" ? `Kolonnekjøring fra ${when}${until ? ` til ${until}` : ""}.`
      : effect === "intermittent_closures" ? `Stengt i perioder fra ${when}${until ? ` til ${until}` : ""}.`
      : `Stenger ${when}${until ? `, og åpner igjen ${until}` : ""}.`,
    nextSource: "Planlagt i Statens vegvesens trafikkmeldinger (DATEX II). Tidene er norsk tid.",
    msgDay: (day: string) => `Vi så meldingen første gang ${day}, så ord som «i dag» og «i morgen» i den gjelder ikke dagens dato.`,
    historyH: "Historikk",
    historyLead: "Hver endring vi har sett. Tidene er når vi så endringen, opptil 15 minutter etter at den skjedde.",
    noHistory: "Ingen endringer ennå. Historikken startet 11. desember 2026.",
    events: { first_seen: "Første registrering", messages_changed: "Ny melding", gone: "Ikke lenger på listen" },
    askH: "Spør assistenten din",
    ask: "Legg til vegmcp i ChatGPT eller Claude, og spør for eksempel:",
    askCta: "Legg til vegmcp i ChatGPT eller Claude",
    prompts: (kind: Kind, name: string, road: string): string[] =>
      kind === "pass"
        ? [
            `Når bør jeg kjøre over ${name} i morgen for å unngå vind og snø?`,
            `Er det åpent over ${name} nå, og kan det bli kolonnekjøring eller stenging de neste timene?`,
          ]
        : [
            `Er det åpent gjennom ${name} i kveld?`,
            `Er det noe på ${road || "vegen"} ved ${name} jeg bør vite om før jeg kjører?`,
          ],
    credit: "Inneholder data under NLOD tilgjengeliggjort av Statens vegvesen. Historikken er satt sammen av vegmcp.",
    back: "Alle fjelloverganger",
    backTunnel: "Alle tunneler",
    home: "Til forsiden",
    empty: "Historikken er ikke i gang ennå. Prøv igjen om litt.",
    boardMore: "Historikk for alle fjelloverganger",
    boardTunnels: "Status og historikk for alle tunneler",
    near: {
      label: "Vis nærmest først",
      none: "Ikke sorter etter sted",
      here: "Der jeg er nå",
      near: "Nærmest {place} først, i luftlinje.",
      you: "deg",
      finding: "Spør nettleseren om posisjonen din …",
      failed: "Fikk ikke posisjonen din. Velg et sted i lista i stedet.",
      hint: { pass: "Trykk ☆ for å holde en fjellovergang øverst.", tunnel: "Trykk ☆ for å holde en tunnel øverst." } as Record<Kind, string>,
      kept: "Stedet og stjernene lagres bare i denne nettleseren.",
      star: "Favoritt: {name}",
      fav: "Favoritt",
      favOn: { pass: "Ligger øverst i lista over fjelloverganger og på forsiden, i denne nettleseren.", tunnel: "Ligger øverst i lista over tunneler, i denne nettleseren." } as Record<Kind, string>,
      favOff: "Ikke lenger blant favorittene.",
    },
    weather: (name: string, w: Weather) => weatherLine("nb", name, w),
    weatherCredit: "Været i bildet er varselet for neste time fra",
    cross: {
      h: "Når kan du kjøre over?",
      lead: (min: number) => `De beste tidene å være på toppen de neste 48 timene, med ${min} minutter over fjellet. Vi rangerer etter det verste været på strekningen fra MET-varselet langs veien, og Statens vegvesens egen risiko for stenging. Tidene er norsk tid.`,
      level: crossWords.nb.level,
      span: (from: string, to: string) => spanText("nb", from, to),
      why: (p: PickLike) => pickWhy("nb", p),
      less: "Mer enn et døgn fram, så mindre sikkert.",
      show: "Vis i bildet",
      stripH: "Time for time",
      stripLabel: "Været på toppen time for time de neste 48 timene. Velg en time for å se den i bildet.",
      hourTitle: (iso: string, lvl: Lvl) => `${dayOf("nb", iso)} kl. ${clockOf("nb", iso)}: ${crossWords.nb.level[lvl].toLowerCase()}`,
      hourLabel: (iso: string) => clockOf("nb", iso).slice(0, 2),
      dayLabel: (iso: string) => dayOf("nb", iso),
      avoidH: "Unngå",
      avoid: (from: string, to: string, factors: string[]) => `${spanText("nb", from, to)}: ${factors.map((f) => crossWords.nb.factor[f] ?? f).join(", ")}.`,
      weekH: "Uka som kommer",
      weekLead: "Været i fjellet skifter fort, så dagene lenger fram er bare en pekepinn.",
      day: (date: string) => dayOf("nb", `${date}T12:00:00Z`),
      dayLevel: (d: DayLike) => (d.best === 0 ? (d.worst === 0 ? "Bra hele dagen" : "Bra en stund") : d.best === 1 ? "Tvilsomt" : "Dårlig"),
      dayDetail: (d: DayLike) => dayDetail("nb", d),
      caution: "Dette rangerer tider. Det sier ikke at det er trygt å kjøre. Sjekk [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) eller ring 175 før du drar, og ha med vinterutstyr.",
      heroAt: (iso: string) => `Bildet viser varselet for ${dayOf("nb", iso)} kl. ${clockOf("nb", iso)}, med vegstatusen nå.`,
      heroBack: "Vis nå",
      forecastLine: (name: string, w: Weather) => weatherLine("nb", name, w, true),
      credit: "Tidene bygger på varselet fra",
    },
  },
  en: {
    navLabel: { pass: "Mountain passes", tunnel: "Tunnels" } as Record<Kind, string>,
    kindName: { pass: "mountain pass", tunnel: "tunnel" } as Record<Kind, string>,
    listTitle: { pass: "Norway's mountain passes: are they open now?", tunnel: "Tunnels: status and history" } as Record<Kind, string>,
    listLead: {
      pass: "The status now of every mountain pass we follow, with Statens vegvesen's risk of closure and convoy driving over the next hours, the nearest fast charger and the messages over time.",
      tunnel: "Every tunnel we follow, with its latest status and Statens vegvesen's messages over time.",
    } as Record<Kind, string>,
    title: (name: string, road: string) => `${name} (${road}): is it open? Status and history`,
    description: (name: string, road: string) => `Status for ${name} on ${road} now, and Statens vegvesen's messages over time. Updated every 15 minutes.`,
    now: "Now",
    since: "Since",
    sinceUnknown: "We started following it",
    checked: "Last checked",
    stale: (since: string) => `We haven't had new data from Statens vegvesen since ${since}, so this is the last status we saw. Check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or call 175 for the newest.`,
    lastKnown: "Last known",
    staleLead: (name: string, road: string) => `The last status we have for ${name} on ${road}, and Statens vegvesen's messages over time. We're not getting new data from Statens vegvesen right now.`,
    crossNone: "We couldn't get the weather forecast along the road just now, so we can't say when it's best to cross. Try again shortly.",
    chargersNone: "We couldn't get the fast chargers near the pass just now. Try again shortly.",
    heavyNone: "We couldn't get the heavy vehicle facts for this road just now. Try again shortly.",
    latest: "Latest message from Statens vegvesen, as published in Norwegian",
    msgSeen: (time: string) => `First logged by us ${time}`,
    msgSeenStart: (time: string) => `Already up when we started following it, ${time}`,
    nextAt: (rel: Rel, day: string, clock: string) => (rel === "today" ? `${clock} today` : rel === "tomorrow" ? `${clock} tomorrow` : `${clock} on ${day}`),
    nextLine: (effect: string, when: string, until?: string) =>
      effect === "convoy" ? `Convoy driving from ${when}${until ? ` until ${until}` : ""}.`
      : effect === "intermittent_closures" ? `Closed at times from ${when}${until ? ` until ${until}` : ""}.`
      : `Closes at ${when}${until ? `, and opens again at ${until}` : ""}.`,
    nextSource: "Planned in Statens vegvesen's traffic messages (DATEX II). Times are Norwegian time.",
    msgDay: (day: string) => `We first saw this message on ${day}, so words in it like “i dag” (today) and “i morgen” (tomorrow) don't mean today.`,
    historyH: "History",
    historyLead: "Every change we've seen. Times are when we saw the change, up to 15 minutes after it happened.",
    noHistory: "No changes yet. The history started on 11 December 2026.",
    events: { first_seen: "First seen", messages_changed: "New message", gone: "No longer listed" },
    askH: "Ask your assistant",
    ask: "Add vegmcp to ChatGPT or Claude, and ask, for example:",
    askCta: "Add vegmcp to ChatGPT or Claude",
    prompts: (kind: Kind, name: string, road: string): string[] =>
      kind === "pass"
        ? [
            `When should I cross ${name} tomorrow to avoid wind and snow?`,
            `Is ${name} open now, and could it go to convoy driving or close in the next few hours?`,
          ]
        : [
            `Is ${name} open tonight?`,
            `Is there anything on ${road || "the road"} near ${name} I should know before I drive?`,
          ],
    credit: "Contains data under NLOD made available by Statens vegvesen (the Norwegian Public Roads Administration). The history is compiled by vegmcp.",
    back: "All mountain passes",
    backTunnel: "All tunnels",
    home: "Front page",
    empty: "The history hasn't started yet. Try again shortly.",
    boardMore: "History for every mountain pass",
    boardTunnels: "Status and history for every tunnel",
    near: {
      label: "Show nearest first",
      none: "Don't sort by place",
      here: "Where I am now",
      near: "Nearest to {place} first, as the crow flies.",
      you: "you",
      finding: "Asking your browser for your location …",
      failed: "Couldn't get your location. Pick a place in the list instead.",
      hint: { pass: "Tap ☆ to keep a pass at the top.", tunnel: "Tap ☆ to keep a tunnel at the top." } as Record<Kind, string>,
      kept: "The place and the stars are saved in this browser only.",
      star: "Favourite: {name}",
      fav: "Favourite",
      favOn: { pass: "Now at the top of the pass list and the front page, in this browser.", tunnel: "Now at the top of the tunnel list, in this browser." } as Record<Kind, string>,
      favOff: "No longer a favourite.",
    },
    weather: (name: string, w: Weather) => weatherLine("en", name, w),
    weatherCredit: "The weather in the picture is the next-hour forecast from",
    cross: {
      h: "When to cross",
      lead: (min: number) => `The best times to be on the high part over the next 48 hours, with ${min} minutes over the top. We rank by the worst weather on the stretch from MET's forecast along the road, and Statens vegvesen's own closure risk. Times are Norwegian time.`,
      level: crossWords.en.level,
      span: (from: string, to: string) => spanText("en", from, to),
      why: (p: PickLike) => pickWhy("en", p),
      less: "More than a day ahead, so less sure.",
      show: "Show in the picture",
      stripH: "Hour by hour",
      stripLabel: "The weather on the high part hour by hour over the next 48 hours. Pick an hour to see it in the picture.",
      hourTitle: (iso: string, lvl: Lvl) => `${dayOf("en", iso)} ${clockOf("en", iso)}: ${crossWords.en.level[lvl].toLowerCase()}`,
      hourLabel: (iso: string) => clockOf("en", iso).slice(0, 2),
      dayLabel: (iso: string) => dayOf("en", iso),
      avoidH: "Avoid",
      avoid: (from: string, to: string, factors: string[]) => `${spanText("en", from, to)}: ${factors.map((f) => crossWords.en.factor[f] ?? f).join(", ")}.`,
      weekH: "The week ahead",
      weekLead: "Mountain weather changes fast, so days further out are only a rough guide.",
      day: (date: string) => dayOf("en", `${date}T12:00:00Z`),
      dayLevel: (d: DayLike) => (d.best === 0 ? (d.worst === 0 ? "Good all day" : "Good for a while") : d.best === 1 ? "Marginal" : "Bad"),
      dayDetail: (d: DayLike) => dayDetail("en", d),
      caution: "This ranks times. It doesn't say a crossing is safe. Check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or call 175 before you go, and carry winter gear.",
      heroAt: (iso: string) => `The picture shows the forecast for ${dayOf("en", iso)} at ${clockOf("en", iso)}, with the road status now.`,
      heroBack: "Show now",
      forecastLine: (name: string, w: Weather) => weatherLine("en", name, w, true),
      credit: "The times build on the forecast from",
    },
  },
  pl: {
    navLabel: { pass: "Przełęcze", tunnel: "Tunele" } as Record<Kind, string>,
    kindName: { pass: "przełęcz górska", tunnel: "tunel" } as Record<Kind, string>,
    listTitle: { pass: "Przełęcze w Norwegii: czy są teraz otwarte?", tunnel: "Tunele: stan i historia" } as Record<Kind, string>,
    listLead: {
      pass: "Aktualny stan każdej przełęczy, którą śledzimy, z oceną Statens vegvesen ryzyka zamknięcia i jazdy w konwoju w najbliższych godzinach, najbliższą szybką ładowarką i komunikatami w czasie.",
      tunnel: "Każdy tunel, który śledzimy, z ostatnim stanem i komunikatami Statens vegvesen w czasie.",
    } as Record<Kind, string>,
    title: (name: string, road: string) => `${name} (${road}): czy jest otwarte? Stan i historia`,
    description: (name: string, road: string) => `${name}, ${road}: stan teraz i komunikaty Statens vegvesen w czasie. Aktualizowane co 15 minut.`,
    now: "Teraz",
    since: "Od",
    sinceUnknown: "Od kiedy śledzimy",
    checked: "Ostatnio sprawdzono",
    stale: (since: string) => `Nie dostaliśmy nowych danych od Statens vegvesen od ${since}, więc to ostatni stan, jaki widzieliśmy. Najnowsze informacje znajdziesz na [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) lub pod numerem 175.`,
    lastKnown: "Ostatni znany stan",
    staleLead: (name: string, road: string) => `Ostatni stan, jaki mamy dla ${name} na ${road}, i komunikaty Statens vegvesen w czasie. Obecnie nie dostajemy nowych danych od Statens vegvesen.`,
    crossNone: "Nie udało się teraz pobrać prognozy pogody wzdłuż drogi, więc nie możemy podać, kiedy najlepiej przejechać. Spróbuj ponownie za chwilę.",
    chargersNone: "Nie udało się teraz pobrać szybkich ładowarek w pobliżu przełęczy. Spróbuj ponownie za chwilę.",
    heavyNone: "Nie udało się teraz pobrać informacji dla pojazdów ciężkich na tej drodze. Spróbuj ponownie za chwilę.",
    latest: "Ostatni komunikat Statens vegvesen, opublikowany po norwesku",
    msgSeen: (time: string) => `Po raz pierwszy zapisany przez nas ${time}`,
    msgSeenStart: (time: string) => `Był już opublikowany, gdy zaczęliśmy śledzić, ${time}`,
    nextAt: (rel: Rel, day: string, clock: string) => (rel === "today" ? `dziś o ${clock}` : rel === "tomorrow" ? `jutro o ${clock}` : `${day} o ${clock}`),
    nextLine: (effect: string, when: string, until?: string) =>
      effect === "convoy" ? `Jazda w konwoju od ${when}${until ? ` do ${until}` : ""}.`
      : effect === "intermittent_closures" ? `Okresowe zamknięcia od ${when}${until ? ` do ${until}` : ""}.`
      : `Zamknięcie ${when}${until ? `, ponowne otwarcie ${until}` : ""}.`,
    nextSource: "Zaplanowane w komunikatach drogowych Statens vegvesen (DATEX II). Podany czas to czas norweski.",
    msgDay: (day: string) => `Pierwszy raz widzieliśmy ten komunikat: ${day}. Słowa takie jak „i dag” (dziś) i „i morgen” (jutro) nie oznaczają więc dzisiejszego dnia.`,
    historyH: "Historia",
    historyLead: "Każda zmiana, jaką widzieliśmy. Godziny to chwila, w której zobaczyliśmy zmianę, do 15 minut po tym, jak nastąpiła.",
    noHistory: "Jeszcze bez zmian. Historia zaczęła się 11 grudnia 2026 r.",
    events: { first_seen: "Pierwszy zapis", messages_changed: "Nowy komunikat", gone: "Już nie na liście" },
    askH: "Zapytaj asystenta",
    ask: "Dodaj vegmcp do ChatGPT lub Claude i zapytaj na przykład:",
    askCta: "Dodaj vegmcp do ChatGPT lub Claude",
    prompts: (kind: Kind, name: string, road: string): string[] =>
      kind === "pass"
        ? [
            `Kiedy jutro najlepiej przejechać przez przełęcz ${name}, żeby uniknąć wiatru i śniegu?`,
            `Czy przełęcz ${name} jest teraz otwarta i czy w najbliższych godzinach może być jazda w konwoju lub zamknięcie?`,
          ]
        : [
            `Czy tunel ${name} jest dziś wieczorem otwarty?`,
            `Czy na ${road || "drodze"} przy tunelu ${name} jest coś, o czym warto wiedzieć przed wyjazdem?`,
          ],
    credit: "Zawiera dane na licencji NLOD udostępnione przez Statens vegvesen (norweski urząd dróg publicznych). Historię zestawia vegmcp.",
    back: "Wszystkie przełęcze",
    backTunnel: "Wszystkie tunele",
    home: "Strona główna",
    empty: "Historia jeszcze się nie zaczęła. Spróbuj ponownie za chwilę.",
    boardMore: "Historia każdej przełęczy",
    boardTunnels: "Stan i historia każdego tunelu",
    near: {
      label: "Pokaż najbliższe najpierw",
      none: "Nie sortuj według miejsca",
      here: "Tam, gdzie jestem teraz",
      near: "Najpierw najbliższe: {place}, w linii prostej.",
      you: "twoje położenie",
      finding: "Pytam przeglądarkę o twoje położenie …",
      failed: "Nie udało się ustalić twojego położenia. Wybierz miejsce z listy.",
      hint: { pass: "Dotknij ☆, żeby trzymać przełęcz na górze.", tunnel: "Dotknij ☆, żeby trzymać tunel na górze." } as Record<Kind, string>,
      kept: "Miejsce i gwiazdki są zapisywane tylko w tej przeglądarce.",
      star: "Ulubione: {name}",
      fav: "Ulubione",
      favOn: { pass: "Teraz na górze listy przełęczy i na stronie głównej, w tej przeglądarce.", tunnel: "Teraz na górze listy tuneli, w tej przeglądarce." } as Record<Kind, string>,
      favOff: "Już nie w ulubionych.",
    },
    weather: (name: string, w: Weather) => weatherLine("pl", name, w),
    weatherCredit: "Pogoda na obrazku to prognoza na najbliższą godzinę od",
    cross: {
      h: "Kiedy przejechać",
      lead: (min: number) => `Najlepsze pory na najwyższym odcinku w ciągu najbliższych 48 godzin, przy ${min} minutach przez przełęcz. Oceniamy według najgorszej pogody na odcinku z prognozy MET wzdłuż drogi i według ryzyka zamknięcia podanego przez Statens vegvesen. Godziny są czasu norweskiego.`,
      level: crossWords.pl.level,
      span: (from: string, to: string) => spanText("pl", from, to),
      why: (p: PickLike) => pickWhy("pl", p),
      less: "Ponad dobę naprzód, więc mniej pewne.",
      show: "Pokaż na obrazku",
      stripH: "Godzina po godzinie",
      stripLabel: "Pogoda na najwyższym odcinku godzina po godzinie przez najbliższe 48 godzin. Wybierz godzinę, żeby zobaczyć ją na obrazku.",
      hourTitle: (iso: string, lvl: Lvl) => `${dayOf("pl", iso)} ${clockOf("pl", iso)}: ${crossWords.pl.level[lvl].toLowerCase()}`,
      hourLabel: (iso: string) => clockOf("pl", iso).slice(0, 2),
      dayLabel: (iso: string) => dayOf("pl", iso),
      avoidH: "Unikaj",
      avoid: (from: string, to: string, factors: string[]) => `${spanText("pl", from, to)}: ${factors.map((f) => crossWords.pl.factor[f] ?? f).join(", ")}.`,
      weekH: "Najbliższy tydzień",
      weekLead: "Pogoda w górach zmienia się szybko, więc dalsze dni są tylko orientacyjne.",
      day: (date: string) => dayOf("pl", `${date}T12:00:00Z`),
      dayLevel: (d: DayLike) => (d.best === 0 ? (d.worst === 0 ? "Dobrze przez cały dzień" : "Dobrze przez jakiś czas") : d.best === 1 ? "Niepewnie" : "Źle"),
      dayDetail: (d: DayLike) => dayDetail("pl", d),
      caution: "To jest ranking pór. Nie mówi, że przejazd jest bezpieczny. Przed wyjazdem sprawdź [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) lub zadzwoń pod 175 i zabierz wyposażenie zimowe.",
      heroAt: (iso: string) => `Obrazek pokazuje prognozę na ${dayOf("pl", iso)}, godz. ${clockOf("pl", iso)}, ze stanem drogi teraz.`,
      heroBack: "Pokaż teraz",
      forecastLine: (name: string, w: Weather) => weatherLine("pl", name, w, true),
      credit: "Pory opierają się na prognozie od",
    },
  },
  lt: {
    navLabel: { pass: "Kalnų perėjos", tunnel: "Tuneliai" } as Record<Kind, string>,
    kindName: { pass: "kalnų perėja", tunnel: "tunelis" } as Record<Kind, string>,
    listTitle: { pass: "Norvegijos kalnų perėjos: ar jos dabar atviros?", tunnel: "Tuneliai: būklė ir istorija" } as Record<Kind, string>,
    listLead: {
      pass: "Dabartinė kiekvienos mūsų stebimos kalnų perėjos būklė, Statens vegvesen uždarymo ir važiavimo kolona rizika kitoms valandoms, artimiausias greitasis įkroviklis ir pranešimai per laiką.",
      tunnel: "Kiekvienas mūsų stebimas tunelis su paskutine būkle ir Statens vegvesen pranešimais per laiką.",
    } as Record<Kind, string>,
    title: (name: string, road: string) => `${name} (${road}): ar atvira? Būklė ir istorija`,
    description: (name: string, road: string) => `${name}, ${road}: būklė dabar ir Statens vegvesen pranešimai per laiką. Atnaujinama kas 15 minučių.`,
    now: "Dabar",
    since: "Nuo",
    sinceUnknown: "Nuo tada, kai pradėjome stebėti",
    checked: "Paskutinį kartą tikrinta",
    stale: (since: string) => `Naujų duomenų iš Statens vegvesen negavome nuo ${since}, tad tai paskutinė mūsų matyta būklė. Naujausią informaciją rasite [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) arba paskambinę 175.`,
    lastKnown: "Paskutinė žinoma būklė",
    staleLead: (name: string, road: string) => `Paskutinė mūsų turima ${name} (${road}) būklė ir Statens vegvesen pranešimai laikui bėgant. Šiuo metu negauname naujų duomenų iš Statens vegvesen.`,
    crossNone: "Šiuo metu nepavyko gauti orų prognozės palei kelią, todėl negalime pasakyti, kada geriausia važiuoti per perėją. Netrukus pabandykite dar kartą.",
    chargersNone: "Šiuo metu nepavyko gauti greitųjų įkrovimo stočių prie perėjos. Netrukus pabandykite dar kartą.",
    heavyNone: "Šiuo metu nepavyko gauti informacijos apie sunkiąsias transporto priemones šiame kelyje. Netrukus pabandykite dar kartą.",
    latest: "Paskutinis Statens vegvesen pranešimas, paskelbtas norvegiškai",
    msgSeen: (time: string) => `Pirmą kartą užfiksuota mūsų ${time}`,
    msgSeenStart: (time: string) => `Jau buvo paskelbtas, kai pradėjome stebėti, ${time}`,
    nextAt: (rel: Rel, day: string, clock: string) => (rel === "today" ? `šiandien ${clock}` : rel === "tomorrow" ? `rytoj ${clock}` : `${day} ${clock}`),
    nextLine: (effect: string, when: string, until?: string) =>
      effect === "convoy" ? `Važiavimas kolona nuo ${when}${until ? ` iki ${until}` : ""}.`
      : effect === "intermittent_closures" ? `Laikinai uždaroma nuo ${when}${until ? ` iki ${until}` : ""}.`
      : `Uždaroma ${when}${until ? `, vėl atidaroma ${until}` : ""}.`,
    nextSource: "Suplanuota Statens vegvesen eismo pranešimuose (DATEX II). Nurodytas Norvegijos laikas.",
    msgDay: (day: string) => `Šį pranešimą pirmą kartą matėme ${day}, todėl jame esantys žodžiai „i dag“ (šiandien) ir „i morgen“ (rytoj) nereiškia šiandienos.`,
    historyH: "Istorija",
    historyLead: "Kiekvienas mūsų matytas pokytis. Laikas rodo, kada pokytį pamatėme, iki 15 minučių po to, kai jis įvyko.",
    noHistory: "Pokyčių dar nėra. Istorija pradėta 2026 m. gruodžio 11 d.",
    events: { first_seen: "Pirmą kartą užfiksuota", messages_changed: "Naujas pranešimas", gone: "Nebėra sąraše" },
    askH: "Paklauskite asistento",
    ask: "Pridėkite vegmcp prie ChatGPT ar Claude ir paklauskite, pavyzdžiui:",
    askCta: "Pridėkite vegmcp prie ChatGPT ar Claude",
    prompts: (kind: Kind, name: string, road: string): string[] =>
      kind === "pass"
        ? [
            `Kada rytoj geriausia važiuoti per perėją ${name}, kad išvengčiau vėjo ir sniego?`,
            `Ar perėja ${name} dabar atvira ir ar per artimiausias valandas gali būti važiuojama kolona ar ji uždaryta?`,
          ]
        : [
            `Ar tunelis ${name} šįvakar atviras?`,
            `Ar kelyje ${road || ""} prie tunelio ${name} yra kas nors, ką verta žinoti prieš važiuojant?`.replace("  ", " "),
          ],
    credit: "Juose yra pagal NLOD licenciją Statens vegvesen (Norvegijos viešųjų kelių administracijos) pateiktų duomenų. Istoriją sudaro vegmcp.",
    back: "Visos kalnų perėjos",
    backTunnel: "Visi tuneliai",
    home: "Pradžios puslapis",
    empty: "Istorija dar nepradėta. Netrukus pabandykite dar kartą.",
    boardMore: "Kiekvienos kalnų perėjos istorija",
    boardTunnels: "Kiekvieno tunelio būklė ir istorija",
    near: {
      label: "Rodyti arčiausiai esančias pirmiausia",
      none: "Nerūšiuoti pagal vietą",
      here: "Ten, kur esu dabar",
      near: "Pirmiausia arčiausiai: {place}, tiesia linija.",
      you: "jūsų vieta",
      finding: "Klausiama naršyklės jūsų vietos …",
      failed: "Nepavyko nustatyti jūsų vietos. Pasirinkite vietą sąraše.",
      hint: { pass: "Bakstelėkite ☆, kad perėja liktų viršuje.", tunnel: "Bakstelėkite ☆, kad tunelis liktų viršuje." } as Record<Kind, string>,
      kept: "Vieta ir žvaigždutės išsaugomos tik šioje naršyklėje.",
      star: "Mėgstamas: {name}",
      fav: "Mėgstamas",
      favOn: { pass: "Dabar perėjų sąrašo viršuje ir pradžios puslapyje, šioje naršyklėje.", tunnel: "Dabar tunelių sąrašo viršuje, šioje naršyklėje." } as Record<Kind, string>,
      favOff: "Nebe tarp mėgstamų.",
    },
    weather: (name: string, w: Weather) => weatherLine("lt", name, w),
    weatherCredit: "Orai paveikslėlyje yra kitos valandos prognozė iš",
    cross: {
      h: "Kada važiuoti",
      lead: (min: number) => `Geriausi laikai būti aukščiausioje vietoje per artimiausias 48 valandas, kai perėjai įveikti reikia ${min} minučių. Vertiname pagal blogiausius orus atkarpoje iš MET prognozės palei kelią ir pagal Statens vegvesen nurodytą uždarymo riziką. Laikas nurodytas Norvegijos laiku.`,
      level: crossWords.lt.level,
      span: (from: string, to: string) => spanText("lt", from, to),
      why: (p: PickLike) => pickWhy("lt", p),
      less: "Daugiau nei para į priekį, todėl mažiau tikra.",
      show: "Rodyti paveikslėlyje",
      stripH: "Valanda po valandos",
      stripLabel: "Orai aukščiausioje vietoje valanda po valandos per artimiausias 48 valandas. Pasirinkite valandą, kad pamatytumėte ją paveikslėlyje.",
      hourTitle: (iso: string, lvl: Lvl) => `${dayOf("lt", iso)} ${clockOf("lt", iso)}: ${crossWords.lt.level[lvl].toLowerCase()}`,
      hourLabel: (iso: string) => clockOf("lt", iso).slice(0, 2),
      dayLabel: (iso: string) => dayOf("lt", iso),
      avoidH: "Venkite",
      avoid: (from: string, to: string, factors: string[]) => `${spanText("lt", from, to)}: ${factors.map((f) => crossWords.lt.factor[f] ?? f).join(", ")}.`,
      weekH: "Ateinanti savaitė",
      weekLead: "Kalnuose orai keičiasi greitai, todėl tolimesnės dienos tik apytikrės.",
      day: (date: string) => dayOf("lt", `${date}T12:00:00Z`),
      dayLevel: (d: DayLike) => (d.best === 0 ? (d.worst === 0 ? "Gerai visą dieną" : "Gerai kurį laiką") : d.best === 1 ? "Abejotinai" : "Blogai"),
      dayDetail: (d: DayLike) => dayDetail("lt", d),
      caution: "Tai laikų reitingas. Jis nesako, kad važiuoti saugu. Prieš išvykdami patikrinkite [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) arba skambinkite 175 ir pasiimkite žiemos įrangą.",
      heroAt: (iso: string) => `Paveikslėlyje rodoma prognozė ${dayOf("lt", iso)} ${clockOf("lt", iso)} su dabartine kelio būkle.`,
      heroBack: "Rodyti dabar",
      forecastLine: (name: string, w: Weather) => weatherLine("lt", name, w, true),
      credit: "Laikai pagrįsti prognoze iš",
    },
  },
};
