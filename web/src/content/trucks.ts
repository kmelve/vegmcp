// The truck driver pages (/lastebil/, /en/trucks/, /pl/ciezarowki/, /lt/sunkvezimiai/) and the
// heavy vehicles section on pass pages. The rules themselves, with their sources, live in
// agent/lib/heavy-rules.ts so the pages and the heavy_vehicles tool say the same thing.
// Statens vegvesen's traffic messages are never translated here: their terms say not to.
import type { HeavyLang } from "../../../agent/lib/heavy-rules";
import type { Lang } from "./copy";

export const TRUCK_PATH: Record<HeavyLang, string> = { nb: "/lastebil/", en: "/en/trucks/", pl: "/pl/ciezarowki/", lt: "/lt/sunkvezimiai/" };
/** Each language named in itself, for the language links. */
export const LANG_NAME: Record<HeavyLang, string> = { nb: "Norsk", en: "English", pl: "Polski", lt: "Lietuvių" };
/** The language of the site around the page (header, footer, pass list): each page's own. */
export const CHROME: Record<HeavyLang, Lang> = { nb: "nb", en: "en", pl: "pl", lt: "lt" };

export interface TruckPage {
  title: string;
  description: string;
  h1: string;
  lead: string;
  langsLabel: string;
  rulesH: string;
  source: string;
  guide: string;
  passesH: string;
  passes: string;
  passesLink: string;
  askH: string;
  ask: string;
  prompts: string[];
  messagesH: string;
  messages: string;
  whyH: string;
  why: string;
  back: string;
}

export const trucks: Record<HeavyLang, TruckPage> = {
  nb: {
    title: "Tunge kjøretøy om vinteren: kjettinger, dekk og kolonne | vegmcp",
    description: "Vinterreglene for lastebiler og busser over 3500 kg i Norge, med lenke til Statens vegvesens side for hver regel.",
    h1: "Tunge kjøretøy om vinteren",
    lead: "Reglene for kjettinger, dekk og kolonnekjøring for kjøretøy over 3500 kg, kort fortalt. Hver regel lenker til siden hos Statens vegvesen den kommer fra.",
    langsLabel: "Les på",
    rulesH: "Reglene",
    source: "Kilde",
    guide: "Hele teksten står i Statens vegvesens Truckers guide:",
    passesH: "Vekt, lengde og høyde over fjellet",
    passes: "Siden til hver fjellovergang viser vektklassen, det lengste vogntoget som er tillatt og den laveste tunnelen eller brua, fra NVDB, Statens vegvesens vegdatabase. Veglistene er forskriften og gjelder alltid foran det.",
    passesLink: "Se fjelloverganger",
    askH: "Spør assistenten",
    ask: "Med vegmcp i assistenten din kan du spørre om dette på ditt eget språk. Svaret lenker alltid til kildene.",
    prompts: ["Hvor mange kjettinger trenger vogntoget mitt over Haukelifjell?", "Er det kolonnekjøring for tunge kjøretøy over Strynefjellet nå?"],
    messagesH: "Trafikkmeldingene er på norsk",
    messages: "Meldingene fra Statens vegvesen står på norsk, slik de ble publisert. Vilkårene deres sier at de ikke skal oversettes. Ring 175 for trafikkinformasjon på engelsk.",
    whyH: "Hvorfor disse språkene",
    why: "Polske og litauiske lastebiler frakter mest gods innenlands i Norge av de utenlandske, ifølge [SSB](https://www.ssb.no/transport-og-reiseliv/landtransport/statistikk/godstransport-med-lastebil/artikler/mer-gods-transportert-av-utenlandske-lastebiler). Statens vegvesens Truckers guide finnes på 12 språk.",
    back: "Til forsiden",
  },
  en: {
    title: "Heavy vehicles in winter: chains, tyres and convoys | vegmcp",
    description: "Norway's winter rules for trucks and buses over 3,500 kg, each linked to the Statens vegvesen page it comes from.",
    h1: "Heavy vehicles in winter",
    lead: "Norway's rules on chains, tyres and convoy driving for vehicles over 3,500 kg, in short. Each rule links to the Statens vegvesen page it comes from.",
    langsLabel: "Read in",
    rulesH: "The rules",
    source: "Source",
    guide: "The full text is in Statens vegvesen's Trucker's guide:",
    passesH: "Weight, length and height over the passes",
    passes: "Each mountain pass page shows the weight class, the longest vehicle allowed and the lowest tunnel or bridge, from NVDB, Statens vegvesen's road database. The road lists are the regulation and always come first.",
    passesLink: "See the mountain passes",
    askH: "Ask your assistant",
    ask: "With vegmcp in your assistant you can ask about this in your own language. The answer always links its sources.",
    prompts: ["How many chains does my truck and trailer need over Haukelifjell?", "Is there convoy driving for heavy vehicles over Strynefjellet right now?"],
    messagesH: "Traffic messages are in Norwegian",
    messages: "Statens vegvesen's messages are shown in Norwegian, as published. Their terms say not to translate them. Call 175 for traffic information in English.",
    whyH: "Why these languages",
    why: "Polish and Lithuanian trucks carry the most goods inside Norway of all foreign trucks, according to [SSB](https://www.ssb.no/transport-og-reiseliv/landtransport/statistikk/godstransport-med-lastebil/artikler/mer-gods-transportert-av-utenlandske-lastebiler). Statens vegvesen's Trucker's guide comes in 12 languages.",
    back: "Back to the front page",
  },
  pl: {
    title: "Pojazdy ciężkie zimą w Norwegii: łańcuchy, opony i konwoje | vegmcp",
    description: "Norweskie przepisy zimowe dla ciężarówek i autobusów powyżej 3500 kg, każdy z linkiem do strony Statens vegvesen.",
    h1: "Pojazdy ciężkie zimą",
    lead: "Norweskie przepisy o łańcuchach, oponach i jeździe w konwoju dla pojazdów powyżej 3500 kg, w skrócie. Każdy przepis ma link do strony Statens vegvesen, z której pochodzi.",
    langsLabel: "Czytaj po",
    rulesH: "Przepisy",
    source: "Źródło",
    guide: "Pełny tekst jest w Trucker's guide od Statens vegvesen:",
    passesH: "Masa, długość i wysokość na przełęczach",
    passes: "Strona każdej przełęczy pokazuje klasę drogi, największą dopuszczalną długość pojazdu i najniższy tunel lub most, z NVDB, bazy danych drogowych Statens vegvesen. Wykazy dróg są przepisem i zawsze mają pierwszeństwo.",
    passesLink: "Zobacz przełęcze",
    askH: "Zapytaj asystenta",
    ask: "Z vegmcp w swoim asystencie możesz zapytać o to po polsku. Odpowiedź zawsze podaje źródła.",
    prompts: ["Ile łańcuchów potrzebuje mój zestaw na Haukelifjell?", "Czy na Strynefjellet jest teraz jazda w konwoju dla pojazdów ciężkich?"],
    messagesH: "Komunikaty drogowe są po norwesku",
    messages: "Komunikaty Statens vegvesen są pokazane po norwesku, tak jak je opublikowano. Ich warunki mówią, że nie wolno ich tłumaczyć. Informacja drogowa po angielsku: zadzwoń pod 175.",
    whyH: "Dlaczego te języki",
    why: "Według [SSB](https://www.ssb.no/transport-og-reiseliv/landtransport/statistikk/godstransport-med-lastebil/artikler/mer-gods-transportert-av-utenlandske-lastebiler) polskie i litewskie ciężarówki przewożą w Norwegii najwięcej towarów spośród ciężarówek zagranicznych. Trucker's guide od Statens vegvesen jest dostępny w 12 językach.",
    back: "Strona główna",
  },
  lt: {
    title: "Sunkiosios transporto priemonės žiemą Norvegijoje: grandinės, padangos ir kolonos | vegmcp",
    description: "Norvegijos žiemos taisyklės sunkvežimiams ir autobusams, sveriantiems daugiau kaip 3500 kg, kiekviena su nuoroda į Statens vegvesen puslapį.",
    h1: "Sunkiosios transporto priemonės žiemą",
    lead: "Trumpai apie Norvegijos taisykles dėl grandinių, padangų ir važiavimo kolonoje transporto priemonėms, sveriančioms daugiau kaip 3500 kg. Kiekviena taisyklė turi nuorodą į Statens vegvesen puslapį, iš kurio ji paimta.",
    langsLabel: "Skaityti",
    rulesH: "Taisyklės",
    source: "Šaltinis",
    guide: "Visas tekstas yra Statens vegvesen Trucker's guide:",
    passesH: "Masė, ilgis ir aukštis perėjose",
    passes: "Kiekvienos kalnų perėjos puslapyje rodoma kelio klasė, ilgiausia leistina transporto priemonė ir žemiausias tunelis ar tiltas iš NVDB, Statens vegvesen kelių duomenų bazės. Kelių sąrašai yra teisės aktas ir visada turi pirmenybę.",
    passesLink: "Žiūrėti perėjas",
    askH: "Paklauskite asistento",
    ask: "Su vegmcp savo asistente galite apie tai klausti lietuviškai. Atsakyme visada nurodomi šaltiniai.",
    prompts: ["Kiek grandinių reikia mano junginiui per Haukelifjell?", "Ar dabar per Strynefjellet sunkiosios transporto priemonės važiuoja kolonoje?"],
    messagesH: "Eismo pranešimai yra norvegų kalba",
    messages: "Statens vegvesen pranešimai rodomi norvegiškai, taip, kaip buvo paskelbti. Jų sąlygos draudžia juos versti. Eismo informacija anglų kalba: skambinkite 175.",
    whyH: "Kodėl šios kalbos",
    why: "Pasak [SSB](https://www.ssb.no/transport-og-reiseliv/landtransport/statistikk/godstransport-med-lastebil/artikler/mer-gods-transportert-av-utenlandske-lastebiler), lenkų ir lietuvių sunkvežimiai Norvegijos viduje perveža daugiausia krovinių iš visų užsienio sunkvežimių. Statens vegvesen Trucker's guide yra 12 kalbų.",
    back: "Pradžios puslapis",
  },
};

/** The heavy vehicles section on a pass page (nb and en, like the rest of the page). */
export const passHeavy: Record<Lang, {
  h: string;
  status: string;
  weight: string;
  length: string;
  height: string;
  noHeight: string;
  winter: (cls: string, from?: string, to?: string) => string;
  rulesLink: string;
  source: string;
  roadLists: string;
  credit: string;
}> = {
  nb: {
    h: "Tunge kjøretøy",
    status: "Status for tunge kjøretøy",
    weight: "Største totalvekt",
    length: "Lengste vogntog",
    height: "Laveste høyde",
    noHeight: "Ingen høydebegrensning funnet",
    winter: (cls, from, to) => `Vinterklasse ${cls}${from ? ` fra ${from}` : ""}${to ? ` til ${to}` : ""}.`,
    rulesLink: "Alle reglene for tunge kjøretøy, også på polsk og litauisk",
    source: "Vegdata fra [NVDB](https://nvdb.no/), Statens vegvesens vegdatabase. [Veglistene](https://www.vegvesen.no/kjoretoy/yrkestransport/veglister-og-dispensasjoner/riks-fylkes-og-kommunale-veger/) er forskriften og gjelder alltid foran.",
    roadLists: "Veglistene",
    credit: "Vegdata fra NVDB under NLOD, tilgjengeliggjort av Statens vegvesen.",
  },
  en: {
    h: "Heavy vehicles",
    status: "Status for heavy vehicles",
    weight: "Highest total weight",
    length: "Longest vehicle",
    height: "Lowest height",
    noHeight: "No height limit found",
    winter: (cls, from, to) => `Winter class ${cls}${from ? ` from ${from}` : ""}${to ? ` to ${to}` : ""}.`,
    rulesLink: "All the rules for heavy vehicles, also in Polish and Lithuanian",
    source: "Road data from [NVDB](https://nvdb.no/), Statens vegvesen's road database. The [road lists](https://www.vegvesen.no/en/vehicles/professional-transport/list-of-roads-and-dimensions/weights-dimensions-and-exempted-transport-on-national-roads--lists-of-roads/) are the regulation and always come first.",
    roadLists: "The road lists",
    credit: "Road data from NVDB under NLOD, made available by Statens vegvesen.",
  },
  pl: {
    h: "Pojazdy ciężkie",
    status: "Stan dla pojazdów ciężkich",
    weight: "Największa masa całkowita",
    length: "Najdłuższy zespół pojazdów",
    height: "Najniższa wysokość",
    noHeight: "Nie znaleziono ograniczenia wysokości",
    winter: (cls, from, to) => `Klasa zimowa ${cls}${from ? ` od ${from}` : ""}${to ? ` do ${to}` : ""}.`,
    rulesLink: "Wszystkie zasady dla pojazdów ciężkich, po polsku",
    source: "Dane drogowe z [NVDB](https://nvdb.no/), bazy danych dróg Statens vegvesen. [Wykazy dróg](https://www.vegvesen.no/en/vehicles/professional-transport/list-of-roads-and-dimensions/weights-dimensions-and-exempted-transport-on-national-roads--lists-of-roads/) są przepisem i zawsze mają pierwszeństwo.",
    roadLists: "Wykazy dróg",
    credit: "Dane drogowe z NVDB na licencji NLOD, udostępnione przez Statens vegvesen.",
  },
  lt: {
    h: "Sunkiosios transporto priemonės",
    status: "Būklė sunkiosioms transporto priemonėms",
    weight: "Didžiausia bendroji masė",
    length: "Ilgiausias autotraukinys",
    height: "Mažiausias aukštis",
    noHeight: "Aukščio apribojimo nerasta",
    winter: (cls, from, to) => `Žiemos klasė ${cls}${from ? ` nuo ${from}` : ""}${to ? ` iki ${to}` : ""}.`,
    rulesLink: "Visos sunkiųjų transporto priemonių taisyklės, lietuviškai",
    source: "Kelių duomenys iš [NVDB](https://nvdb.no/), Statens vegvesen kelių duomenų bazės. [Kelių sąrašai](https://www.vegvesen.no/en/vehicles/professional-transport/list-of-roads-and-dimensions/weights-dimensions-and-exempted-transport-on-national-roads--lists-of-roads/) yra teisės aktas ir visada turi pirmenybę.",
    roadLists: "Kelių sąrašai",
    credit: "Kelių duomenys iš NVDB pagal NLOD, pateikti Statens vegvesen.",
  },
};
