// The winter driving guide (/vinterkjoring/, /en/winter-driving/, /pl/jazda-zima/, /lt/vairavimas-ziema/):
// how to drive Norway's mountain passes in winter, written for visitors, often in a rental EV. Each
// section names the page it rests on, and the parts worked out from our own data come from
// lib/winter.ts with their copy in content/winter-live.ts. Norwegian is the original like the rest of the site; English, Polish and Lithuanian are translated with AI.
// Statens vegvesen's own message text is never translated here; the glossary only explains the
// common status words a visitor sees on the pass pages.
import type { Lang } from "./langs";

export const WINTER_PATH: Record<Lang, string> = { nb: "/vinterkjoring/", en: "/en/winter-driving/", pl: "/pl/jazda-zima/", lt: "/lt/vairavimas-ziema/" };

export interface Source { title: string; url: string }
export interface WinterSection { id: string; h: string; p: string[]; list?: string[]; sources: Source[] }
export interface WinterPage {
  title: string;
  description: string;
  h1: string;
  lead: string;
  /** Under the lead: the linked rules apply over this page, which Statens vegvesen hasn't read. */
  note: string;
  sections: WinterSection[];
  glossaryH: string;
  glossaryLead: string;
  glossary: [string, string][];
  linksH: string;
  links: { label: string; href: string }[];
  source: string;
  askH: string;
  ask: string;
  prompts: string[];
  askCta: string;
  back: string;
}

const S = {
  tyres: "https://www.vegvesen.no/en/vehicles/own-and-maintain/tyre-requirements/",
  convoy: "https://www.vegvesen.no/en/traffic-information/traffic-safety/how-to-drive-in-a-convoy/",
  control: "https://www.vegvesen.no/en/about-us/contact-us/traffic-control-centres/",
  app: "https://www.vegvesen.no/en/traffic-information/traffic-information/the-npras-traffic-app/",
  traffic: "https://www.vegvesen.no/trafikk/",
  naf: "https://www.naf.no/elbil/elprix-nytt/elprix-vinter-2026-rekkeviddetest",
  nafCharge: "https://www.naf.no/elbil/elprix-nytt/elprix-vinter-2026-ladetest",
  visit: "https://www.visitnorway.com/plan-your-trip/getting-around/by-car/driving-in-winter/",
  rental: "https://www.enterprise.no/en/help/faq/do-your-cars-have-winter-tires-on-in-the-winter.html",
  tolls: "https://autopass.no/en/user/foreign-vehicles-2",
  ferry: "https://autopassferje.no/en/ferrypay-en/",
};


export const winter: Record<Lang, WinterPage> = {
  nb: {
    title: "Vinterkjøring over fjellet i Norge: dekk, kjetting, kolonne og lading | vegmcp",
    description: "Slik kjører du over norske fjelloverganger om vinteren: hva du sjekker før du drar, dekkreglene, kolonnekjøring og lading av elbil i kulda, med kilde for hver del.",
    h1: "Vinterkjøring over fjellet",
    lead: "Alt du bør vite før du kjører over en norsk fjellovergang om vinteren, særlig i leiebil eller elbil. Hver del lenker til siden den bygger på.",
    note: "Reglene står på sidene vi lenker til, og de gjelder foran det som står her. Statens vegvesen har ikke lest denne siden.",
    sections: [
      {
        id: "sjekk",
        h: "Sjekk fjellet før du drar",
        p: [
          "Fjelloverganger kan stenge eller få kolonnekjøring på kort varsel når det blåser og snør, og noen er stengt hele vinteren. Sjekk statusen rett før du kjører, og igjen underveis hvis turen er lang.",
          "Våre sider viser status nå, Statens vegvesens risiko for stenging de neste timene og hvordan det har gått siden vi begynte å logge. Den offisielle kilden er [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/), og trafikkinformasjonen svarer på 175, eller +47 22 175 175 fra utlandet.",
        ],
        sources: [{ title: "Statens vegvesen: trafikksentraler (175)", url: S.control }, { title: "Statens vegvesen: trafikkappen", url: S.app }],
      },
      {
        id: "dekk",
        h: "Dekk",
        p: ["Om vinteren må dekkene ha minst 3 mm mønsterdybde. Sommerdekk kan ikke brukes på vinterføre."],
        list: [
          "3 mm mønster fra 1. november til første søndag etter 2. påskedag. I Nordland, Troms og Finnmark fra 16. oktober til 30. april.",
          "Piggdekk er lov i de samme periodene, og da på alle hjulene.",
          "Piggfrie vinterdekk kan brukes hele året.",
          "Leier du bil, be utleieren bekrefte at bilen har vinterdekk.",
        ],
        sources: [{ title: "Statens vegvesen: krav til dekk", url: S.tyres }],
      },
      {
        id: "kjetting",
        h: "Kjetting",
        p: [
          "Regelen er at bilen må ha vinterdekk, kjetting eller noe tilsvarende når føret krever det for å få nok veggrep. Ha med kjetting som passer dekkene om du skal over fjellet, og prøv å legge den på hjemme før du trenger den.",
          "For lastebiler og busser over 3500 kg gjelder egne krav til kjetting og dekk. Se [siden for tunge kjøretøy](/lastebil/).",
        ],
        sources: [{ title: "Statens vegvesen: krav til dekk", url: S.tyres }],
      },
      {
        id: "kolonne",
        h: "Kolonnekjøring",
        p: ["Ved kolonnekjøring kjører du over fjellet bak en brøytebil eller ledebil, til faste tider. Det kan bli lang ventetid på travle dager, så sjekk om det finnes en annen veg."],
        list: [
          "Kjør med fullt batteri eller full tank: det finnes ingen ladere eller bensinstasjoner på kolonnestrekningen.",
          "Ha lommelykt, slepetau og spade lett tilgjengelig, og ta med mat, varm drikke, varme klær og vintersko.",
          "Bruk nødblink, og tåkelys om du har det. Mist aldri bilen foran av syne, og hold jevn fart.",
          "Ikke forlat kolonnen eller snu. Stopper kolonnen, blir du i bilen.",
          "Mannskapet kan nekte biler med dårlige dekk, tekniske feil eller folk uten varme nok klær.",
        ],
        sources: [{ title: "Statens vegvesen: slik kjører du i kolonne", url: S.convoy }],
      },
      {
        id: "elbil",
        h: "Elbil i kulda",
        p: [
          "Kulde gir kortere rekkevidde. I NAFs vintertest 2026, mellom minus 7 og minus 32 grader, kom bilene i snitt 38 prosent kortere enn WLTP-tallet, og den verste tapte 46 prosent. Regn med nær halvert rekkevidde for mange familiebiler når det er kaldt.",
          "Lad før du kjører opp mot fjellet, ikke på toppen, og la batteriet forvarme før hurtiglading. Våre sider for hver fjellovergang og hver rute viser hurtigladerne nær hver ende.",
        ],
        sources: [{ title: "NAF: Elprix vinter 2026, rekkeviddetest", url: S.naf }, { title: "NAF: Elprix vinter 2026, ladetest", url: S.nafCharge }],
      },
      {
        id: "leiebil",
        h: "Leiebil om vinteren",
        p: ["Leiebiler i Norge har vinterdekk om vinteren, fordi loven krever det. De fleste utleiestedene har også kjetting, men den følger ikke alltid med bilen. Spør når du henter bilen, ikke når du står ved foten av fjellet."],
        list: [
          "Be om kjetting som passer dekkene hvis du skal over fjellet, og få vist hvordan den legges på.",
          "Sjekk at spylervæsken tåler frost, og at isskrape og snøkost ligger i bilen.",
          "Refleksvest ligger i alle leiebiler. Ta den på hver gang du går ut av bilen langs vegen.",
          "Sjekk om bilen skal ha bensin eller diesel før du fyller.",
          "Spør utleieren hvordan bompenger og ferjer blir betalt for bilen.",
        ],
        sources: [{ title: "Visit Norway: vinterkjøring", url: S.visit }, { title: "Enterprise: vinterdekk på leiebiler", url: S.rental }],
      },
      {
        id: "bom",
        h: "Bompenger og ferjer",
        p: [
          "Alle kjøretøy må betale bompenger i Norge. Med en utenlandsk bil kan du skaffe en AutoPASS-brikke med 20 prosent rabatt, men den må bestilles i god tid, for personbiler kan ikke få den på grensen. Du kan også registrere bilen hos Epass24 og kjøre uten brikke, uten rabatt.",
          "Gjør du ingen av delene, kommer regningen likevel, og det kan komme et gebyr for å finne eieren i bilens hjemland: for eksempel 5,10 euro for en tysk bil og 47,40 zloty for en polsk bil, etter satsene fra 1. mai 2025.",
          "Mange bilferjer leser registreringsnummeret når du kjører om bord. Med FerryPay legger du inn et bankkort og betaler fullpris uten faktura. Avtalen må være registrert senest to dager før ferjeturen, og du kan legge til biler du ikke eier. Uten avtale kommer det en faktura med gebyr.",
        ],
        sources: [{ title: "AutoPASS: utenlandske kjøretøy", url: S.tolls }, { title: "AutoPASS for ferje: FerryPay", url: S.ferry }],
      },
      {
        id: "fore",
        h: "Slik kjører du på vinterføre",
        p: ["Mye av det som gjør vinterkjøring tryggere, handler om god tid og myke bevegelser."],
        list: [
          "Ha lysene på hele tiden, også om dagen. I tett snøvær bruker du lysene, ikke bare nødblinken.",
          "Fjern snø og is fra vinduer, lykter og tak før du kjører. Det er ulovlig å kjøre med mye snø på taket.",
          "Hold lengre avstand, og unngå brå bevegelser med ratt, gass og brems. Prøv bremsene på en rett strekning uten biler bak deg, så du kjenner hvor glatt det er.",
          "Hold jevn fart i motbakke, og bruk lavt gir nedover.",
          "Kjører du sakte, slipp lokale biler forbi der det er trygt.",
          "Kjør aldri forbi en bom eller et rødt lys som stenger vegen.",
          "Ha med varme klær, pledd, mat og drikke på fjellturer, i tilfelle bilen stopper.",
          "Senk farten der det er skilt for elg og hjort. Krysser ett dyr, kommer det ofte flere.",
        ],
        sources: [{ title: "Visit Norway: vinterkjøring", url: S.visit }],
      },
    ],
    glossaryH: "Ordene du ser på fjellsidene",
    glossaryLead: "Meldingene fra Statens vegvesen står på norsk, slik de er skrevet. Dette er de vanligste ordene.",
    glossary: [["Åpen", "åpen"], ["Stengt", "stengt"], ["Vinterstengt", "stengt hele vinteren"], ["Kolonnekjøring", "du kjører over i kolonne bak brøytebilen"], ["Stengt i perioder", "stenger og åpner igjen flere ganger"], ["Nattestengt", "stengt om natten"], ["Kjetting", "kjetting på hjulene"], ["Glatt", "glatt føre"], ["Snø", "snø"], ["Vegarbeid", "vegarbeid"]],
    linksH: "Planlegg med sidene våre",
    links: [
      { label: "Er fjellovergangene åpne nå?", href: "/fjell/" },
      { label: "Oslo–Bergen over fjellet", href: "/rute/oslo-bergen" },
      { label: "Oslo–Trondheim over fjellet", href: "/rute/oslo-trondheim" },
      { label: "Bergen–Sogndal", href: "/rute/bergen-sogndal" },
      { label: "Tunge kjøretøy om vinteren", href: "/lastebil/" },
    ],
    source: "Kilde",
    askH: "Spør assistenten din",
    ask: "Med vegmcp i ChatGPT eller Claude får du svaret i samtalen, med de samme dataene som på disse sidene.",
    prompts: ["Er Haukelifjell åpen nå, og når er det best å kjøre over i morgen?", "Jeg kjører elbil fra Oslo til Bergen i morgen. Hvilken fjellovergang bør jeg velge, og hvor lader jeg før fjellet?"],
    askCta: "Legg til vegmcp i ChatGPT eller Claude",
    back: "Til forsiden",
  },
  en: {
    title: "Driving Norway's mountain passes in winter: tyres, chains, convoys and EV charging | vegmcp",
    description: "How to drive Norway's mountain passes in winter as a visitor: what to check before you leave, the tyre rules, convoy driving and charging an EV in the cold, with a source for each part.",
    h1: "Driving Norway's mountain passes in winter",
    lead: "What to know before you drive over a Norwegian mountain pass in winter, above all in a rental car or an EV. Each part links to the page it rests on.",
    note: "The rules are on the pages we link to, and they apply over anything written here. Statens vegvesen hasn't read this page.",
    sections: [
      {
        id: "check",
        h: "Check the pass before you leave",
        p: [
          "Mountain passes can close or switch to convoy driving at short notice in wind and snow, and some are closed all winter. Check the status just before you drive, and again on the way if the trip is long.",
          "Our pages show the status now, Statens vegvesen's risk of a closure over the next hours, and how each pass has done since our log began. The official source is [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/), and road traffic information answers on 175 in Norway, or +47 22 175 175 from abroad.",
        ],
        sources: [{ title: "Statens vegvesen: traffic control centres (175)", url: S.control }, { title: "Statens vegvesen: the traffic app", url: S.app }],
      },
      {
        id: "tyres",
        h: "Tyres",
        p: ["In winter your tyres need at least 3 mm of tread. Summer tyres can't be used on winter roads."],
        list: [
          "3 mm of tread from 1 November to the first Sunday after Easter Monday. In Nordland, Troms and Finnmark from 16 October to 30 April.",
          "Studded tyres are allowed in the same periods, and then on all wheels.",
          "Non-studded winter tyres can be used all year.",
          "If you rent a car, ask the rental company to confirm it has winter tyres.",
        ],
        sources: [{ title: "Statens vegvesen: tyre requirements", url: S.tyres }],
      },
      {
        id: "chains",
        h: "Chains",
        p: [
          "The rule is that the car must have winter tyres, chains or something similar when the road calls for it to keep enough grip. If you're crossing the mountains, carry chains that fit your tyres, and try putting them on before you need them.",
          "Trucks and buses over 3,500 kg have rules of their own for chains and tyres. See the [page for heavy vehicles](/en/trucks/).",
        ],
        sources: [{ title: "Statens vegvesen: tyre requirements", url: S.tyres }],
      },
      {
        id: "convoy",
        h: "Convoy driving",
        p: ["In convoy driving (kolonnekjøring) you cross behind a snowplough or lead vehicle, at set times. On busy days the wait can be long, so check whether there's another road."],
        list: [
          "Start with a full battery or a full tank: there are no charging or petrol stations on convoy routes.",
          "Keep a torch, tow rope and spade within reach, and bring food, a hot drink, warm clothes and winter shoes.",
          "Use your hazard lights, and fog lights if you have them. Never lose sight of the car in front, and keep an even speed.",
          "Don't leave the convoy or turn round. If the convoy stops, stay in your car.",
          "The crew can turn away cars with unsuitable tyres or faults, and people without warm enough clothes.",
        ],
        sources: [{ title: "Statens vegvesen: how to drive in a convoy", url: S.convoy }],
      },
      {
        id: "ev",
        h: "An EV in the cold",
        p: [
          "Cold cuts range. In the Norwegian motoring association NAF's winter test in 2026, between minus 7 and minus 32 °C, the cars went on average 38% less far than their WLTP figure, and the worst lost 46%. For many family cars, plan on close to half the range when it's cold.",
          "Charge before you climb towards the pass, not on top, and let the battery preheat before fast charging. Our page for each pass and each route shows the fast chargers near either end.",
        ],
        sources: [{ title: "NAF: Elprix winter 2026 range test (in Norwegian)", url: S.naf }, { title: "NAF: Elprix winter 2026 charging test (in Norwegian)", url: S.nafCharge }],
      },
      {
        id: "rental",
        h: "Renting a car in winter",
        p: ["Rental cars in Norway have winter tyres in winter, because the law requires it. Most rental desks also have snow chains, but they don't always come with the car. Ask when you collect the car, not at the foot of the pass."],
        list: [
          "Ask for chains that fit the tyres if you're crossing the mountains, and have someone show you how to put them on.",
          "Check that the washer fluid is rated for frost, and that there's an ice scraper and a snow brush in the car.",
          "Every rental car has a high-visibility vest. Put it on whenever you step out of the car by the road.",
          "Check whether the car takes petrol or diesel before you fill up.",
          "Ask the rental company how tolls and ferries are paid for the car.",
        ],
        sources: [{ title: "Visit Norway: driving in winter", url: S.visit }, { title: "Enterprise: winter tyres on rental cars", url: S.rental }],
      },
      {
        id: "tolls",
        h: "Tolls and ferries",
        p: [
          "Every vehicle pays road tolls in Norway. With a foreign car you can get an AutoPASS tag with 20 percent off, but order it well ahead, because cars can't get one at the border. You can also register the car with Epass24 and drive without a tag, with no discount.",
          "If you do neither, the bill still comes, and there can be a fee for finding the owner in the car's home country: for example 5.10 euros for a German car and 47.40 zloty for a Polish car, at the rates from 1 May 2025.",
          "Many car ferries read your number plate as you drive on board. With FerryPay you add a bank card and pay the full fare with no invoice. The agreement has to be registered at least two days before the crossing, and you can add cars you don't own. Without one, an invoice comes with a fee.",
        ],
        sources: [{ title: "AutoPASS: foreign vehicles", url: S.tolls }, { title: "AutoPASS for ferries: FerryPay", url: S.ferry }],
      },
      {
        id: "snow-driving",
        h: "Driving on snow and ice",
        p: ["Most of what makes winter driving safer comes down to time and smooth movements."],
        list: [
          "Keep your headlights on all the time, also in daylight. In heavy snow, use your headlights, not just the hazard lights.",
          "Clear snow and ice off the windows, lights and roof before you drive. Driving with a lot of snow on the roof is against the law.",
          "Keep a longer gap, and avoid sudden steering, acceleration and braking. Test the brakes on a straight stretch with nobody behind you, to feel how slippery it is.",
          "Keep a steady speed uphill, and use a low gear downhill.",
          "If you're driving slowly, let local traffic pass where it's safe.",
          "Never drive past a barrier or a red light that closes the road.",
          "Bring warm clothes, blankets, food and drink on mountain trips, in case the car stops.",
          "Slow down where signs warn of moose and deer. If one animal crosses, more often follow.",
        ],
        sources: [{ title: "Visit Norway: driving in winter", url: S.visit }],
      },
    ],
    glossaryH: "The words you'll see on the pass pages",
    glossaryLead: "Statens vegvesen's messages are in Norwegian, as they wrote them, and their terms say not to translate them. These are the most common words.",
    glossary: [["Åpen", "open"], ["Stengt", "closed"], ["Vinterstengt", "closed for the winter"], ["Kolonnekjøring", "convoy driving behind a snowplough"], ["Stengt i perioder", "closes and reopens several times"], ["Nattestengt", "closed at night"], ["Kjetting", "chains"], ["Glatt", "slippery"], ["Snø", "snow"], ["Vegarbeid", "roadworks"]],
    linksH: "Plan with our pages",
    links: [
      { label: "Are the mountain passes open now?", href: "/en/pass/" },
      { label: "Oslo to Bergen over the mountains", href: "/en/route/oslo-bergen" },
      { label: "Oslo to Trondheim over the mountains", href: "/en/route/oslo-trondheim" },
      { label: "Bergen to Sogndal", href: "/en/route/bergen-sogndal" },
      { label: "Heavy vehicles in winter", href: "/en/trucks/" },
    ],
    source: "Source",
    askH: "Ask your assistant",
    ask: "With vegmcp in ChatGPT or Claude you get the answer in the chat, from the same data as these pages.",
    prompts: ["Is Haukelifjell open now, and when is the best time to cross tomorrow?", "I'm driving a rental EV from Oslo to Bergen tomorrow. Which mountain pass should I take, and where do I charge before it?"],
    askCta: "Add vegmcp to ChatGPT or Claude",
    back: "To the front page",
  },
  pl: {
    title: "Zimą przez norweskie przełęcze: opony, łańcuchy, konwój i ładowanie | vegmcp",
    description: "Jak zimą jechać przez norweskie przełęcze: co sprawdzić przed wyjazdem, przepisy o oponach, jazda w konwoju i ładowanie auta elektrycznego na mrozie, ze źródłem dla każdej części.",
    h1: "Zimą przez norweskie przełęcze",
    lead: "Co warto wiedzieć, zanim zimą pojedziesz przez norweską przełęcz, zwłaszcza wynajętym autem lub autem elektrycznym. Każda część prowadzi do strony, na której się opiera.",
    note: "Przepisy są na stronach, do których prowadzimy, i to one obowiązują ponad tym, co tu napisano. Statens vegvesen nie czytał tej strony.",
    sections: [
      {
        id: "sprawdz",
        h: "Sprawdź przełęcz przed wyjazdem",
        p: [
          "Przełęcze mogą zostać zamknięte lub przejść na jazdę w konwoju bez wcześniejszego ostrzeżenia, gdy wieje i pada śnieg, a niektóre są zamknięte przez całą zimę. Sprawdź stan tuż przed jazdą, a przy długiej trasie także po drodze.",
          "Nasze strony pokazują stan teraz, ocenę ryzyka zamknięcia Statens vegvesen na najbliższe godziny i to, jak było od początku naszego zapisu. Oficjalne źródło to [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/), a informacja drogowa odpowiada pod numerem 175 w Norwegii lub +47 22 175 175 z zagranicy.",
        ],
        sources: [{ title: "Statens vegvesen: centra ruchu (175)", url: S.control }, { title: "Statens vegvesen: aplikacja drogowa", url: S.app }],
      },
      {
        id: "opony",
        h: "Opony",
        p: ["Zimą opony muszą mieć co najmniej 3 mm bieżnika. Opon letnich nie wolno używać na zimowej drodze."],
        list: [
          "3 mm bieżnika od 1 listopada do pierwszej niedzieli po Poniedziałku Wielkanocnym. W Nordland, Troms i Finnmark od 16 października do 30 kwietnia.",
          "Opony z kolcami są dozwolone w tych samych okresach, i to na wszystkich kołach.",
          "Zimowych opon bez kolców można używać przez cały rok.",
          "Jeśli wynajmujesz auto, poproś wypożyczalnię o potwierdzenie, że ma opony zimowe.",
        ],
        sources: [{ title: "Statens vegvesen: wymagania dla opon (po angielsku)", url: S.tyres }],
      },
      {
        id: "lancuchy",
        h: "Łańcuchy",
        p: [
          "Przepis mówi, że auto musi mieć opony zimowe, łańcuchy lub coś podobnego, gdy warunki tego wymagają, by mieć dość przyczepności. Jeśli jedziesz przez góry, weź łańcuchy pasujące do opon i spróbuj je założyć, zanim będą potrzebne.",
          "Ciężarówki i autobusy powyżej 3500 kg mają własne przepisy o łańcuchach i oponach. Zobacz [stronę dla pojazdów ciężkich](/pl/ciezarowki/).",
        ],
        sources: [{ title: "Statens vegvesen: wymagania dla opon (po angielsku)", url: S.tyres }],
      },
      {
        id: "konwoj",
        h: "Jazda w konwoju",
        p: ["W konwoju (kolonnekjøring) przejeżdżasz za pługiem lub pojazdem prowadzącym, o stałych porach. W ruchliwe dni czekanie bywa długie, więc sprawdź, czy jest inna droga."],
        list: [
          "Ruszaj z pełną baterią lub pełnym bakiem: na trasach konwoju nie ma ładowarek ani stacji paliw.",
          "Miej pod ręką latarkę, linkę holowniczą i łopatę, weź jedzenie, ciepły napój, ciepłe ubrania i zimowe buty.",
          "Włącz światła awaryjne, a jeśli masz, także przeciwmgielne. Nie trać z oczu auta przed sobą i jedź równym tempem.",
          "Nie opuszczaj konwoju i nie zawracaj. Gdy konwój stanie, zostań w aucie.",
          "Ekipa może nie wpuścić aut z nieodpowiednimi oponami lub usterkami oraz osób bez dość ciepłych ubrań.",
        ],
        sources: [{ title: "Statens vegvesen: jak jechać w konwoju (po angielsku)", url: S.convoy }],
      },
      {
        id: "elektryk",
        h: "Auto elektryczne na mrozie",
        p: [
          "Mróz skraca zasięg. W zimowym teście norweskiego automobilklubu NAF w 2026 roku, w temperaturach od minus 7 do minus 32 °C, auta przejechały średnio o 38% mniej niż według WLTP, a najgorsze straciło 46%. W wielu autach rodzinnych licz na prawie o połowę mniejszy zasięg, gdy jest zimno.",
          "Ładuj przed podjazdem na przełęcz, nie na górze, i pozwól baterii się nagrzać przed szybkim ładowaniem. Nasze strony przełęczy i tras pokazują szybkie ładowarki przy obu końcach.",
        ],
        sources: [{ title: "NAF: Elprix zima 2026, test zasięgu (po norwesku)", url: S.naf }, { title: "NAF: Elprix zima 2026, test ładowania (po norwesku)", url: S.nafCharge }],
      },
      {
        id: "wynajem",
        h: "Wynajęte auto zimą",
        p: ["Wynajmowane auta w Norwegii mają zimą opony zimowe, bo wymaga tego prawo. Większość wypożyczalni ma też łańcuchy, ale nie zawsze są w aucie. Zapytaj przy odbiorze auta, a nie u podnóża przełęczy."],
        list: [
          "Poproś o łańcuchy pasujące do opon, jeśli jedziesz przez góry, i niech ktoś pokaże ci, jak je założyć.",
          "Sprawdź, czy płyn do spryskiwaczy jest zimowy i czy w aucie są skrobaczka i szczotka do śniegu.",
          "Każde wynajęte auto ma kamizelkę odblaskową. Zakładaj ją zawsze, gdy wysiadasz przy drodze.",
          "Przed tankowaniem sprawdź, czy auto jeździ na benzynie, czy na dieslu.",
          "Zapytaj wypożyczalnię, jak płaci się za drogi płatne i promy tym autem.",
        ],
        sources: [{ title: "Visit Norway: jazda zimą", url: S.visit }, { title: "Enterprise: opony zimowe w wynajmowanych autach", url: S.rental }],
      },
      {
        id: "oplaty",
        h: "Opłaty drogowe i promy",
        p: [
          "W Norwegii każdy pojazd płaci za drogi płatne. Z autem z zagranicy możesz mieć identyfikator AutoPASS z rabatem 20 procent, ale zamów go z dużym wyprzedzeniem, bo auta osobowe nie dostaną go na granicy. Możesz też zarejestrować auto w Epass24 i jeździć bez identyfikatora, bez rabatu.",
          "Jeśli nie zrobisz żadnej z tych rzeczy, rachunek i tak przyjdzie, a do tego może dojść opłata za ustalenie właściciela w kraju auta: na przykład 47,40 zł za polskie auto, według stawek od 1 maja 2025.",
          "Wiele promów odczytuje tablicę rejestracyjną, gdy wjeżdżasz na pokład. Z FerryPay dodajesz kartę bankową i płacisz pełną cenę bez faktury. Umowę trzeba zarejestrować co najmniej dwa dni przed rejsem, a dodać można też auta, które nie są twoje. Bez umowy przychodzi faktura z opłatą.",
        ],
        sources: [{ title: "AutoPASS: pojazdy zagraniczne", url: S.tolls }, { title: "AutoPASS dla promów: FerryPay", url: S.ferry }],
      },
      {
        id: "jazda",
        h: "Jak jeździć po śniegu i lodzie",
        p: ["Większość tego, co czyni jazdę zimą bezpieczniejszą, sprowadza się do czasu i płynnych ruchów."],
        list: [
          "Jedź cały czas na światłach, także w dzień. W gęstym śniegu włącz światła, nie same światła awaryjne.",
          "Przed jazdą usuń śnieg i lód z szyb, świateł i dachu. Jazda z dużą ilością śniegu na dachu jest niezgodna z prawem.",
          "Trzymaj większy odstęp i unikaj gwałtownych ruchów kierownicą, gazem i hamulcem. Wypróbuj hamulce na prostym odcinku bez nikogo za tobą, żeby poczuć, jak jest ślisko.",
          "Pod górę trzymaj równą prędkość, w dół używaj niskiego biegu.",
          "Jeśli jedziesz wolno, przepuść miejscowych, gdy jest bezpiecznie.",
          "Nigdy nie objeżdżaj szlabanu ani czerwonego światła, które zamyka drogę.",
          "Na wyjazdy w góry weź ciepłe ubrania, koce, jedzenie i picie na wypadek, gdyby auto stanęło.",
          "Zwolnij tam, gdzie znaki ostrzegają przed łosiami i jeleniami. Gdy przejdzie jedno zwierzę, często idą kolejne.",
        ],
        sources: [{ title: "Visit Norway: jazda zimą", url: S.visit }],
      },
    ],
    glossaryH: "Słowa, które zobaczysz na stronach przełęczy",
    glossaryLead: "Komunikaty Statens vegvesen są po norwesku, tak jak je napisano, a ich warunki zabraniają tłumaczenia. Oto najczęstsze słowa.",
    glossary: [["Åpen", "otwarta"], ["Stengt", "zamknięta"], ["Vinterstengt", "zamknięta na zimę"], ["Kolonnekjøring", "jazda w konwoju za pługiem"], ["Stengt i perioder", "zamykana i otwierana kilka razy"], ["Nattestengt", "zamknięta nocą"], ["Kjetting", "łańcuchy"], ["Glatt", "ślisko"], ["Snø", "śnieg"], ["Vegarbeid", "roboty drogowe"]],
    linksH: "Planuj z naszymi stronami",
    links: [
      { label: "Czy przełęcze są teraz otwarte?", href: "/pl/przelecze/" },
      { label: "Oslo–Bergen przez góry (po angielsku)", href: "/en/route/oslo-bergen" },
      { label: "Oslo–Trondheim przez góry (po angielsku)", href: "/en/route/oslo-trondheim" },
      { label: "Bergen–Sogndal (po angielsku)", href: "/en/route/bergen-sogndal" },
      { label: "Pojazdy ciężkie zimą", href: "/pl/ciezarowki/" },
    ],
    source: "Źródło",
    askH: "Zapytaj swojego asystenta",
    ask: "Z vegmcp w ChatGPT lub Claude dostajesz odpowiedź w rozmowie, z tych samych danych co na tych stronach.",
    prompts: ["Czy Haukelifjell jest teraz otwarta i kiedy najlepiej przejechać jutro?", "Jutro jadę wynajętym autem elektrycznym z Oslo do Bergen. Którą przełęcz wybrać i gdzie naładować auto przed nią?"],
    askCta: "Dodaj vegmcp do ChatGPT lub Claude",
    back: "Na stronę główną",
  },
  lt: {
    title: "Žiemą per Norvegijos kalnų perėjas: padangos, grandinės, kolona ir įkrovimas | vegmcp",
    description: "Kaip žiemą važiuoti per Norvegijos kalnų perėjas: ką patikrinti prieš kelionę, padangų taisyklės, važiavimas kolona ir elektromobilio įkrovimas šaltyje, su šaltiniu kiekvienai daliai.",
    h1: "Žiemą per Norvegijos kalnų perėjas",
    lead: "Ką verta žinoti prieš žiemą važiuojant per Norvegijos kalnų perėją, ypač išsinuomotu automobiliu ar elektromobiliu. Kiekviena dalis veda į puslapį, kuriuo ji remiasi.",
    note: "Taisyklės yra puslapiuose, į kuriuos vedame, ir jos galioja virš to, kas parašyta čia. Statens vegvesen šio puslapio neskaitė.",
    sections: [
      {
        id: "patikrinkite",
        h: "Patikrinkite perėją prieš išvažiuodami",
        p: [
          "Kalnų perėjos gali būti uždarytos arba pereiti prie važiavimo kolona be ilgo įspėjimo, kai pučia vėjas ir sninga, o kai kurios uždarytos visą žiemą. Patikrinkite būklę prieš pat kelionę, o ilgoje kelionėje ir pakeliui.",
          "Mūsų puslapiai rodo dabartinę būklę, Statens vegvesen uždarymo rizikos įvertinimą kitoms valandoms ir tai, kaip buvo nuo mūsų žurnalo pradžios. Oficialus šaltinis yra [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/), o kelių eismo informacija atsako numeriu 175 Norvegijoje arba +47 22 175 175 iš užsienio.",
        ],
        sources: [{ title: "Statens vegvesen: eismo centrai (175, angliškai)", url: S.control }, { title: "Statens vegvesen: eismo programėlė (angliškai)", url: S.app }],
      },
      {
        id: "padangos",
        h: "Padangos",
        p: ["Žiemą padangų protektorius turi būti bent 3 mm. Vasarinių padangų žiemos kelyje naudoti negalima."],
        list: [
          "3 mm protektorius nuo lapkričio 1 d. iki pirmojo sekmadienio po Velykų pirmadienio. Nordlande, Tromse ir Finnmarke nuo spalio 16 d. iki balandžio 30 d.",
          "Dygliuotos padangos leidžiamos tais pačiais laikotarpiais, ir tada ant visų ratų.",
          "Žiemines padangas be dyglių galima naudoti visus metus.",
          "Jei nuomojatės automobilį, paprašykite nuomotojo patvirtinti, kad jis turi žiemines padangas.",
        ],
        sources: [{ title: "Statens vegvesen: reikalavimai padangoms (angliškai)", url: S.tyres }],
      },
      {
        id: "grandines",
        h: "Grandinės",
        p: [
          "Taisyklė sako, kad automobilis turi turėti žiemines padangas, grandines ar ką nors panašaus, kai to reikia pakankamam sukibimui. Jei važiuojate per kalnus, turėkite padangoms tinkančias grandines ir pabandykite jas uždėti dar prieš prireikiant.",
          "Sunkvežimiams ir autobusams virš 3500 kg galioja atskiros grandinių ir padangų taisyklės. Žr. [puslapį sunkiosioms transporto priemonėms](/lt/sunkvezimiai/).",
        ],
        sources: [{ title: "Statens vegvesen: reikalavimai padangoms (angliškai)", url: S.tyres }],
      },
      {
        id: "kolona",
        h: "Važiavimas kolona",
        p: ["Važiuojant kolona (kolonnekjøring) perėją kertate paskui sniego valytuvą ar vedantįjį automobilį, nustatytu laiku. Judriomis dienomis laukti gali tekti ilgai, tad patikrinkite, ar yra kitas kelias."],
        list: [
          "Išvažiuokite su pilna baterija ar pilnu baku: kolonos maršrute nėra įkrovimo ar degalinių.",
          "Turėkite po ranka žibintuvėlį, vilkimo lyną ir kastuvą, pasiimkite maisto, karšto gėrimo, šiltų drabužių ir žieminius batus.",
          "Įjunkite avarinį signalą, o jei turite, ir rūko žibintus. Nepameskite iš akių priekyje važiuojančio automobilio ir laikykitės tolygaus greičio.",
          "Nepalikite kolonos ir neapsisukite. Jei kolona sustoja, likite automobilyje.",
          "Įgula gali neįleisti automobilių su netinkamomis padangomis ar gedimais ir žmonių be pakankamai šiltų drabužių.",
        ],
        sources: [{ title: "Statens vegvesen: kaip važiuoti kolona (angliškai)", url: S.convoy }],
      },
      {
        id: "elektromobilis",
        h: "Elektromobilis šaltyje",
        p: [
          "Šaltis mažina nuvažiuojamą atstumą. Norvegijos automobilininkų asociacijos NAF 2026 m. žiemos teste, esant nuo minus 7 iki minus 32 °C, automobiliai vidutiniškai nuvažiavo 38 % mažiau nei pagal WLTP, o blogiausias prarado 46 %. Daugeliui šeimos automobilių šaltyje planuokite beveik perpus mažesnį atstumą.",
          "Įkraukite prieš kildami į perėją, o ne viršuje, ir prieš greitąjį įkrovimą leiskite baterijai įšilti. Mūsų perėjų ir maršrutų puslapiai rodo greituosius įkroviklius prie abiejų galų.",
        ],
        sources: [{ title: "NAF: Elprix žiema 2026, nuvažiuojamo atstumo testas (norvegiškai)", url: S.naf }, { title: "NAF: Elprix žiema 2026, įkrovimo testas (norvegiškai)", url: S.nafCharge }],
      },
      {
        id: "nuoma",
        h: "Nuomotas automobilis žiemą",
        p: ["Nuomojami automobiliai Norvegijoje žiemą turi žiemines padangas, nes to reikalauja įstatymas. Dauguma nuomos punktų turi ir grandines, bet jos ne visada būna automobilyje. Paklauskite, kai atsiimate automobilį, o ne prie perėjos papėdės."],
        list: [
          "Jei važiuosite per kalnus, paprašykite padangoms tinkančių grandinių ir kad parodytų, kaip jas uždėti.",
          "Patikrinkite, ar langų plovimo skystis atsparus šalčiui ir ar automobilyje yra ledo grandiklis ir sniego šepetys.",
          "Kiekviename nuomotame automobilyje yra atšvaitinė liemenė. Vilkėkite ją kaskart, kai išlipate prie kelio.",
          "Prieš pildami kurą patikrinkite, ar automobiliui reikia benzino, ar dyzelino.",
          "Paklauskite nuomos bendrovės, kaip už šį automobilį mokami kelių mokesčiai ir keltai.",
        ],
        sources: [{ title: "Visit Norway: vairavimas žiemą", url: S.visit }, { title: "Enterprise: žieminės padangos nuomojamuose automobiliuose", url: S.rental }],
      },
      {
        id: "mokesciai",
        h: "Kelių mokesčiai ir keltai",
        p: [
          "Norvegijoje kiekviena transporto priemonė moka kelių mokesčius. Su užsienio automobiliu galite gauti AutoPASS žymą su 20 procentų nuolaida, bet užsisakykite ją gerokai iš anksto, nes lengvieji automobiliai jos pasienyje negauna. Taip pat galite užregistruoti automobilį Epass24 ir važiuoti be žymos, be nuolaidos.",
          "Jei nepadarysite nei vieno, nei kito, sąskaita vis tiek ateis, ir gali būti imamas mokestis už savininko paiešką automobilio šalyje: pavyzdžiui, 5,10 euro už vokišką automobilį, pagal tarifus nuo 2025 m. gegužės 1 d.",
          "Daugelis keltų nuskaito valstybinį numerį, kai įvažiuojate į denį. Su FerryPay pridedate banko kortelę ir mokate visą kainą be sąskaitos. Sutartį reikia užregistruoti likus bent dviem dienoms iki kelionės keltu, o pridėti galima ir ne jums priklausančius automobilius. Be sutarties ateina sąskaita su mokesčiu.",
        ],
        sources: [{ title: "AutoPASS: užsienio transporto priemonės", url: S.tolls }, { title: "AutoPASS keltams: FerryPay", url: S.ferry }],
      },
      {
        id: "vairavimas",
        h: "Kaip vairuoti sniegu ir ledu",
        p: ["Dauguma to, kas daro važiavimą žiemą saugesnį, priklauso nuo laiko ir sklandžių judesių."],
        list: [
          "Visada važiuokite įjungę šviesas, taip pat dieną. Per smarkų snygį naudokite šviesas, ne vien avarinį signalą.",
          "Prieš važiuodami nuvalykite sniegą ir ledą nuo langų, žibintų ir stogo. Važiuoti su daug sniego ant stogo draudžiama.",
          "Laikykitės didesnio atstumo ir venkite staigių judesių vairu, akseleratoriumi ir stabdžiais. Išbandykite stabdžius tiesiame ruože, kai už jūsų nieko nėra, kad pajustumėte, kaip slidu.",
          "Į kalną važiuokite tolygiu greičiu, nuo kalno naudokite žemą pavarą.",
          "Jei važiuojate lėtai, praleiskite vietinius, kai saugu.",
          "Niekada neapvažiuokite užtvaro ar raudono šviesoforo, uždarančio kelią.",
          "Į kalnus pasiimkite šiltų drabužių, antklodžių, maisto ir gėrimų, jei automobilis sustotų.",
          "Sulėtinkite ten, kur ženklai įspėja apie briedžius ir elnius. Jei kelią kerta vienas gyvūnas, dažnai paskui eina daugiau.",
        ],
        sources: [{ title: "Visit Norway: vairavimas žiemą", url: S.visit }],
      },
    ],
    glossaryH: "Žodžiai, kuriuos matysite perėjų puslapiuose",
    glossaryLead: "Statens vegvesen pranešimai yra norvegiškai, kaip jie parašyti, o jų sąlygos draudžia juos versti. Štai dažniausi žodžiai.",
    glossary: [["Åpen", "atvira"], ["Stengt", "uždaryta"], ["Vinterstengt", "uždaryta visą žiemą"], ["Kolonnekjøring", "važiavimas kolona paskui sniego valytuvą"], ["Stengt i perioder", "kelis kartus uždaroma ir vėl atidaroma"], ["Nattestengt", "uždaryta naktį"], ["Kjetting", "grandinės"], ["Glatt", "slidu"], ["Snø", "sniegas"], ["Vegarbeid", "kelio darbai"]],
    linksH: "Planuokite su mūsų puslapiais",
    links: [
      { label: "Ar kalnų perėjos dabar atviros?", href: "/lt/perejos/" },
      { label: "Oslas–Bergenas per kalnus (angliškai)", href: "/en/route/oslo-bergen" },
      { label: "Oslas–Tronheimas per kalnus (angliškai)", href: "/en/route/oslo-trondheim" },
      { label: "Bergenas–Sogndalis (angliškai)", href: "/en/route/bergen-sogndal" },
      { label: "Sunkiosios transporto priemonės žiemą", href: "/lt/sunkvezimiai/" },
    ],
    source: "Šaltinis",
    askH: "Paklauskite savo asistento",
    ask: "Su vegmcp ChatGPT ar Claude atsakymą gaunate pokalbyje, iš tų pačių duomenų kaip šiuose puslapiuose.",
    prompts: ["Ar Haukelifjell dabar atvira ir kada geriausia važiuoti rytoj?", "Rytoj važiuoju išsinuomotu elektromobiliu iš Oslo į Bergeną. Kurią perėją rinktis ir kur įkrauti prieš ją?"],
    askCta: "Pridėkite vegmcp prie ChatGPT ar Claude",
    back: "Į pradžios puslapį",
  },
};

