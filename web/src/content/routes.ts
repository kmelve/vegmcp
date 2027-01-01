// Route pages: one page per corridor over the mountains, with every way over it side by side
// (layouts/Route.astro). Norwegian is the original and English follows it; Polish and Lithuanian
// route pages are not made yet, so the language menu sends those readers to their front page.
// Which passes, roads and tunnels each way has is in agent/lib/trip-routes.ts, which trip_check
// reads too; only the words are here.
// The route guide text is a first draft for Knut to rewrite in his own words.

import type { Lang } from "./langs";
import { TRIP_ROUTES, type TripWay } from "../../../agent/lib/trip-routes";
import { RISK_HOURS, type Ranking } from "../../../agent/lib/rank-ways";

export type RouteLang = "nb" | "en";
export const ROUTE_LANGS: RouteLang[] = ["nb", "en"];
export const isRouteLang = (l: Lang): l is RouteLang => l === "nb" || l === "en";
export const ROUTE_PATH: Record<RouteLang, string> = { nb: "/rute/", en: "/en/route/" };

interface WayWords {
  /** What a way with no pass is called after its road number, as in "E16 gjennom tunnelene". */
  label?: Record<RouteLang, string>;
  via: Record<RouteLang, string>;
}
export interface Crossing extends TripWay, WayWords {}

export interface Route {
  slug: string;
  name: Record<RouteLang, string>;
  crossings: Crossing[];
  guide: Record<RouteLang, string[]>;
}

interface RouteWords {
  name: Record<RouteLang, string>;
  /** The words for each way, by its road (trip-routes.ts). */
  ways: Record<string, WayWords>;
  guide: Record<RouteLang, string[]>;
}

const WORDS: Record<string, RouteWords> = {
  "oslo-bergen": {
    name: { nb: "Oslo–Bergen", en: "Oslo to Bergen" },
    ways: {
      E16: { via: { nb: "Via Valdres og Lærdalstunnelen", en: "Through Valdres and the Lærdal Tunnel" } },
      Rv52: { via: { nb: "Via Gol og Hemsedal, inn på E16 ved Borlaug og gjennom Lærdalstunnelen", en: "Through Gol and Hemsedal, joining the E16 at Borlaug and going through the Lærdal Tunnel" } },
      Rv7: { via: { nb: "Via Geilo, over vidda og ned til Eidfjord", en: "Through Geilo, across the plateau and down to Eidfjord" } },
      E134: { via: { nb: "Via Kongsberg og Røldal, den sørligste vegen", en: "Through Kongsberg and Røldal, the southernmost road" } },
    },
    guide: {
      nb: [
        "Mellom Oslo og Bergen går det fire veger over fjellet. Når én er stengt eller har kolonnekjøring, er ofte en av de andre åpen. Øverst på siden står de i rekkefølge etter vegstatus og risiko akkurat nå.",
        "E16 over Filefjell og Rv52 over Hemsedalsfjellet går begge gjennom Lærdalstunnelen. Er tunnelen stengt, hjelper det ikke at fjellet er åpent.",
        "Rv7 over Hardangervidda og E134 over Haukelifjell går lenger sør og har ingen felles tunnel med de to andre.",
      ],
      en: [
        "Four roads cross the mountains between Oslo and Bergen. When one is closed or has convoy driving, another is often open. The top of this page puts them in order by road status and risk right now.",
        "The E16 over Filefjell and the Rv52 over Hemsedalsfjellet both go through the Lærdal Tunnel. If the tunnel is closed, an open pass doesn't help.",
        "The Rv7 over Hardangervidda and the E134 over Haukelifjell run further south and share no tunnel with the other two.",
      ],
    },
  },
  "oslo-trondheim": {
    name: { nb: "Oslo–Trondheim", en: "Oslo to Trondheim" },
    ways: {
      E6: { via: { nb: "Via Gudbrandsdalen og over Dovrefjell", en: "Up Gudbrandsdalen and over Dovrefjell" } },
      Rv3: { via: { nb: "Via Østerdalen og over Kvikne, inn på E6 ved Ulsberg", en: "Up Østerdalen and over Kvikne, joining the E6 at Ulsberg" } },
    },
    guide: {
      nb: [
        "Mellom Oslo og Trondheim går det to veger over fjellet: E6 gjennom Gudbrandsdalen over Dovrefjell, og Rv3 gjennom Østerdalen over Kvikne. De møtes ved Ulsberg, så resten av turen til Trondheim er felles.",
        "Er Dovrefjell stengt eller har kolonnekjøring, kan Rv3 være et alternativ, og omvendt. Øverst på siden ser du hvilken som ligger best an akkurat nå. Husk at en omkjøring kan bety en annen ladeplan.",
      ],
      en: [
        "Two roads cross the mountains between Oslo and Trondheim: the E6 up Gudbrandsdalen over Dovrefjell, and the Rv3 up Østerdalen over Kvikne. They meet at Ulsberg, so the rest of the drive to Trondheim is the same.",
        "When Dovrefjell is closed or has convoy driving, the Rv3 can be the way round, and the other way about. The top of this page shows which one looks better right now. Remember that a detour can mean a different charging plan.",
      ],
    },
  },
  "oslo-haugesund": {
    name: { nb: "Oslo–Haugesund", en: "Oslo to Haugesund" },
    ways: {
      E134: { via: { nb: "Via Kongsberg, Haukeli og Røldal", en: "Through Kongsberg, Haukeli and Røldal" } },
      Rv7: { via: { nb: "Via Geilo og Hardangervidda, ned Hardanger og Sørfjorden til Odda, og inn på E134 vest for Røldal", en: "Through Geilo and over Hardangervidda, down Hardanger and the Sørfjord to Odda, joining the E134 west of Røldal" } },
    },
    guide: {
      nb: [
        "E134 over Haukelifjell er den korteste vegen fra Oslo til Haugesund og Karmøy. Vest for Røldal går den også over strekningen Seljestad–Håra, som Statens vegvesen melder som egen fjellovergang.",
        "Er Haukelifjell stengt, er Rv7 over Hardangervidda og videre via Odda den vanlige vegen rundt. Den er lengre, så regn med mer tid og flere ladestopp.",
      ],
      en: [
        "The E134 over Haukelifjell is the shortest road from Oslo to Haugesund and Karmøy. West of Røldal it also crosses the Seljestad–Håra stretch, which Statens vegvesen reports as a pass of its own.",
        "When Haukelifjell is closed, the Rv7 over Hardangervidda and on through Odda is the usual way round. It is longer, so plan for more time and more charging stops.",
      ],
    },
  },
  "bergen-sogndal": {
    name: { nb: "Bergen–Sogndal", en: "Bergen to Sogndal" },
    ways: {
      E16: {
        label: { nb: "gjennom tunnelene", en: "through the tunnels" },
        via: { nb: "Via Voss, Gudvangen, Flåm og Lærdal, så Rv5 med ferja Fodnes–Mannheller", en: "Through Voss, Gudvangen, Flåm and Lærdal, then the Rv5 and the Fodnes–Mannheller ferry" },
      },
      Rv13: { via: { nb: "Via Voss og over Vikafjellet til Vik, så ferja Vangsnes–Hella", en: "Through Voss and over Vikafjellet to Vik, then the Vangsnes–Hella ferry" } },
    },
    guide: {
      nb: [
        "Mellom Bergen og Sogndal kan du kjøre under fjellet eller over det. E16 går gjennom Gudvangatunnelen, Flenjatunnelen og Lærdalstunnelen, uten noen fjellovergang. Er én av tunnelene stengt, er vegen stengt.",
        "Rv13 over Vikafjellet er kortere, men går over fjellet og kan få kolonnekjøring eller stenging i dårlig vær. Begge vegene har en ferje til slutt, så sjekk ferjetidene også.",
      ],
      en: [
        "Between Bergen and Sogndal you can drive under the mountains or over them. The E16 goes through the Gudvanga, Flenja and Lærdal tunnels, with no mountain pass. If one of the tunnels is closed, the road is closed.",
        "The Rv13 over Vikafjellet is shorter, but crosses the mountains and can get convoy driving or a closure in bad weather. Both roads end with a ferry, so check the ferry times too.",
      ],
    },
  },
};

export const ROUTES: Route[] = TRIP_ROUTES.map(({ slug, ways }) => {
  const w = WORDS[slug];
  return { slug, name: w.name, crossings: ways.map((c) => ({ ...c, ...w.ways[c.road] })), guide: w.guide };
});

export const findRoute = (slug: string | undefined) => ROUTES.find((r) => r.slug === slug) ?? null;

/** The routes a pass is part of, for the link on its page. */
export const routesWith = (pass: string, road: string) =>
  ROUTES.filter((r) => r.crossings.some((c) => c.pass?.toLowerCase() === pass.toLowerCase() && c.road === road));

/** A way's name: road and pass, or road and label on a way with no pass. */
export const wayName = (c: { pass?: string | null; road: string; label?: Record<RouteLang, string> | null }, lang: RouteLang) =>
  `${c.road} ${c.pass ?? c.label?.[lang] ?? ""}`.trim();

/** The same way inside a sentence: "Rv52 over Hemsedalsfjellet", "E16 gjennom tunnelene". */
export const wayOver = (c: { pass?: string | null; road: string; label?: Record<RouteLang, string> | null }, lang: RouteLang) =>
  c.pass ? `${c.road} over ${c.pass}` : wayName(c, lang);

/** One way as the pick sentence needs it. The state word is left out for an open road. */
export interface PickWay { name: string; stateWord: string | null; risk: { closure: number; convoy?: number } | null; possibly?: "closed" | "convoy" }
/** What the first sentence on a route page is built from: the ranking and its ways' names and risks. */
export interface PickParts { basis: Ranking["basis"]; about: PickWay[]; someUnknown: boolean; someWithoutRisk: boolean; someClosing: boolean }
export function pickParts(r: Ranking, nameOf: (index: number) => string, stateWord: (state: string) => string): PickParts {
  const about = r.about.map((i): PickWay => {
    const w = r.ways.find((x) => x.index === i)!;
    return { name: nameOf(i), stateWord: w.state === "open" ? null : stateWord(w.state), risk: w.risk, ...(w.possibly ? { possibly: w.possibly } : {}) };
  });
  return { basis: r.basis, about, someUnknown: r.someUnknown, someWithoutRisk: r.someWithoutRisk, someClosing: r.someClosing };
}

/** The worst of several states, for a way that only tunnels can close. */
const RANK: Record<string, number> = { open: 1, unknown: 2, caution: 3, convoy: 4, intermittent_closures: 5, closed: 6, winter_closed: 6 };
export const worstState = (states: string[]) =>
  states.length ? states.reduce((a, b) => ((RANK[b] ?? 2) > (RANK[a] ?? 2) ? b : a)) : "unknown";

const clock = (iso: string, lang: RouteLang) => new Date(iso).toLocaleTimeString(lang === "nb" ? "nb-NO" : "en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
const day = (iso: string, lang: RouteLang) => new Intl.DateTimeFormat(lang === "nb" ? "nb-NO" : "en-GB", { day: "numeric", month: "long", timeZone: "Europe/Oslo" }).format(new Date(iso));
const dec = (n: number, lang: RouteLang) => n.toLocaleString(lang === "nb" ? "nb-NO" : "en-GB", { maximumFractionDigits: 1 });
const list = (items: string[], lang: RouteLang) => new Intl.ListFormat(lang === "nb" ? "nb-NO" : "en-GB", { type: "conjunction" }).format(items);

/** The crossings sorted for the top sentence: names, with the state in brackets for trouble. */
export interface TodayGroups { open: string[]; warning: string[]; trouble: string[]; unknown: string[] }

/** Sort crossings by state for the top sentence. Unknown covers any state the board has no word for. */
export function todayGroups<T extends { state: string }>(
  crossings: T[],
  nameOf: (x: T) => string,
  stateWord: (state: string) => string,
): TodayGroups {
  const g: TodayGroups = { open: [], warning: [], trouble: [], unknown: [] };
  for (const x of crossings) {
    if (x.state === "open") g.open.push(nameOf(x));
    else if (x.state === "caution") g.warning.push(nameOf(x));
    else if (["convoy", "intermittent_closures", "closed", "winter_closed"].includes(x.state)) g.trouble.push(`${nameOf(x)} (${stateWord(x.state)})`);
    else g.unknown.push(nameOf(x));
  }
  return g;
}

/** "Both roads", "all four roads": the route's crossings, counted in words. */
const ALL: Record<RouteLang, Record<number, string>> = {
  nb: { 2: "begge vegene", 3: "alle tre vegene", 4: "alle fire vegene" },
  en: { 2: "both roads", 3: "all three roads", 4: "all four roads" },
};
const withState = (w: PickWay) => (w.stateWord ? `${w.name} (${w.stateWord})` : w.name);
const riskNb = (r: NonNullable<PickWay["risk"]>) => `${r.closure} % for stenging${r.convoy != null ? ` og ${r.convoy} % for kolonnekjøring` : ""}`;
const riskEn = (r: NonNullable<PickWay["risk"]>) => `${r.closure}% for a closure${r.convoy != null ? ` and ${r.convoy}% for convoy driving` : ""}`;
/** Statens vegvesen's own warning, where it gives no number. */
const mayNb = (w: PickWay) => (w.possibly ? ` Statens vegvesen varsler at ${w.name} kan ${w.possibly === "closed" ? "bli stengt" : "få kolonnekjøring"}.` : "");
const mayEn = (w: PickWay) => (w.possibly ? ` Statens vegvesen warns that ${w.name} may ${w.possibly === "closed" ? "close" : "get convoy driving"}.` : "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const routeCopy = {
  nb: {
    title: (name: string) => `${name} med bil om vinteren: fjelloverganger, vær og lading`,
    description: (name: string, n: number) => `Hvilken veg over fjellet mellom ${name.replace("–", " og ")} er åpen nå? Status, beste tid å kjøre over, stigning og hurtigladere for ${ALL.nb[n] ?? "alle vegene"}.`,
    h1: (name: string) => `${name} over fjellet`,
    lead: (n: number) => `${cap(ALL.nb[n] ?? "alle vegene")} over fjellet på ett sted: hva som er åpent nå, når været er best for å kjøre over, hvor høyt det går og hvor du kan hurtiglade før du kjører opp.`,
    todayH: "Hvilken veg i dag?",
    // The first thing on the page: which way looks best right now, or why we don't point to one.
    pick: ({ basis, about, someUnknown, someWithoutRisk, someClosing }: PickParts) => {
      const [a, b] = about;
      const known = someUnknown ? " av vegene vi har status for" : "";
      const names = list(about.map(withState), "nb");
      switch (basis) {
        case "risk": return `Akkurat nå har ${withState(a)} lavest risiko${someWithoutRisk ? " av vegene Statens vegvesen gir en risiko for" : known}: ${riskNb(a.risk!)} de neste ${RISK_HOURS} timene.`;
        case "status": return `Akkurat nå har ${a.name} best status${someClosing ? " av vegene uten varslet stenging" : known}: ${a.stateWord ?? "åpen"}.${a.risk ? ` Risikoen er ${riskNb(a.risk)} de neste ${RISK_HOURS} timene.` : ""}${mayNb(a)}`;
        case "only": return `Akkurat nå er ${withState(a)} den eneste${known || " av vegene"} som ikke er stengt.${a.risk ? ` Risikoen er ${riskNb(a.risk)} de neste ${RISK_HOURS} timene.` : ""}${mayNb(a)}`;
        case "equal": return `Akkurat nå har ${names} omtrent samme risiko. ${about.map((w) => `${w.name} har ${riskNb(w.risk!)}`).join(", ")} de neste ${RISK_HOURS} timene.`;
        case "mixed": return `Akkurat nå er det ingen klar favoritt. ${withState(a)} har ${riskNb(a.risk!)}, og ${withState(b)} har ${riskNb(b.risk!)} de neste ${RISK_HOURS} timene.`;
        case "no_risk": return `Akkurat nå kan vi ikke skille ${names} på risiko, fordi Statens vegvesen ikke gir en risiko i prosent for alle.${about.map(mayNb).join("")}`;
        case "all_closed": return "Akkurat nå er alle vegene stengt.";
        default: return "Akkurat nå vet vi ikke nok om vegene til å si hvilken som ligger best an.";
      }
    },
    basisNote: `Åpne veger kommer først, den med lavest risiko øverst. Risiko for stenging teller dobbelt så mye som risiko for kolonnekjøring. Et varsel teller litt, og mest når det gjelder vær, ras, en ulykke eller et kjøretøy som står. Rekkefølgen sier ikke noe om kjøretid, og Statens vegvesens risiko gjelder bare de neste ${RISK_HOURS} timene.`,
    closedBy: (tunnel: string) => `Vegen er stengt, fordi ${tunnel} er stengt.`,
    planned: (name: string, iso: string) => `${name} stenger kl. ${clock(iso, "nb")}, ifølge trafikkmeldingene fra Statens vegvesen.`,
    // Open, open with a warning, trouble (convoy or closed) and unknown are four different answers.
    today: ({ open, warning, trouble, unknown }: TodayGroups) => {
      const out = [
        open.length ? `${open.length === 1 ? "Åpen" : "Åpne"} nå: ${list(open, "nb")}.` : "",
        warning.length ? `${list(warning, "nb")} er ${warning.length === 1 ? "åpen" : "åpne"}, men Statens vegvesen har ${warning.length === 1 ? "et varsel" : "varsler"} der.` : "",
        trouble.length ? `${list(trouble, "nb")} ${open.length || warning.length ? "har problemer" : `er ikke ${trouble.length === 1 ? "åpen" : "åpne"} nå`}.` : "",
        unknown.length ? `Vi vet ikke status for ${list(unknown, "nb")} akkurat nå.` : "",
      ];
      return out.filter(Boolean).join(" ");
    },
    read: (iso: string) => `Sist sjekket kl. ${clock(iso, "nb")}.`,
    fromLog: (iso: string) => `Vi fikk ikke hentet status fra Statens vegvesen akkurat nå. Dette er statusen loggen vår så kl. ${clock(iso, "nb")}.`,
    bestNone: "Vi fikk ikke hentet værvarselet langs vegen akkurat nå.",
    lastKnown: "Sist kjent",
    topNone: "Vi fikk ikke hentet stigningen akkurat nå.",
    chargersNone: "Vi fikk ikke hentet hurtigladerne her akkurat nå. Prøv igjen om litt.",
    via: "Vegen",
    status: "Status nå",
    risk: (closure: number | undefined, convoy: number | undefined, hours: number) => {
      const parts = [closure != null ? `${closure} % for stenging` : "", convoy != null ? `${convoy} % for kolonnekjøring` : ""].filter(Boolean);
      return parts.length ? `Statens vegvesens risiko de neste ${hours} timene: ${list(parts, "nb")}.` : "";
    },
    best: "Beste tid på toppen",
    top: (m: number) => `Høyeste punkt ${dec(m, "nb")} moh.`,
    winter: (s: { closures: number; convoys: number; longestClosedH: number | null; since: string }) =>
      `Siden ${day(s.since, "nb")}: ${s.closures} ${s.closures === 1 ? "stenging" : "stenginger"} og ${s.convoys} ${s.convoys === 1 ? "periode" : "perioder"} med kolonnekjøring${s.longestClosedH != null ? `, lengste stenging ${dec(s.longestClosedH, "nb")} timer` : ""}.`,
    tunnelsOnly: "Ingen fjellovergang på denne vegen. Den er åpen når alle tunnelene er åpne.",
    passLink: (name: string) => `Alt om ${name}`,
    chargersH: "Hurtigladere nær fjellet",
    chargersLead: (km: number) => `Offentlige ladestasjoner med minst 50 kW innen ${km} km fra hver ende av fjellovergangen, eller fra midten der vi ikke vet hvor den starter og slutter, nærmest først. Avstanden er i luftlinje, ikke langs vegen. På en veg uten fjellovergang leter vi rundt tunnelene.`,
    charger: (c: { maxKw: number; fastPoints: number; km: number }) => `opptil ${c.maxKw} kW, ${c.fastPoints} ${c.fastPoints === 1 ? "hurtigpunkt" : "hurtigpunkter"}, ${dec(c.km, "nb")} km unna`,
    open24h: "døgnåpen",
    noChargers: "Ingen offentlige hurtigladere i nærheten ifølge NOBIL.",
    chargersSource: "Kilde: [NOBIL](https://info.nobil.no/api) fra Enova, CC BY 4.0. Sjekk at laderen virker før du regner med den.",
    guideH: "Slik velger du veg",
    historyNote: "Tellingen starter da vi begynte å logge, 11. desember 2026. Hull i loggen kan få en stenging til å se lengre ut.",
    askH: "Spør assistenten din",
    ask: "Med vegmcp i ChatGPT eller Claude får du svaret i samtalen, med de samme dataene som på denne siden.",
    prompts: (name: string) => [
      `Hvilken veg over fjellet er best mellom ${name.replace("–", " og ")} i morgen tidlig?`,
      `Jeg kjører elbil fra ${name.split("–")[0]} i ettermiddag. Hvilken fjellovergang bør jeg velge, og hvor lader jeg før fjellet?`,
    ],
    askCta: "Legg til vegmcp i ChatGPT eller Claude",
    caution: "Siden sier ikke at det er trygt å kjøre. Stenginger kan komme på kort varsel. Sjekk [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) eller ring 175 før du drar, og ha med vinterutstyr.",
    credit: "Inneholder data under NLOD tilgjengeliggjort av Statens vegvesen. Historikken er satt sammen av vegmcp. Værvarselet er fra",
    nobilCredit: "Ladestasjoner: NOBIL fra Enova, CC BY 4.0.",
    climbCredit: "Høyder fra NVDB, Statens vegvesen, NLOD.",
    home: "Til forsiden",
    partOf: (name: string) => `Del av ruta ${name}`,
  },
  en: {
    title: (name: string) => `${name} by car in winter: mountain passes, weather and charging`,
    description: (name: string, n: number) => `Which road over the mountains from ${name} is open now? Status, the best time to cross, the climb and fast chargers for ${ALL.en[n] ?? "every road"}.`,
    h1: (name: string) => `${name} over the mountains`,
    lead: (n: number) => `${cap(ALL.en[n] ?? "every road")} over the mountains in one place: what's open now, when the weather is best for crossing, how high each goes and where to fast-charge before you climb.`,
    todayH: "Which way today?",
    pick: ({ basis, about, someUnknown, someWithoutRisk, someClosing }: PickParts) => {
      const [a, b] = about;
      const known = someUnknown ? " of the roads we have a status for" : "";
      const names = list(about.map(withState), "en");
      switch (basis) {
        case "risk": return `Right now, ${withState(a)} has the lowest risk${someWithoutRisk ? " of the roads Statens vegvesen gives a risk for" : known}: ${riskEn(a.risk!)} in the next ${RISK_HOURS} hours.`;
        case "status": return `Right now, ${a.name} has the best status${someClosing ? " of the roads without a planned closure" : known}: ${a.stateWord ?? "open"}.${a.risk ? ` The risk is ${riskEn(a.risk)} in the next ${RISK_HOURS} hours.` : ""}${mayEn(a)}`;
        case "only": return `Right now, ${withState(a)} is the only one${known || " of the roads"} that isn't closed.${a.risk ? ` The risk is ${riskEn(a.risk)} in the next ${RISK_HOURS} hours.` : ""}${mayEn(a)}`;
        case "equal": return `Right now, ${names} have about the same risk. ${about.map((w) => `${w.name} has ${riskEn(w.risk!)}`).join(", ")} in the next ${RISK_HOURS} hours.`;
        case "mixed": return `Right now there is no clear favourite. ${withState(a)} has ${riskEn(a.risk!)}, and ${withState(b)} has ${riskEn(b.risk!)} in the next ${RISK_HOURS} hours.`;
        case "no_risk": return `Right now we can't tell ${names} apart on risk, because Statens vegvesen doesn't give a risk in percent for all of them.${about.map(mayEn).join("")}`;
        case "all_closed": return "Right now, every road is closed.";
        default: return "Right now we don't know enough about the roads to say which one looks best.";
      }
    },
    basisNote: `Open roads come first, the one with the lowest risk on top. The risk of a closure counts twice as much as the risk of convoy driving. A warning counts a little, and most when it is about weather, a slide, an accident or a stopped vehicle. The order says nothing about driving time, and Statens vegvesen's risk covers only the next ${RISK_HOURS} hours.`,
    closedBy: (tunnel: string) => `The road is closed, because ${tunnel} is closed.`,
    planned: (name: string, iso: string) => `${name} closes at ${clock(iso, "en")} Norwegian time, according to Statens vegvesen's traffic messages.`,
    today: ({ open, warning, trouble, unknown }: TodayGroups) => {
      const out = [
        open.length ? `Open now: ${list(open, "en")}.` : "",
        warning.length ? `${list(warning, "en")} ${warning.length === 1 ? "is" : "are"} open, but Statens vegvesen has ${warning.length === 1 ? "a warning" : "warnings"} out.` : "",
        trouble.length ? `${list(trouble, "en")} ${open.length || warning.length ? (trouble.length === 1 ? "has" : "have") + " problems" : (trouble.length === 1 ? "is" : "are") + " not open now"}.` : "",
        unknown.length ? `We don't know the status of ${list(unknown, "en")} right now.` : "",
      ];
      return out.filter(Boolean).join(" ");
    },
    read: (iso: string) => `Last checked at ${clock(iso, "en")}.`,
    fromLog: (iso: string) => `We couldn't get the status from Statens vegvesen just now. This is the status our log saw at ${clock(iso, "en")}.`,
    bestNone: "We couldn't get the weather forecast along the road just now.",
    lastKnown: "Last known",
    topNone: "We couldn't get the climb just now.",
    chargersNone: "We couldn't get the fast chargers here just now. Try again shortly.",
    via: "The road",
    status: "Status now",
    risk: (closure: number | undefined, convoy: number | undefined, hours: number) => {
      const parts = [closure != null ? `${closure}% for a closure` : "", convoy != null ? `${convoy}% for convoy driving` : ""].filter(Boolean);
      return parts.length ? `Statens vegvesen's risk over the next ${hours} hours: ${list(parts, "en")}.` : "";
    },
    best: "Best time on top",
    top: (m: number) => `Highest point ${dec(m, "en")} m above sea level.`,
    winter: (s: { closures: number; convoys: number; longestClosedH: number | null; since: string }) =>
      `Since ${day(s.since, "en")}: ${s.closures} ${s.closures === 1 ? "closure" : "closures"} and ${s.convoys} ${s.convoys === 1 ? "period" : "periods"} of convoy driving${s.longestClosedH != null ? `, longest closure ${dec(s.longestClosedH, "en")} hours` : ""}.`,
    tunnelsOnly: "No mountain pass on this road. It is open when all the tunnels are open.",
    passLink: (name: string) => `All about ${name}`,
    chargersH: "Fast chargers near the pass",
    chargersLead: (km: number) => `Public charging stations with at least 50 kW within ${km} km of either end of each pass, or of its middle where we don't know where it starts and ends, nearest first. Distances are in a straight line, not along the road. On a road with no pass, we look around the tunnels.`,
    charger: (c: { maxKw: number; fastPoints: number; km: number }) => `up to ${c.maxKw} kW, ${c.fastPoints} fast ${c.fastPoints === 1 ? "point" : "points"}, ${dec(c.km, "en")} km away`,
    open24h: "open 24 hours",
    noChargers: "No public fast chargers nearby, according to NOBIL.",
    chargersSource: "Source: [NOBIL](https://info.nobil.no/api) by Enova, CC BY 4.0. Check that a charger works before you count on it.",
    guideH: "How to choose a road",
    historyNote: "The count starts when our log began, on 11 December 2026. Gaps in the log can make a closure look longer.",
    askH: "Ask your assistant",
    ask: "With vegmcp in ChatGPT or Claude you get the answer in the chat, from the same data as this page.",
    prompts: (name: string) => [
      `Which road over the mountains is best from ${name.replace(" to ", " to ")} tomorrow morning?`,
      `I'm driving an EV from ${name.split(" to ")[0]} this afternoon. Which mountain pass should I take, and where do I charge before it?`,
    ],
    askCta: "Add vegmcp to ChatGPT or Claude",
    caution: "This page doesn't say it's safe to drive. Closures can come at short notice. Check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or call 175 before you leave, and bring winter gear.",
    credit: "Contains data under NLOD made available by Statens vegvesen (the Norwegian Public Roads Administration). The history is compiled by vegmcp. The weather forecast is from",
    nobilCredit: "Charging stations: NOBIL by Enova, CC BY 4.0.",
    climbCredit: "Heights from NVDB, Statens vegvesen, NLOD.",
    home: "To the front page",
    partOf: (name: string) => `Part of the route ${name}`,
  },
};
