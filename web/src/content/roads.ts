import type { Kind } from "../lib/roads";
import type { Weather } from "../lib/weather";

// MET's symbol codes in plain words: what falls (or doesn't), and how hard.
const skyWords = {
  nb: { clear: "klart", fair: "lettskyet", partlycloudy: "delvis skyet", cloudy: "skyet", fog: "tåke", rain: "regn", sleet: "sludd", snow: "snø" },
  en: { clear: "clear", fair: "mostly clear", partlycloudy: "partly cloudy", cloudy: "cloudy", fog: "fog", rain: "rain", sleet: "sleet", snow: "snow" },
};
function skyText(lang: "nb" | "en", w: Weather): string {
  const words = skyWords[lang];
  const base = w.symbol.replace(/_(day|night|polartwilight)$/, "");
  const what = base === "fair" || base === "partlycloudy" ? words[base] : base === "clearsky" ? words.clear : words[w.sky];
  const showers = base.includes("showers");
  const strength = base.startsWith("light") ? (lang === "nb" ? "lett " : "light ") : base.startsWith("heavy") ? (lang === "nb" ? "kraftig " : "heavy ") : "";
  const kind = showers ? (lang === "nb" ? `${what}byger` : `${what} showers`) : what;
  const thunder = w.thunder ? (lang === "nb" ? " og torden" : " and thunder") : "";
  return `${strength}${kind}${thunder}`;
}
const num = (n: number, lang: "nb" | "en") => n.toLocaleString(lang === "nb" ? "nb-NO" : "en-GB", { maximumFractionDigits: 0 }).replace("-", "−");
function weatherLine(lang: "nb" | "en", name: string, w: Weather): string {
  const parts = [skyText(lang, w)];
  if (w.tempC != null) parts.push(`${num(w.tempC, lang)} °C`);
  if (w.windMs != null) parts.push(lang === "nb" ? `vind ${num(w.windMs, lang)} m/s` : `wind ${num(w.windMs, lang)} m/s`);
  const list = parts.join(", ");
  return lang === "nb"
    ? `Været ved ${name} neste time: ${list}.`
    : `Weather at ${name} for the next hour: ${list}.`;
}

// The "when to cross" section. Level and factor words follow agent/lib/crossing.ts.
type Lvl = 0 | 1 | 2;
const crossWords = {
  nb: {
    level: ["Bra", "Tvilsomt", "Dårlig"] as Record<Lvl, string>,
    factor: { dark: "mørkt", twilight: "skumring", wind: "sterk vind", gust: "kraftige vindkast", snow: "snø", drift: "snøfokk", risk: "risiko for stenging eller kolonne", closed: "stengt nå", convoy: "kolonnekjøring nå", periodic: "stengt i perioder nå" } as Record<string, string>,
    light: { day: "i dagslys", twilight: "i skumringen", night: "i mørket" } as Record<string, string>,
    sure: { high: "ganske sikkert", medium: "mindre sikkert", low: "grov pekepinn" } as Record<string, string>,
  },
  en: {
    level: ["Good", "Marginal", "Bad"] as Record<Lvl, string>,
    factor: { dark: "dark", twilight: "twilight", wind: "strong wind", gust: "strong gusts", snow: "snow", drift: "drifting snow", risk: "closure or convoy risk", closed: "closed now", convoy: "convoy driving now", periodic: "closed at times now" } as Record<string, string>,
    light: { day: "in daylight", twilight: "in twilight", night: "in the dark" } as Record<string, string>,
    sure: { high: "fairly sure", medium: "less sure", low: "rough guide" } as Record<string, string>,
  },
};
const loc = (lang: "nb" | "en") => (lang === "nb" ? "nb-NO" : "en-GB");
const TZ = "Europe/Oslo";
const dayOf = (lang: "nb" | "en", iso: string) => new Date(iso).toLocaleDateString(loc(lang), { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
const clockOf = (lang: "nb" | "en", iso: string) => new Date(iso).toLocaleTimeString(loc(lang), { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const osloDay = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: TZ });
/** "lør. 12. des. 09:15–12:45", with the second day only when the span crosses midnight. */
function spanText(lang: "nb" | "en", from: string, to: string): string {
  if (from === to) return `${dayOf(lang, from)} ${clockOf(lang, from)}`;
  return osloDay(from) === osloDay(to)
    ? `${dayOf(lang, from)} ${clockOf(lang, from)}–${clockOf(lang, to)}`
    : `${dayOf(lang, from)} ${clockOf(lang, from)} – ${dayOf(lang, to)} ${clockOf(lang, to)}`;
}
interface PickLike { leaveFrom: string; leaveTo: string; level: Lvl; worst: { light: string; windMs: number | null; gustMs: number | null; snowMm: number; tempC: number | null }; factors: string[]; confidence: string }
function pickWhy(lang: "nb" | "en", p: PickLike): string {
  const w = crossWords[lang];
  const nb = lang === "nb";
  const parts = [w.light[p.worst.light] ?? ""];
  if (p.worst.windMs != null) parts.push(`${nb ? "vind" : "wind"} ${num(p.worst.windMs, lang)} m/s${p.worst.gustMs != null ? ` (${nb ? "kast" : "gusts"} ${num(p.worst.gustMs, lang)})` : ""}`);
  parts.push(p.worst.snowMm >= 0.1 ? `${nb ? "snø" : "snow"} ${p.worst.snowMm.toLocaleString(loc(lang))} mm/${nb ? "t" : "h"}` : nb ? "ingen snø" : "no snow");
  if (p.worst.tempC != null) parts.push(`${num(p.worst.tempC, lang)} °C`);
  const watch = p.factors.filter((f) => f !== "dark" && f !== "twilight").map((f) => w.factor[f] ?? f);
  const first = parts.filter(Boolean).join(", ");
  const text = first.charAt(0).toUpperCase() + first.slice(1);
  return watch.length ? `${text}. ${nb ? "Pass på" : "Watch for"}: ${watch.join(", ")}.` : `${text}.`;
}
interface DayLike { date: string; best: Lvl; worst: Lvl; windMaxMs: number | null; snowMm: number; tempMinC: number | null; tempMaxC: number | null; confidence: string }
function dayDetail(lang: "nb" | "en", d: DayLike): string {
  const nb = lang === "nb";
  const parts: string[] = [];
  if (d.windMaxMs != null) parts.push(`${nb ? "vind opptil" : "wind up to"} ${num(d.windMaxMs, lang)} m/s ${nb ? "i dagslys" : "in daylight"}`);
  parts.push(d.snowMm >= 0.5 ? `${d.snowMm.toLocaleString(loc(lang), { maximumFractionDigits: 0 })} mm ${nb ? "snø i døgnet" : "snow over the day"}` : nb ? "lite eller ingen snø" : "little or no snow");
  if (d.tempMinC != null && d.tempMaxC != null) parts.push(`${num(d.tempMinC, lang)} ${nb ? "til" : "to"} ${num(d.tempMaxC, lang)} °C`);
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const sure = crossWords[lang].sure[d.confidence];
  return `${cap(parts.join(", "))}.${sure ? ` ${cap(sure)}.` : ""}`;
}

export const roadCopy = {
  nb: {
    kindName: { pass: "fjellovergang", tunnel: "tunnel" } as Record<Kind, string>,
    listTitle: { pass: "Fjelloverganger: status og historikk", tunnel: "Tunneler: status og historikk" } as Record<Kind, string>,
    listLead: {
      pass: "Hver fjellovergang vi følger, med siste status og meldingene fra Statens vegvesen over tid.",
      tunnel: "Hver tunnel vi følger, med siste status og meldingene fra Statens vegvesen over tid.",
    } as Record<Kind, string>,
    title: (name: string, road: string) => `${name} (${road}): er det åpent? Status og historikk`,
    description: (name: string, road: string) => `Status for ${name} på ${road} nå, og meldingene fra Statens vegvesen over tid. Oppdatert hvert 15. minutt.`,
    now: "Nå",
    since: "Siden",
    sinceUnknown: "Vi begynte å følge med",
    checked: "Sist sjekket",
    stale: (since: string) => `Vi har ikke fått nye data fra Statens vegvesen siden ${since}, så dette er den siste statusen vi så. Sjekk [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) eller ring 175 for det nyeste.`,
    latest: "Siste melding fra Statens vegvesen",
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
    boardTunnels: "og alle tunneler",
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
      forecastLine: (name: string, w: Weather) => weatherLine("nb", name, w).replace("neste time", "den timen"),
      credit: "Tidene bygger på varselet fra",
    },
  },
  en: {
    kindName: { pass: "mountain pass", tunnel: "tunnel" } as Record<Kind, string>,
    listTitle: { pass: "Mountain passes: status and history", tunnel: "Tunnels: status and history" } as Record<Kind, string>,
    listLead: {
      pass: "Every mountain pass we follow, with its latest status and Statens vegvesen's messages over time.",
      tunnel: "Every tunnel we follow, with its latest status and Statens vegvesen's messages over time.",
    } as Record<Kind, string>,
    title: (name: string, road: string) => `${name} (${road}): is it open? Status and history`,
    description: (name: string, road: string) => `Status for ${name} on ${road} now, and Statens vegvesen's messages over time. Updated every 15 minutes.`,
    now: "Now",
    since: "Since",
    sinceUnknown: "We started following it",
    checked: "Last checked",
    stale: (since: string) => `We haven't had new data from Statens vegvesen since ${since}, so this is the last status we saw. Check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or call 175 for the newest.`,
    latest: "Latest message from Statens vegvesen, as published in Norwegian",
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
    boardTunnels: "and every tunnel",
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
      forecastLine: (name: string, w: Weather) => weatherLine("en", name, w).replace("for the next hour", "for that hour"),
      credit: "The times build on the forecast from",
    },
  },
};
