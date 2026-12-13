// Winter rules for heavy vehicles (over 3,500 kg) in Norway, as Statens vegvesen publishes them,
// in the languages most foreign truck drivers here read. SSB's figures for 2025 put Polish and
// Lithuanian trucks first among foreign trucks carrying goods inside Norway.
//
// Every rule carries the page it comes from. The wording is vegmcp's own short version, translated
// by vegmcp: Statens vegvesen's pages and its Trucker's guide are the official text, so both are
// linked with every answer. When a rule changes on vegvesen.no, change it here in every language
// (test/heavy-rules.test.ts checks that each language has every rule).

export const HEAVY_LANGS = ["en", "nb", "pl", "lt"] as const;
export type HeavyLang = (typeof HEAVY_LANGS)[number];

export interface Source {
  title: string;
  url: string;
}

export interface HeavyRule {
  id: RuleId;
  text: string;
  source: Source;
}

type RuleId = "chains-carry" | "chains-count" | "tread" | "winter-tyres" | "chain-fines" | "convoy" | "road-lists" | "phone";

const CHAINS: Source = {
  title: "Statens vegvesen: Snow chains on heavy vehicles",
  url: "https://www.vegvesen.no/en/vehicles/professional-transport/tyres-and-chains/snow-chains-on-heavy-vehicles/",
};
const TYRES: Source = {
  title: "Statens vegvesen: Tyres on heavy vehicles",
  url: "https://www.vegvesen.no/en/vehicles/professional-transport/tyres-and-chains/tyres-on-heavy-vehicles/",
};
const CONVOY: Source = {
  title: "Statens vegvesen: How to drive in a convoy",
  url: "https://www.vegvesen.no/en/traffic-information/traffic-safety/how-to-drive-in-a-convoy/",
};
const ROAD_LISTS: Source = {
  title: "Statens vegvesen: Weights, dimensions and lists of roads",
  url: "https://www.vegvesen.no/en/vehicles/professional-transport/list-of-roads-and-dimensions/weights-dimensions-and-exempted-transport-on-national-roads--lists-of-roads/",
};
const PHONE: Source = {
  title: "Statens vegvesen: Traffic control centres",
  url: "https://www.vegvesen.no/en/about-us/contact-us/traffic-control-centres/",
};
const SSB: Source = {
  title: "SSB: More goods carried by foreign trucks",
  url: "https://www.ssb.no/transport-og-reiseliv/landtransport/statistikk/godstransport-med-lastebil/artikler/mer-gods-transportert-av-utenlandske-lastebiler",
};

export const GUIDE_INDEX: Source = {
  title: "Statens vegvesen: Trucker's guide (12 languages)",
  url: "https://www.vegvesen.no/en/vehicles/professional-transport/truckers-guide/",
};
const PDF = "https://www.vegvesen.no/globalassets/kjoretoy/yrkestransport/truckersguide/";
/** Statens vegvesen's Trucker's guide (PDF) in each language. */
export const GUIDES: Record<HeavyLang, Source> = {
  en: { title: "Trucker's guide (English, PDF)", url: `${PDF}685_statens-vegvesen_truckers-guide-engelsk_korr01-ny.pdf?v=48e5bd` },
  nb: { title: "Truckers guide (norsk, PDF)", url: `${PDF}truckersguide---norsk.pdf?v=48e5cb` },
  pl: { title: "Trucker's guide (polski, PDF)", url: `${PDF}685_statens-vegvesen_truckers-guide-polsk_korr03.pdf?v=48e5d1` },
  lt: { title: "Trucker's guide (lietuvių, PDF)", url: `${PDF}685_statens-vegvesen_truckers-guide-litauisk_korr01-ny.pdf?v=48e5c2` },
};

const SOURCES: Record<RuleId, Source> = {
  "chains-carry": CHAINS,
  "chains-count": CHAINS,
  tread: TYRES,
  "winter-tyres": TYRES,
  "chain-fines": TYRES,
  convoy: CONVOY,
  "road-lists": ROAD_LISTS,
  phone: PHONE,
};

const TEXT: Record<HeavyLang, Record<RuleId, string>> = {
  en: {
    "chains-carry": "Vehicles over 3,500 kg must carry snow chains whenever snow or ice can be expected, and always in the period when 5 mm tread is required.",
    "chains-count":
      "A motor vehicle needs at least 3 chains (1 front, 2 on the drive axle). A combination where both units are over 3.5 t, with twin drive wheels: 7 (1 front, 4 drive axle, 2 trailer). With single drive wheels or double chains: 5 (1 + 2 + 2). Automatic chains replace two chains on a twin drive axle.",
    tread: "At least 5 mm tread from 1 November to the first Sunday after Easter Monday; in Nordland, Troms and Finnmark from 16 October to 30 April. At least 1.6 mm the rest of the year.",
    "winter-tyres": "From 15 November to 31 March: winter tyres marked 3PMSF on the drive axles and the front steering axle, M+S or 3PMSF on the other axles. Trailers over 3.5 t: M+S or 3PMSF.",
    "chain-fines": "The fine per missing chain is NOK 750 (up to 7.5 t), NOK 1,200 (over 7.5 t) and NOK 1,500 (over 7.5 t with a trailer over 3.5 t).",
    convoy:
      "In a convoy, follow the lead vehicle with hazard lights on, keep the vehicle ahead in sight, and don't leave the convoy or turn around. The crew can turn away vehicles with poor tyres or faults. Fill up first: there is no fuel or charging on the way.",
    "road-lists": "The legal limits for weight and length are in the road lists (veglister), which are regulations and only in Norwegian. The road data shown here helps you plan but is not the regulation.",
    phone: "Traffic information, also in English: 175 in Norway, +47 22 175 175 from abroad.",
  },
  nb: {
    "chains-carry": "Kjøretøy over 3500 kg skal ha med kjettinger når det kan ventes snø eller is, og alltid i perioden med krav om 5 mm mønsterdybde.",
    "chains-count":
      "Motorvogn: minst 3 kjettinger (1 foran, 2 på drivakselen). Vogntog der begge enhetene er over 3,5 tonn, med tvilling drivhjul: 7 (1 foran, 4 på drivakselen, 2 på tilhengeren). Med enkle drivhjul eller doble kjettinger: 5 (1 + 2 + 2). Automatkjetting erstatter to kjettinger på drivaksel med tvillinghjul.",
    tread: "Minst 5 mm mønsterdybde fra 1. november til første søndag etter 2. påskedag; i Nordland, Troms og Finnmark fra 16. oktober til 30. april. Ellers minst 1,6 mm.",
    "winter-tyres": "Fra 15. november til 31. mars: vinterdekk merket 3PMSF på drivakslene og styreakselen foran, M+S eller 3PMSF på de andre akslene. Tilhenger over 3,5 tonn: M+S eller 3PMSF.",
    "chain-fines": "Gebyret per kjetting som mangler er 750 kr (til 7,5 tonn), 1200 kr (over 7,5 tonn) og 1500 kr (over 7,5 tonn med tilhenger over 3,5 tonn).",
    convoy:
      "I kolonne følger du ledebilen med varselblinken på, holder bilen foran i syne og verken forlater kolonnen eller snur. Mannskapet kan avvise kjøretøy med dårlige dekk eller feil. Fyll først: det er verken drivstoff eller lading underveis.",
    "road-lists": "Tillatt vekt og lengde står i veglistene, som er forskrift og bare finnes på norsk. Vegdataene her hjelper deg å planlegge, men er ikke forskriften.",
    phone: "Trafikkinformasjon, også på engelsk: 175 i Norge, +47 22 175 175 fra utlandet.",
  },
  pl: {
    "chains-carry": "Pojazdy o masie powyżej 3500 kg muszą wozić łańcuchy śniegowe zawsze, gdy można spodziewać się śniegu lub lodu, a także przez cały okres, w którym wymagany jest bieżnik 5 mm.",
    "chains-count":
      "Pojazd silnikowy: co najmniej 3 łańcuchy (1 z przodu, 2 na osi napędowej). Zespół pojazdów, w którym obie części ważą ponad 3,5 t, z bliźniaczymi kołami napędowymi: 7 (1 z przodu, 4 na osi napędowej, 2 na przyczepie). Z pojedynczymi kołami napędowymi lub łańcuchami podwójnymi: 5 (1 + 2 + 2). Łańcuchy automatyczne zastępują dwa łańcuchy na osi napędowej z kołami bliźniaczymi.",
    tread: "Bieżnik co najmniej 5 mm od 1 listopada do pierwszej niedzieli po Poniedziałku Wielkanocnym; w regionach Nordland, Troms i Finnmark od 16 października do 30 kwietnia. W pozostałym okresie co najmniej 1,6 mm.",
    "winter-tyres": "Od 15 listopada do 31 marca: opony zimowe z oznaczeniem 3PMSF na osiach napędowych i przedniej osi kierowanej, M+S lub 3PMSF na pozostałych osiach. Przyczepy powyżej 3,5 t: M+S lub 3PMSF.",
    "chain-fines": "Mandat za każdy brakujący łańcuch wynosi 750 NOK (do 7,5 t), 1200 NOK (powyżej 7,5 t) i 1500 NOK (powyżej 7,5 t z przyczepą powyżej 3,5 t).",
    convoy:
      "W konwoju jedź za pojazdem prowadzącym z włączonymi światłami awaryjnymi, nie trać z oczu pojazdu przed sobą, nie opuszczaj konwoju i nie zawracaj. Załoga może nie wpuścić pojazdu z nieodpowiednimi oponami lub usterką. Zatankuj wcześniej: po drodze nie da się zatankować ani naładować pojazdu.",
    "road-lists": "Dopuszczalna masa i długość są określone w wykazach dróg (veglister), które są przepisami prawa i istnieją tylko po norwesku. Pokazane tu dane o drodze pomagają zaplanować trasę, ale nie są przepisem.",
    phone: "Informacja drogowa, także po angielsku: 175 w Norwegii, +47 22 175 175 z zagranicy.",
  },
  lt: {
    "chains-carry": "Transporto priemonės, sveriančios daugiau kaip 3500 kg, privalo vežtis sniego grandines visada, kai galima tikėtis sniego ar ledo, ir visą laikotarpį, kai reikalingas 5 mm protektorius.",
    "chains-count":
      "Motorinei transporto priemonei reikia ne mažiau kaip 3 grandinių (1 priekyje, 2 ant varančiosios ašies). Junginiui, kurio abi dalys sveria daugiau kaip 3,5 t, su dvigubais varančiaisiais ratais: 7 (1 priekyje, 4 ant varančiosios ašies, 2 ant priekabos). Su viengubais varančiaisiais ratais arba dvigubomis grandinėmis: 5 (1 + 2 + 2). Automatinės grandinės pakeičia dvi grandines ant varančiosios ašies su dvigubais ratais.",
    tread: "Protektorius ne mažesnis kaip 5 mm nuo lapkričio 1 d. iki pirmojo sekmadienio po Velykų antrosios dienos; Nordlando, Tromso ir Finmarko apskrityse nuo spalio 16 d. iki balandžio 30 d. Kitu metu ne mažesnis kaip 1,6 mm.",
    "winter-tyres": "Nuo lapkričio 15 d. iki kovo 31 d.: žieminės padangos su 3PMSF ženklu ant varančiųjų ašių ir priekinės vairuojamosios ašies, M+S arba 3PMSF ant kitų ašių. Priekabos, sveriančios daugiau kaip 3,5 t: M+S arba 3PMSF.",
    "chain-fines": "Bauda už kiekvieną trūkstamą grandinę yra 750 NOK (iki 7,5 t), 1200 NOK (daugiau kaip 7,5 t) ir 1500 NOK (daugiau kaip 7,5 t su priekaba, sveriančia daugiau kaip 3,5 t).",
    convoy:
      "Kolonoje važiuokite paskui vedantįjį automobilį įjungę avarinę signalizaciją, neišleiskite iš akių priekyje važiuojančios transporto priemonės, nepalikite kolonos ir neapsisukite. Ekipažas gali neįleisti transporto priemonės su netinkamomis padangomis ar gedimu. Degalų įsipilkite iš anksto: pakeliui nei degalų, nei įkrovimo nėra.",
    "road-lists": "Leistina masė ir ilgis nurodyti kelių sąrašuose (veglister), kurie yra teisės aktas ir skelbiami tik norvegiškai. Čia rodomi kelio duomenys padeda planuoti, bet nėra teisės aktas.",
    phone: "Eismo informacija, taip pat anglų kalba: 175 Norvegijoje, +47 22 175 175 iš užsienio.",
  },
};

/** One line, in the reader's language, saying the wording is ours and pointing to the official text. */
export const TRANSLATED_NOTE: Record<HeavyLang, string> = {
  en: "Short versions written by vegmcp. Statens vegvesen's pages and its Trucker's guide are the official text.",
  nb: "Korte versjoner skrevet av vegmcp. Statens vegvesens sider og Truckers guide er den offisielle teksten.",
  pl: "Skrócone wersje napisane i przetłumaczone przez vegmcp. Oficjalnym tekstem są strony Statens vegvesen i jego Trucker's guide.",
  lt: "Sutrumpintas versijas parašė ir išvertė vegmcp. Oficialus tekstas yra Statens vegvesen puslapiai ir jo Trucker's guide.",
};

export const WHY_THESE_LANGUAGES: Source = SSB;

export function isHeavyLang(v: unknown): v is HeavyLang {
  return typeof v === "string" && (HEAVY_LANGS as readonly string[]).includes(v);
}

export function heavyRules(lang: HeavyLang = "en"): HeavyRule[] {
  return (Object.keys(SOURCES) as RuleId[]).map((id) => ({ id, text: TEXT[lang][id], source: SOURCES[id] }));
}

/** Counties with the earlier, longer 5 mm tread period (16 October to 30 April): Nordland, Troms, Finnmark. */
export const NORTHERN_COUNTIES = [18, 55, 56];
