// Copy for the parts of the winter driving guide worked out from our own data (lib/winter.ts):
// this winter on the passes, daylight today, and fast charger to fast charger over the busiest
// passes. Norwegian is the original; English, Polish and Lithuanian are translated with AI.
import type { Lang } from "./langs";
import { decimal } from "./langs";
import type { DayPart } from "../lib/winter";

export interface WinterLive {
  recordH: string;
  recordLead: (since: string, total: number) => string;
  recordCols: [string, string, string, string, string];
  part: Record<DayPart, string>;
  partLine: (part: string) => string;
  partNone: string;
  /** Passes that have closed overnight again and again, named, with the reason they're left out above. */
  nightLine: (names: string) => string;
  and: string;
  recordNote: string;
  recordSource: string;
  daylightH: string;
  daylightLead: (date: string) => string;
  daylightCols: [string, string, string, string];
  polar: (name: string) => string;
  daylightNote: string;
  gapH: string;
  gapLead: string;
  gapCols: [string, string, string];
  atLeast: (km: number) => string;
  gapNote: string;
  hours: (h: number) => string;
  span: (minutes: number) => string;
}

const span = (h: string, m: string) => (minutes: number) => {
  const hh = Math.floor(minutes / 60), mm = minutes % 60;
  return mm ? `${hh} ${h} ${mm} ${m}` : `${hh} ${h}`;
};

export const winterLive: Record<Lang, WinterLive> = {
  nb: {
    recordH: "Denne vinteren på fjellet",
    recordLead: (since, total) => `Siden vi begynte å logge ${since}, har fjelloverganger stengt ${total} ganger. Dette er de som oftest har stengt eller hatt kolonnekjøring, og hvor lenge det vanligvis varte.`,
    recordCols: ["Fjellovergang", "Stengt", "Varte vanligvis", "Kolonne", "Varte vanligvis"],
    part: { night: "om natten, mellom kl. 0 og 6", morning: "om morgenen, mellom kl. 6 og 12", afternoon: "om ettermiddagen, mellom kl. 12 og 18", evening: "om kvelden, mellom kl. 18 og 24" },
    partLine: (part) => `Flest stenginger begynte ${part}.`,
    partNone: "Stengingene har begynt til alle tider av døgnet.",
    nightLine: (names) => `Disse har stengt om kvelden og åpnet igjen morgenen etter minst tre ganger, så regn med at de kan være stengt om natten: ${names}. Slike nattestenginger er ikke talt med over.`,
    and: "og",
    recordNote: "Varigheten er medianen for stenginger og kolonner som er over. Loggen er ung, så tallene er grove. Hver fjellovergang har mer på sin egen side.",
    recordSource: "vår logg av Statens vegvesens status",
    daylightH: "Dagslys i dag",
    daylightLead: (date) => `Mørket kommer tidlig, og over fjellet er det sjelden lys langs vegen. Slik er dagslyset ${date}, i norsk tid, fra sør til nord.`,
    daylightCols: ["Fjellovergang", "Sola opp", "Sola ned", "Lyst nok til å se vegen"],
    polar: (name) => `Ved ${name} står ikke sola opp i dag, men det er noen timer med skumring midt på dagen.`,
    daylightNote: "Kjør over fjellet i de lyse timene hvis du kan. Lyst nok betyr at sola står mindre enn 6 grader under horisonten. Tidene er regnet ut fra solas høyde og kan bomme med et par minutter.",
    gapH: "Fra lader til lader over fjellet",
    gapLead: "Med elbil teller ikke lengden på fjellovergangen, men avstanden fra den siste hurtigladeren før fjellet til den første etter. Slik er den over fjellovergangene flest kjører, og hvor lang rekkevidde bilen bør ha på papiret for å klare det i kulda.",
    gapCols: ["Fjellovergang", "Lader til lader", "WLTP-rekkevidde å planlegge for"],
    atLeast: (km) => `minst ${km} km`,
    gapNote: "Avstanden er vegen over fjellet pluss luftlinjen til nærmeste hurtiglader på 50 kW eller mer ved hver ende, så den virkelige kjøreavstanden er litt lengre. Rekkevidden er regnet med NAFs snitt på 38 prosent kortere rekkevidde om vinteren, og med en femdel av batteriet igjen når du kommer fram, siden en lader kan være opptatt eller ute av drift. Bakken opp til fjellet bruker mer strøm i tillegg.",
    hours: (h) => `${decimal(h, "nb")} t`,
    span: span("t", "min"),
  },
  en: {
    recordH: "This winter on the passes",
    recordLead: (since, total) => `Since our log began on ${since}, mountain passes have closed ${total} times. These are the ones that closed or had convoy driving most often, and how long it usually lasted.`,
    recordCols: ["Pass", "Closed", "Usually lasted", "Convoy", "Usually lasted"],
    part: { night: "at night, between midnight and 6 am", morning: "in the morning, between 6 am and noon", afternoon: "in the afternoon, between noon and 6 pm", evening: "in the evening, between 6 pm and midnight" },
    partLine: (part) => `Most closings began ${part}.`,
    partNone: "Closings have begun at every time of day.",
    nightLine: (names) => `These have closed in the evening and opened again the next morning at least three times, so expect them to be closed at night: ${names}. Those night closings aren't counted above.`,
    and: "and",
    recordNote: "How long it lasted is the median of the closings and convoys that have ended. Our log is young, so the numbers are rough. Each pass has more on its own page.",
    recordSource: "our log of Statens vegvesen's status",
    daylightH: "Daylight today",
    daylightLead: (date) => `It gets dark early, and the roads over the mountains are rarely lit. This is the daylight on ${date}, in Norwegian time, from south to north.`,
    daylightCols: ["Pass", "Sunrise", "Sunset", "Light enough to see the road"],
    polar: (name) => `At ${name} the sun doesn't rise today, but there are a few hours of twilight around midday.`,
    daylightNote: "Drive over the mountains in the light hours if you can. Light enough means the sun is less than 6 degrees below the horizon. The times are worked out from the sun's position and can be a couple of minutes off.",
    gapH: "Charger to charger over the mountains",
    gapLead: "In an EV, what counts isn't the length of the pass but the distance from the last fast charger before it to the first one after. This is that distance over the busiest passes, and the rated range your car needs to cover it in the cold.",
    gapCols: ["Pass", "Charger to charger", "WLTP range to plan for"],
    atLeast: (km) => `at least ${km} km`,
    gapNote: "The distance is the road over the pass plus the straight line to the nearest fast charger of 50 kW or more at each end, so the real drive is a little longer. The range uses NAF's average of 38 percent less range in winter, with a fifth of the battery left when you arrive, since a charger can be busy or out of order. The climb up to the pass uses more power on top.",
    hours: (h) => `${decimal(h, "en")} h`,
    span: span("h", "min"),
  },
  pl: {
    recordH: "Ta zima na przełęczach",
    recordLead: (since, total) => `Od początku naszego zapisu ${since} przełęcze były zamykane ${total} razy. Oto te, które najczęściej były zamknięte lub miały przejazd w konwoju, i jak długo to zwykle trwało.`,
    recordCols: ["Przełęcz", "Zamknięta", "Zwykle trwało", "Konwój", "Zwykle trwało"],
    part: { night: "w nocy, między północą a 6:00", morning: "rano, między 6:00 a 12:00", afternoon: "po południu, między 12:00 a 18:00", evening: "wieczorem, między 18:00 a północą" },
    partLine: (part) => `Najwięcej zamknięć zaczęło się ${part}.`,
    partNone: "Zamknięcia zaczynały się o każdej porze doby.",
    nightLine: (names) => `Te przełęcze co najmniej trzy razy zamknięto wieczorem i otwarto następnego ranka, więc licz się z tym, że w nocy mogą być zamknięte: ${names}. Tych nocnych zamknięć nie liczymy powyżej.`,
    and: "i",
    recordNote: "Czas trwania to mediana zamknięć i konwojów, które się skończyły. Nasz zapis jest młody, więc liczby są przybliżone. Każda przełęcz ma więcej na swojej stronie.",
    recordSource: "nasz zapis statusu Statens vegvesen",
    daylightH: "Światło dzienne dziś",
    daylightLead: (date) => `Ciemno robi się wcześnie, a drogi przez góry rzadko są oświetlone. Tak wygląda światło dzienne ${date}, według czasu norweskiego, z południa na północ.`,
    daylightCols: ["Przełęcz", "Wschód słońca", "Zachód słońca", "Na tyle jasno, by widzieć drogę"],
    polar: (name) => `Przy ${name} słońce dziś nie wschodzi, ale w środku dnia jest kilka godzin zmierzchu.`,
    daylightNote: "Jeśli możesz, przejeżdżaj przez góry w jasnych godzinach. Na tyle jasno oznacza, że słońce jest mniej niż 6 stopni pod horyzontem. Czasy są obliczone z położenia słońca i mogą się różnić o kilka minut.",
    gapH: "Od ładowarki do ładowarki przez góry",
    gapLead: "W aucie elektrycznym liczy się nie długość przełęczy, lecz odległość od ostatniej szybkiej ładowarki przed nią do pierwszej za nią. Oto ta odległość na najczęściej uczęszczanych przełęczach i zasięg katalogowy, którego auto potrzebuje, by ją pokonać na mrozie.",
    gapCols: ["Przełęcz", "Od ładowarki do ładowarki", "Zasięg WLTP do planowania"],
    atLeast: (km) => `co najmniej ${km} km`,
    gapNote: "Odległość to droga przez przełęcz plus linia prosta do najbliższej szybkiej ładowarki o mocy co najmniej 50 kW na każdym końcu, więc prawdziwa trasa jest nieco dłuższa. Zasięg liczymy według średniej NAF, czyli 38 procent mniej zimą, z jedną piątą baterii na miejscu, bo ładowarka może być zajęta lub nieczynna. Podjazd na przełęcz zużywa dodatkowo więcej energii.",
    hours: (h) => `${decimal(h, "pl")} godz.`,
    span: span("godz.", "min"),
  },
  lt: {
    recordH: "Ši žiema perėjose",
    recordLead: (since, total) => `Nuo tada, kai ${since} pradėjome registruoti, perėjos buvo uždarytos ${total} kartus. Štai tos, kurios dažniausiai buvo uždarytos arba kuriose važiuota kolona, ir kiek tai paprastai truko.`,
    recordCols: ["Perėja", "Uždaryta", "Paprastai truko", "Kolona", "Paprastai truko"],
    part: { night: "naktį, nuo vidurnakčio iki 6 val.", morning: "rytą, nuo 6 iki 12 val.", afternoon: "po pietų, nuo 12 iki 18 val.", evening: "vakare, nuo 18 val. iki vidurnakčio" },
    partLine: (part) => `Daugiausia uždarymų prasidėjo ${part}${part.endsWith(".") ? "" : "."}`,
    partNone: "Uždarymai prasidėdavo bet kuriuo paros metu.",
    nightLine: (names) => `Šios perėjos bent tris kartus buvo uždarytos vakare ir vėl atidarytos kitą rytą, todėl tikėkitės, kad naktį jos gali būti uždarytos: ${names}. Šie naktiniai uždarymai aukščiau neskaičiuojami.`,
    and: "ir",
    recordNote: "Trukmė yra pasibaigusių uždarymų ir kolonų mediana. Mūsų registras jaunas, todėl skaičiai apytiksliai. Kiekviena perėja turi daugiau savo puslapyje.",
    recordSource: "mūsų Statens vegvesen būsenos registras",
    daylightH: "Dienos šviesa šiandien",
    daylightLead: (date) => `Sutemsta anksti, o keliai per kalnus retai apšviesti. Tokia dienos šviesa ${date} Norvegijos laiku, nuo pietų iki šiaurės.`,
    daylightCols: ["Perėja", "Saulėtekis", "Saulėlydis", "Pakankamai šviesu matyti kelią"],
    polar: (name) => `Prie ${name} saulė šiandien nepateka, bet vidurdienį būna kelios prieblandos valandos.`,
    daylightNote: "Jei galite, per kalnus važiuokite šviesiu paros metu. Pakankamai šviesu reiškia, kad saulė yra mažiau nei 6 laipsniais žemiau horizonto. Laikai apskaičiuoti pagal saulės padėtį ir gali skirtis keliomis minutėmis.",
    gapH: "Nuo įkroviklio iki įkroviklio per kalnus",
    gapLead: "Elektromobiliu svarbu ne perėjos ilgis, o atstumas nuo paskutinio greitojo įkroviklio prieš ją iki pirmojo už jos. Štai tas atstumas per dažniausiai važiuojamas perėjas ir nominali rida, kurios automobiliui reikia jį įveikti šaltyje.",
    gapCols: ["Perėja", "Nuo įkroviklio iki įkroviklio", "WLTP rida planavimui"],
    atLeast: (km) => `bent ${km} km`,
    gapNote: "Atstumas yra kelias per perėją ir tiesi linija iki artimiausio bent 50 kW greitojo įkroviklio kiekviename gale, todėl tikrasis kelias šiek tiek ilgesnis. Rida apskaičiuota pagal NAF vidurkį, 38 procentais trumpesnę žiemą, atvykus su penktadaliu baterijos, nes įkroviklis gali būti užimtas ar neveikti. Įkalnė į perėją dar papildomai naudoja daugiau energijos.",
    hours: (h) => `${decimal(h, "lt")} val.`,
    span: span("val.", "min."),
  },
};
