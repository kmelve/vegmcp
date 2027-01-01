import type { Lang } from "./copy";
import { PAGE_PATH } from "./langs";

type Section = { h: string; id?: string; p: string[]; list?: [string, string][] };
export type About = {
  title: string;
  description: string;
  h1: string;
  /** The about link in the header on phones, where the full name would wrap. */
  navShort: string;
  lead: string;
  sections: Section[];
  back: string;
};

export const ABOUT_PATH: Record<Lang, string> = { nb: PAGE_PATH.nb.about, en: PAGE_PATH.en.about, pl: PAGE_PATH.pl.about, lt: PAGE_PATH.lt.about };
/** The id of the "What we measure" section, for the footer link. */
export const MEASURE_ID: Record<Lang, string> = { nb: "maling", en: "measure", pl: "pomiary", lt: "matavimai" };

export const about: Record<Lang, About> = {
  nb: {
    title: "Om vegmcp: slik virker det",
    description: "Hva vegmcp er, hvor dataene kommer fra, og hvordan MCP-serveren, kartet og WebMCP henger sammen.",
    h1: "Om vegmcp",
    navShort: "Om",
    lead:
      "vegmcp er en [MCP-server](https://modelcontextprotocol.io/) som gir AI-assistenter status for fjelloverganger og tunneler fra Statens vegvesen. Den er gratis, krever ingen innlogging og kan bare lese. Tjenesten er i pilot.",
    sections: [
      {
        h: "Ett endepunkt for alle assistenter",
        p: [
          "Alle verktøyene ligger på én adresse: https://vegmcp.no/mcp. Den bruker MCP over Streamable HTTP og krever ingen innlogging. Assistenten kaller verktøyene og får svar som strukturerte data, alltid med kilde og tidspunkt for når dataene ble lest.",
        ],
        list: [
          ["mountain_pass_status", "Status for de rundt 90 fjellovergangene Statens vegvesen viser: åpen, kolonnekjøring, stengt i perioder, stengt eller vinterstengt. For mange også Statens vegvesens varsel for de neste seks timene. Spør du om én fjellovergang som er stengt eller har kolonnekjøring, får du også årsaken fra meldingen og det Statens vegvesen skriver om åpning."],
          ["trip_check", "Sjekker en planlagt tur for tidsrommet du kjører, med fjelloverganger og tunneler på ruten. Mellom Oslo og Bergen, Trondheim, Haugesund eller Karmøy, og mellom Bergen og Sogndal, setter den også vegene over fjellet i rekkefølge etter vegstatus og Statens vegvesens risiko for de neste seks timene, ikke etter kjøretid."],
          ["tunnel_status", "Status for tunnelene [vegvesen.no](https://www.vegvesen.no/trafikk/) viser, rundt 40, blant dem Oslofjordtunnelen."],
          ["road_messages", "Trafikkmeldinger etter vegnummer, type, tid eller område: stenginger, vegarbeid, ras og ulykker."],
          ["list_mountain_passes", "Fjellovergangene vegmcp følger, med vegnummer og område."],
          ["pass_changes", "Hva som har endret seg siden forrige gang assistenten spurte."],
          ["crossing_window", "Når det passer å kjøre over en fjellovergang de neste 48 timene: de beste tidene, tider å unngå og uka som kommer, fra værvarselet til Meteorologisk institutt langs vegen og Statens vegvesens egen risiko for stenging. Rangerer tider, sier ikke at det er trygt."],
          ["heavy_vehicles", "Vinterregler for kjøretøy over 3500 kg: kjettinger, dekk, gebyrer og kolonnekjøring, på engelsk, norsk, polsk eller litauisk, med lenke til Statens vegvesens side for hver regel. For en fjellovergang også vektklasse, lengste vogntog og laveste høyde fra NVDB, Statens vegvesens vegdatabase. Reglene står også på [egne sider for sjåfører](https://vegmcp.no/lastebil/)."],
          ["pass_profile", "Hvor bratt og svingete vegen over en fjellovergang er, målt på vegens egen linje med høyder fra NVDB: høyeste punkt, stigningen fra hver side med bratteste 500 meter, antall hårnålssvinger og hvor mye lengre vegen er enn en rett linje. Der vi kjenner fjelloverganger som kan erstatte hverandre på samme tur, nevner den en slakere."],
          ["report_problem", "Lar assistenten melde fra om et verktøy som feilet, manglet noe eller var uklart. Meldingen går til oss i Sentry."],
        ],
      },
      {
        h: "Kart i samtalen",
        p: [
          "Assistenter som støtter [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), blant dem Claude, ChatGPT, VS Code og Goose, viser et kart rett i samtalen når de svarer om fjelloverganger, tunneler eller en tur. Hver fjellovergang og tunnel er farget etter status, avvikene står i en liste ved siden av, og hver av dem lenker til siden sin på [vegvesen.no](https://www.vegvesen.no/trafikk/). Kartet oppdaterer seg hvert femte minutt mens det er åpent.",
          "Assistenter uten MCP Apps får de samme dataene som tekst. Kartgrunnlaget er fra [Kartverket](https://www.kartverket.no/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).",
        ],
      },
      {
        h: "Varsler når status endrer seg",
        p: [
          "Endepunktet støtter også [MCP Events](https://modelcontextprotocol.io/seps/3415-events-extension), en utvidelse av MCP som fortsatt er i beta. Med den kan en assistent eller app abonnere på når en fjellovergang eller tunnel endrer status, for eksempel bare stenginger og kolonnekjøring på Haukelifjell, i stedet for å spørre om og om igjen.",
          "Hendelsene heter pass.status_changed og tunnel.status_changed. De leveres enten ved at klienten spør (poll), eller som webhook til en adresse klienten oppgir, slik ChatGPT gjør. Begge bygger på historikken vi lagrer hvert 15. minutt, så en endring kan komme inntil et kvarter etter at den skjedde. Hver hendelse sier hvilken fjellovergang eller tunnel det gjelder, status før og etter, og at kilden er Statens vegvesen. Meldingsteksten får du fra statusverktøyene. Få assistenter støtter MCP Events ennå. De andre kan bruke pass_changes. For webhook lagrer vi adressen og signeringsnøkkelen klienten gir oss, og sletter dem når abonnementet avsluttes eller går ut, etter høyst en uke uten fornyelse.",
        ],
      },
      {
        h: "WebMCP på vegmcp.no",
        p: [
          "Nettsiden registrerer de samme verktøyene i nettleseren med [WebMCP](https://github.com/webmachinelearning/webmcp), et utkast til nettstandard fra Web Machine Learning Community Group i W3C. En AI-agent i nettleseren din kan da slå opp status her uten at du installerer noe.",
          "Dette virker bare i nettlesere som har tatt i bruk WebMCP, og er foreløpig eksperimentelt. Nettlesere uten WebMCP laster ingenting ekstra.",
        ],
      },
      {
        h: "Hvor dataene kommer fra",
        p: [
          "Trafikkmeldingene kommer fra Statens vegvesens datatjeneste [DATEX](https://www.vegvesen.no/fag/teknologi/apne-data/et-utvalg-apne-data/hva-er-datex/), under [Norsk lisens for offentlige data (NLOD)](https://data.norge.no/nlod/no/2.0). Status for de fleste fjelloverganger kommer fra fjellovergangstjenesten i DATEX, som Statens vegvesen fortsatt kaller tidlig testing. Den gir også et varsel for de neste seks timene. Tunneler og fjelloverganger som DATEX ikke dekker, leses fra de offentlige [trafikksidene på vegvesen.no](https://www.vegvesen.no/trafikk/) hvert 15. minutt. Den jobben leser høyst fire ganger i timen, logger ikke inn og sier i hver forespørsel hvem den er.",
          "Det som leses fra [vegvesen.no](https://www.vegvesen.no/trafikk/), lagres som én fil som serveren svarer fra. Er den eldre enn 45 minutter, svarer serveren ikke med den.",
          "Hvert 15. minutt lagrer vi også hva som har endret seg i status og meldinger, og én gang i timen varselet for de neste seks timene. Slik har hver [fjellovergang](https://vegmcp.no/fjell/) og [tunnel](https://vegmcp.no/tunnel/) en side som åpner med svaret, om den er åpen, risikoen de neste timene og når det ble sjekket, med historikken under. Får vi ikke hentet et nytt værvarsel, viser siden det forrige, opptil seks timer gammelt, og sier når det er fra. Vi begynte 11. desember 2026.",
          "Bildet øverst på siden til hver fjellovergang og tunnel viser status nå og været der neste time. Været er varselet fra [Meteorologisk institutt (MET Norway)](https://api.met.no/), under CC BY 4.0. Vi spør om varselet for stedet når siden lages, og bruker svaret til MET sier det er utdatert. Været brukes bare på nettsiden, ikke i svarene til assistenten.",
          "Sidene for hver [fjellovergang](https://vegmcp.no/fjell/) og rutesidene, som [Oslo–Bergen](https://vegmcp.no/rute/oslo-bergen), viser hurtigladere nær fjellovergangen fra [NOBIL](https://info.nobil.no/api), Enovas register over ladestasjoner, under CC BY 4.0. Ladestasjonene brukes foreløpig bare på nettsiden.",
          "Meldingsteksten gjengis på norsk og uendret, slik Statens vegvesens vilkår krever. vegmcp er ikke tilknyttet Statens vegvesen.",
        ],
      },
      {
        h: "Bygget med",
        p: [
          "Serveren kjører på [Vercel](https://vercel.com/) og er bygget med [eve](https://vercel.com/eve) fra Vercel. MCP-endepunktet bruker det offisielle [MCP SDK-et](https://github.com/modelcontextprotocol/typescript-sdk), fordi det lar verktøyene ha kart. Kartet er laget med MCP Apps, [Leaflet](https://leafletjs.com/) og kart fra Kartverket. Nettsiden er laget med [Astro](https://astro.build/).",
        ],
      },
      {
        h: "Hva vi måler",
        id: "maling",
        p: [
          "MCP-endepunktet bruker [Sentry](https://sentry.io/) for å holde tjenesten i gang: hvilke verktøy som kalles, hvor lang tid de tar, hvilke som feiler, og feilmeldingen når noe går galt hos oss. Vi ser også hvilken app som spør, ut fra navnet og versjonen appen sender. Sentry får ikke hva assistenten spør om, hva serveren svarer, IP-adresser, informasjonskapsler eller andre opplysninger fra forespørselen.",
          "Sentry varsler oss også når innlesingen fra [vegvesen.no](https://www.vegvesen.no/trafikk/) stopper eller historikken feiler. Feiler et verktøy hos oss, kan assistenten melde fra med verktøyet report_problem: en kort beskrivelse av hva den prøvde og hva som gikk galt. Nettsiden bruker Vercel Web Analytics, uten informasjonskapsler. Alt om hva vi får og hvor lenge vi lagrer det, står på siden om [personvern](https://vegmcp.no/personvern/).",
        ],
      },
      {
        h: "Åpen kildekode",
        p: ["Koden er åpen under MIT-lisensen, på [github.com/kmelve/vegmcp](https://github.com/kmelve/vegmcp). Feilmeldinger og forbedringer er velkomne."],
      },
      {
        h: "Før du kjører",
        p: [
          "Meldingene viser det Statens vegvesen har publisert. De er ikke prognoser, og stenginger og kolonner kan komme på kort varsel. Sjekk [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) eller ring 175 før du kjører over fjellet.",
        ],
      },
    ],
    back: "Til forsiden",
  },
  en: {
    title: "About vegmcp: how it works",
    description: "What vegmcp is, where its data comes from, and how the MCP server, the map and WebMCP fit together.",
    h1: "About vegmcp",
    navShort: "About",
    lead:
      "vegmcp is an [MCP server](https://modelcontextprotocol.io/) that gives AI assistants the status of Norwegian mountain passes and tunnels from Statens vegvesen, the Norwegian Public Roads Administration. It's free, needs no sign-in and can only read. It's a pilot.",
    sections: [
      {
        h: "One endpoint for every assistant",
        p: [
          "Every tool lives at one address: https://vegmcp.no/mcp. It speaks MCP over Streamable HTTP and needs no sign-in. Your assistant calls the tools and gets structured data back, always with the source and the time the data was read.",
        ],
        list: [
          ["mountain_pass_status", "Status for the roughly 90 mountain passes Statens vegvesen lists: open, convoy driving, closed at times, closed or closed for the winter. For many, also Statens vegvesen's forecast for the next six hours. Ask about one pass that is closed or in convoy, and you also get the reason from the message and what Statens vegvesen writes about opening."],
          ["trip_check", "Checks a planned trip for the hours you drive, with the passes and tunnels on the route. Between Oslo and Bergen, Trondheim, Haugesund or Karmøy, and between Bergen and Sogndal, it also ranks the ways over the mountains by road status and Statens vegvesen's risk for the next six hours, not by driving time."],
          ["tunnel_status", "Status for the tunnels [vegvesen.no](https://www.vegvesen.no/trafikk/) shows, about 40, Oslofjordtunnelen among them."],
          ["road_messages", "Traffic messages by road number, type, time or area: closures, roadworks, slides and accidents."],
          ["list_mountain_passes", "The passes vegmcp tracks, with road number and region."],
          ["pass_changes", "What changed since your assistant last asked."],
          ["crossing_window", "When to cross a mountain pass over the next 48 hours: the best times, times to avoid and the week ahead, from MET Norway's forecast along the road and Statens vegvesen's own closure risk. It ranks times; it doesn't say a crossing is safe."],
          ["heavy_vehicles", "Winter rules for vehicles over 3,500 kg: chains, tyres, fines and convoy driving, in English, Norwegian, Polish or Lithuanian, each linked to Statens vegvesen's page for it. For a pass, also the weight class, longest vehicle and lowest height from NVDB, Statens vegvesen's road database. The rules also have [their own pages for drivers](https://vegmcp.no/en/trucks/)."],
          ["pass_profile", "How steep and winding the road over a pass is, measured on the road's own line with heights from NVDB: the highest point, the climb from each side with its steepest 500 m, the hairpin bends, and how much longer the road is than a straight line. Where we know passes that stand in for each other on the same trip, it names a gentler one."],
          ["report_problem", "Lets your assistant tell us about a tool that failed, was missing something or was unclear. The report reaches us in Sentry."],
        ],
      },
      {
        h: "A map in the chat",
        p: [
          "Assistants that support [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), including Claude, ChatGPT, VS Code and Goose, show a map right in the chat when they answer about passes, tunnels or a trip. Each pass and tunnel is coloured by its status, problems are listed beside the map, and each one links to its page on [vegvesen.no](https://www.vegvesen.no/trafikk/). The map refreshes every five minutes while it's open.",
          "Assistants without MCP Apps get the same data as text. Map data is from [Kartverket](https://www.kartverket.no/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).",
        ],
      },
      {
        h: "Alerts when the status changes",
        p: [
          "The endpoint also supports [MCP Events](https://modelcontextprotocol.io/seps/3415-events-extension), an MCP extension that is still in beta. With it, an assistant or app can subscribe to a mountain pass or tunnel changing status, for example only closures and convoy driving on Haukelifjell, instead of asking again and again.",
          "The events are pass.status_changed and tunnel.status_changed. They are delivered either when the client asks (poll), or as a webhook to an address the client gives, as ChatGPT does. Both come from the history we log every 15 minutes, so a change can arrive up to a quarter of an hour after it happened. Each event names the pass or tunnel, its status before and after, and Statens vegvesen as the source. The message text comes from the status tools. Few assistants support MCP Events yet; the others can use pass_changes. For webhooks we store the address and signing key the client gives us, and delete them when the subscription ends or runs out, after at most a week without a refresh.",
        ],
      },
      {
        h: "WebMCP on vegmcp.no",
        p: [
          "The website registers the same tools in your browser with [WebMCP](https://github.com/webmachinelearning/webmcp), a draft web standard from the W3C Web Machine Learning Community Group. An AI agent in your browser can look up status here without you installing anything.",
          "It only works in browsers that have adopted WebMCP, and it's experimental for now. Browsers without WebMCP load nothing extra.",
        ],
      },
      {
        h: "Where the data comes from",
        p: [
          "Traffic messages come from Statens vegvesen's [DATEX](https://www.vegvesen.no/en/fag/technology/open-data/a-selection-of-open-data/what-is-datex/) data service, under the [Norwegian Licence for Open Government Data (NLOD)](https://data.norge.no/nlod/en/2.0). The status of most mountain passes comes from the DATEX mountain pass service, which Statens vegvesen still calls early testing. It also gives a forecast for the next six hours. Tunnels, and passes DATEX doesn't cover, are read from the public [traffic pages on vegvesen.no](https://www.vegvesen.no/trafikk/) every 15 minutes. That job reads at most four times an hour, never signs in, and says who it is in every request.",
          "What's read from [vegvesen.no](https://www.vegvesen.no/trafikk/) is saved as one file that the server answers from. If it's more than 45 minutes old, the server won't answer with it.",
          "Every 15 minutes we also save what has changed in status and messages, and once an hour the six-hour forecast. That gives each [mountain pass](https://vegmcp.no/en/pass/) and [tunnel](https://vegmcp.no/en/tunnel/) a page that opens with the answer, whether it is open, the risk over the next hours and when that was checked, with the history below. When we can't get a new weather forecast, the page shows the last one, up to six hours old, and says when it is from. We started on 11 December 2026.",
          "The picture at the top of each mountain pass and tunnel page shows its status now and the weather there for the next hour. The weather is the forecast from the [Norwegian Meteorological Institute (MET Norway)](https://api.met.no/), under CC BY 4.0. We ask for the forecast for that spot when the page is made, and reuse the answer until MET says it's out of date. The weather is only used on the website, not in the answers your assistant gets.",
          "The page for each [mountain pass](https://vegmcp.no/en/pass/) and the route pages, such as [Oslo to Bergen](https://vegmcp.no/en/route/oslo-bergen), show fast chargers near the pass from [NOBIL](https://info.nobil.no/api), Enova's register of charging stations, under CC BY 4.0. For now the chargers are only used on the website.",
          "Message text stays in Norwegian and unchanged, as Statens vegvesen's terms require. vegmcp is not affiliated with Statens vegvesen.",
        ],
      },
      {
        h: "Built with",
        p: [
          "The server runs on [Vercel](https://vercel.com/) and is built with [eve](https://vercel.com/eve) from Vercel. The MCP endpoint uses the official [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk), because it lets the tools carry a map. The map is built with MCP Apps, [Leaflet](https://leafletjs.com/) and Kartverket's maps. The website is built with [Astro](https://astro.build/).",
        ],
      },
      {
        h: "What we measure",
        id: "measure",
        p: [
          "The MCP endpoint uses [Sentry](https://sentry.io/) to keep the service working: which tools are called, how long they take, which fail, and the error when something breaks on our side. We also see which app is calling, from the name and version the app sends. Sentry doesn't get what your assistant asks, what the server answers, IP addresses, cookies or anything else from the request.",
          "Sentry also tells us when the [vegvesen.no](https://www.vegvesen.no/trafikk/) read stops or the history log fails. If a tool fails on our side, the assistant can say so with the report_problem tool: a short note on what it tried and what went wrong. The website uses Vercel Web Analytics, without cookies. Everything we receive and how long we keep it is on the [privacy](https://vegmcp.no/en/privacy/) page.",
        ],
      },
      {
        h: "Open source",
        p: ["The code is open source under the MIT license, at [github.com/kmelve/vegmcp](https://github.com/kmelve/vegmcp). Issues and improvements are welcome."],
      },
      {
        h: "Before you drive",
        p: [
          "Messages show what Statens vegvesen has published. They aren't forecasts, and closures and convoys can start at short notice. Check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or call 175 before you cross a mountain pass.",
        ],
      },
    ],
    back: "Back to the front page",
  },
  pl: {
    title: "O vegmcp: jak to działa",
    description: "Czym jest vegmcp, skąd pochodzą dane i jak serwer MCP, mapa i WebMCP współpracują ze sobą.",
    h1: "O vegmcp",
    navShort: "O nas",
    lead:
      "vegmcp to [serwer MCP](https://modelcontextprotocol.io/), który przekazuje asystentom AI stan norweskich przełęczy górskich i tuneli od Statens vegvesen, norweskiego urzędu dróg publicznych. Jest bezpłatny, nie wymaga logowania i może tylko odczytywać dane. To projekt pilotażowy.",
    sections: [
      {
        h: "Jeden adres dla każdego asystenta",
        p: [
          "Wszystkie narzędzia są pod jednym adresem: https://vegmcp.no/mcp. Działa przez MCP po Streamable HTTP i nie wymaga logowania. Asystent wywołuje narzędzia i dostaje uporządkowane dane, zawsze ze źródłem i czasem odczytu.",
        ],
        list: [
          ["mountain_pass_status", "Stan około 90 przełęczy, które podaje Statens vegvesen: otwarta, jazda w kolumnie, okresowo zamknięta, zamknięta lub zamknięta na zimę. Dla wielu z nich także prognoza Statens vegvesen na następne sześć godzin. Gdy pytasz o jedną przełęcz, która jest zamknięta lub ma jazdę w konwoju, dostajesz też powód z komunikatu i to, co Statens vegvesen pisze o otwarciu."],
          ["trip_check", "Sprawdza planowaną trasę w godzinach jazdy, razem z przełęczami i tunelami po drodze. Między Oslo a Bergen, Trondheim, Haugesund lub Karmøy oraz między Bergen a Sogndal ustawia też drogi przez góry w kolejności według stanu drogi i ryzyka podawanego przez Statens vegvesen na najbliższe sześć godzin, a nie według czasu jazdy."],
          ["tunnel_status", "Stan tuneli, które pokazuje [vegvesen.no](https://www.vegvesen.no/trafikk/), około 40, w tym Oslofjordtunnelen."],
          ["road_messages", "Komunikaty drogowe według numeru drogi, rodzaju, czasu lub obszaru: zamknięcia, roboty drogowe, osuwiska i wypadki."],
          ["list_mountain_passes", "Przełęcze, które śledzi vegmcp, z numerem drogi i regionem."],
          ["pass_changes", "Co się zmieniło od ostatniego pytania asystenta."],
          ["crossing_window", "Kiedy przejechać przez przełęcz w ciągu następnych 48 godzin: najlepsze pory, pory do unikania i najbliższy tydzień, na podstawie prognozy Norweskiego Instytutu Meteorologicznego wzdłuż drogi i własnego ryzyka zamknięcia od Statens vegvesen. Narzędzie porządkuje pory; nie mówi, że przejazd jest bezpieczny."],
          ["heavy_vehicles", "Zimowe przepisy dla pojazdów powyżej 3500 kg: łańcuchy, opony, mandaty i jazda w kolumnie, po angielsku, norwesku, polsku lub litewsku, każdy z linkiem do strony Statens vegvesen. Dla przełęczy także klasa nośności, najdłuższy pojazd i najniższa wysokość z NVDB, bazy danych dróg Statens vegvesen. Przepisy mają też [osobne strony dla kierowców](https://vegmcp.no/pl/ciezarowki/)."],
          ["pass_profile", "Jak stroma i kręta jest droga przez przełęcz, zmierzona na linii samej drogi z wysokościami z NVDB: najwyższy punkt, podjazd z każdej strony z najbardziej stromym odcinkiem 500 m, liczba serpentyn i o ile droga jest dłuższa od linii prostej. Gdy znamy przełęcze, które mogą się zastąpić na tej samej trasie, podaje łagodniejszą."],
          ["report_problem", "Pozwala asystentowi zgłosić narzędzie, które zawiodło, czegoś mu brakowało albo było niejasne. Zgłoszenie trafia do nas w Sentry."],
        ],
      },
      {
        h: "Mapa w rozmowie",
        p: [
          "Asystenci obsługujący [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), w tym Claude, ChatGPT, VS Code i Goose, pokazują mapę bezpośrednio w rozmowie, gdy odpowiadają o przełęczach, tunelach lub trasie. Każda przełęcz i każdy tunel mają kolor według stanu, utrudnienia są wypisane obok mapy, a każde z nich prowadzi do swojej strony na [vegvesen.no](https://www.vegvesen.no/trafikk/). Mapa odświeża się co pięć minut, dopóki jest otwarta.",
          "Asystenci bez MCP Apps dostają te same dane jako tekst. Dane mapy pochodzą z [Kartverket](https://www.kartverket.no/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).",
        ],
      },
      {
        h: "Powiadomienia o zmianie stanu",
        p: [
          "Adres obsługuje też [MCP Events](https://modelcontextprotocol.io/seps/3415-events-extension), rozszerzenie MCP, które jest jeszcze w wersji beta. Dzięki niemu asystent lub aplikacja mogą subskrybować zmianę stanu przełęczy lub tunelu, na przykład tylko zamknięcia i jazdę w kolumnie na Haukelifjell, zamiast pytać raz za razem.",
          "Zdarzenia nazywają się pass.status_changed i tunnel.status_changed. Są dostarczane, gdy klient o nie pyta (poll), albo jako webhook na adres podany przez klienta, tak jak robi to ChatGPT. Oba sposoby korzystają z historii zapisywanej co 15 minut, więc zmiana może dotrzeć do kwadransa po tym, jak nastąpiła. Każde zdarzenie podaje przełęcz lub tunel, stan przed i po oraz Statens vegvesen jako źródło. Tekst komunikatu dają narzędzia stanu. Niewielu asystentów obsługuje już MCP Events; pozostali mogą używać pass_changes. Dla webhooków przechowujemy adres i klucz podpisu podane przez klienta i usuwamy je, gdy subskrypcja się kończy lub wygasa, najpóźniej po tygodniu bez odnowienia.",
        ],
      },
      {
        h: "WebMCP na vegmcp.no",
        p: [
          "Strona rejestruje te same narzędzia w przeglądarce za pomocą [WebMCP](https://github.com/webmachinelearning/webmcp), projektu standardu sieciowego grupy W3C Web Machine Learning Community Group. Agent AI w przeglądarce może tu sprawdzić stan bez instalowania czegokolwiek.",
          "Działa to tylko w przeglądarkach, które przyjęły WebMCP, i na razie jest eksperymentalne. Przeglądarki bez WebMCP nie wczytują nic więcej.",
        ],
      },
      {
        h: "Skąd pochodzą dane",
        p: [
          "Komunikaty drogowe pochodzą z usługi danych [DATEX](https://www.vegvesen.no/en/fag/technology/open-data/a-selection-of-open-data/what-is-datex/) Statens vegvesen, na [norweskiej licencji otwartych danych publicznych (NLOD)](https://data.norge.no/nlod/en/2.0). Stan większości przełęczy pochodzi z usługi przełęczy DATEX, którą Statens vegvesen wciąż nazywa wczesnymi testami. Daje ona też prognozę na następne sześć godzin. Tunele i przełęcze, których DATEX nie obejmuje, są odczytywane z publicznych [stron o ruchu na vegvesen.no](https://www.vegvesen.no/trafikk/) co 15 minut. To zadanie odczytuje dane najwyżej cztery razy na godzinę, nigdy się nie loguje i w każdym zapytaniu podaje, kim jest.",
          "To, co zostało odczytane z [vegvesen.no](https://www.vegvesen.no/trafikk/), jest zapisywane jako jeden plik, z którego odpowiada serwer. Jeśli ma ponad 45 minut, serwer nie odpowiada na jego podstawie.",
          "Co 15 minut zapisujemy też, co zmieniło się w stanie i komunikatach, a raz na godzinę prognozę na sześć godzin. Dzięki temu każda [przełęcz](https://vegmcp.no/pl/przelecze/) i każdy [tunel](https://vegmcp.no/pl/tunele/) mają stronę, która zaczyna się od odpowiedzi: czy jest otwarte, jakie jest ryzyko w najbliższych godzinach i kiedy to sprawdzono, a niżej jest historia. Gdy nie możemy pobrać nowej prognozy pogody, strona pokazuje poprzednią, najwyżej sprzed sześciu godzin, i podaje, z kiedy jest. Zaczęliśmy 11 grudnia 2026 r.",
          "Obrazek na górze strony każdej przełęczy i tunelu pokazuje stan teraz i pogodę na miejscu w najbliższej godzinie. Pogoda to prognoza [Norweskiego Instytutu Meteorologicznego (MET Norway)](https://api.met.no/) na licencji CC BY 4.0. Pytamy o prognozę dla tego miejsca, gdy strona jest tworzona, i używamy odpowiedzi, dopóki MET nie uzna jej za nieaktualną. Pogoda jest używana tylko na stronie, nie w odpowiedziach, które dostaje asystent.",
          "Strona każdej [przełęczy](https://vegmcp.no/pl/przelecze/) i strony tras (na razie po norwesku i angielsku) pokazują szybkie ładowarki w pobliżu przełęczy z [NOBIL](https://info.nobil.no/api), rejestru stacji ładowania prowadzonego przez Enova, na licencji CC BY 4.0. Na razie ładowarki są używane tylko na stronie.",
          "Tekst komunikatów pozostaje po norwesku i bez zmian, jak wymagają warunki Statens vegvesen. vegmcp nie jest powiązany ze Statens vegvesen.",
        ],
      },
      {
        h: "Zbudowane z",
        p: [
          "Serwer działa na [Vercel](https://vercel.com/) i jest zbudowany z [eve](https://vercel.com/eve) od Vercel. Adres MCP korzysta z oficjalnego [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk), bo pozwala narzędziom przekazywać mapę. Mapa jest zbudowana z MCP Apps, [Leaflet](https://leafletjs.com/) i map Kartverket. Strona jest zbudowana w [Astro](https://astro.build/).",
        ],
      },
      {
        h: "Co mierzymy",
        id: "pomiary",
        p: [
          "Adres MCP korzysta z [Sentry](https://sentry.io/), żeby usługa działała: które narzędzia są wywoływane, ile trwają, które zawodzą i jaki jest błąd, gdy coś psuje się po naszej stronie. Widzimy też, która aplikacja wywołuje narzędzia, z nazwy i wersji, które aplikacja wysyła. Sentry nie dostaje tego, o co pyta asystent, co odpowiada serwer, adresów IP, ciasteczek ani niczego innego z zapytania.",
          "Sentry informuje nas też, gdy odczyt z [vegvesen.no](https://www.vegvesen.no/trafikk/) się zatrzyma lub zapis historii zawiedzie. Jeśli narzędzie zawiedzie po naszej stronie, asystent może to zgłosić narzędziem report_problem: krótka notatka o tym, co próbował zrobić i co poszło nie tak. Strona korzysta z Vercel Web Analytics, bez ciasteczek. Wszystko, co otrzymujemy, i jak długo to przechowujemy, opisuje strona [prywatności](https://vegmcp.no/pl/prywatnosc/).",
        ],
      },
      {
        h: "Otwarty kod",
        p: ["Kod jest otwarty na licencji MIT, pod adresem [github.com/kmelve/vegmcp](https://github.com/kmelve/vegmcp). Zgłoszenia i poprawki są mile widziane."],
      },
      {
        h: "Zanim wyruszysz",
        p: [
          "Komunikaty pokazują to, co opublikował Statens vegvesen. Nie są prognozami, a zamknięcia i jazda w kolumnie mogą zacząć się bez długiego uprzedzenia. Przed przejazdem przez przełęcz sprawdź [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) lub zadzwoń pod 175.",
        ],
      },
    ],
    back: "Wróć na stronę główną",
  },
  lt: {
    title: "Apie vegmcp: kaip tai veikia",
    description: "Kas yra vegmcp, iš kur gaunami duomenys ir kaip MCP serveris, žemėlapis ir WebMCP veikia kartu.",
    h1: "Apie vegmcp",
    navShort: "Apie",
    lead:
      "vegmcp yra [MCP serveris](https://modelcontextprotocol.io/), kuris AI asistentams perduoda Norvegijos kalnų perėjų ir tunelių būklę iš Statens vegvesen, Norvegijos viešųjų kelių administracijos. Jis nemokamas, nereikalauja prisijungti ir gali tik skaityti duomenis. Tai bandomasis projektas.",
    sections: [
      {
        h: "Vienas adresas visiems asistentams",
        p: [
          "Visi įrankiai yra viename adresu: https://vegmcp.no/mcp. Jis veikia per MCP naudojant Streamable HTTP ir nereikalauja prisijungti. Asistentas iškviečia įrankius ir gauna struktūrizuotus duomenis, visada su šaltiniu ir laiku, kada duomenys buvo nuskaityti.",
        ],
        list: [
          ["mountain_pass_status", "Maždaug 90 kalnų perėjų, kurias skelbia Statens vegvesen, būklė: atvira, važiavimas kolona, kartais uždaroma, uždaryta arba uždaryta žiemai. Daugeliui jų taip pat Statens vegvesen prognozė ateinančioms šešioms valandoms. Paklausus apie vieną uždarytą perėją arba perėją, kurioje važiuojama kolona, pateikiama ir priežastis iš pranešimo bei tai, ką Statens vegvesen rašo apie atidarymą."],
          ["trip_check", "Patikrina planuojamą kelionę tomis valandomis, kai važiuosite, kartu su perėjomis ir tuneliais maršrute. Tarp Oslo ir Bergen, Trondheim, Haugesund arba Karmøy, taip pat tarp Bergen ir Sogndal, ji dar surikiuoja kelius per kalnus pagal kelio būklę ir Statens vegvesen riziką artimiausioms šešioms valandoms, o ne pagal važiavimo laiką."],
          ["tunnel_status", "Tunelių, kuriuos rodo [vegvesen.no](https://www.vegvesen.no/trafikk/), būklė: jų apie 40, tarp jų Oslofjordtunnelen."],
          ["road_messages", "Eismo pranešimai pagal kelio numerį, tipą, laiką ar vietovę: uždarymai, kelio darbai, nuošliaužos ir avarijos."],
          ["list_mountain_passes", "Perėjos, kurias stebi vegmcp, su kelio numeriu ir regionu."],
          ["pass_changes", "Kas pasikeitė nuo paskutinio asistento klausimo."],
          ["crossing_window", "Kada važiuoti per kalnų perėją per ateinančias 48 valandas: geriausi laikai, vengtini laikai ir ateinanti savaitė, pagal Norvegijos meteorologijos instituto prognozę palei kelią ir Statens vegvesen uždarymo riziką. Įrankis surikiuoja laikus; jis nesako, kad važiuoti saugu."],
          ["heavy_vehicles", "Žiemos taisyklės transporto priemonėms, sveriančioms daugiau kaip 3500 kg: grandinės, padangos, baudos ir važiavimas kolona, anglų, norvegų, lenkų ar lietuvių kalba, kiekviena su nuoroda į Statens vegvesen puslapį. Perėjai taip pat kelio klasė, ilgiausia transporto priemonė ir mažiausias aukštis iš NVDB, Statens vegvesen kelių duomenų bazės. Taisyklės turi ir [atskirus puslapius vairuotojams](https://vegmcp.no/lt/sunkvezimiai/)."],
          ["pass_profile", "Kiek status ir vingiuotas kelias per perėją, išmatuotas pagal paties kelio liniją su aukščiais iš NVDB: aukščiausias taškas, kilimas iš kiekvienos pusės su stačiausia 500 m atkarpa, serpantinų skaičius ir kiek kelias ilgesnis už tiesią liniją. Jei žinome perėjų, kurios toje pačioje kelionėje gali viena kitą pakeisti, nurodo švelnesnę."],
          ["report_problem", "Leidžia asistentui pranešti apie įrankį, kuris sugedo, kažko trūko arba buvo neaiškus. Pranešimas pasiekia mus per Sentry."],
        ],
      },
      {
        h: "Žemėlapis pokalbyje",
        p: [
          "Asistentai, palaikantys [MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview), tarp jų Claude, ChatGPT, VS Code ir Goose, rodo žemėlapį tiesiai pokalbyje, kai atsako apie perėjas, tunelius ar kelionę. Kiekviena perėja ir tunelis nuspalvinti pagal būklę, nesklandumai išvardyti šalia žemėlapio, o kiekvienas jų veda į savo puslapį [vegvesen.no](https://www.vegvesen.no/trafikk/). Kol žemėlapis atidarytas, jis atsinaujina kas penkias minutes.",
          "Asistentai be MCP Apps gauna tuos pačius duomenis tekstu. Žemėlapio duomenys iš [Kartverket](https://www.kartverket.no/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).",
        ],
      },
      {
        h: "Pranešimai, kai būklė pasikeičia",
        p: [
          "Adresas taip pat palaiko [MCP Events](https://modelcontextprotocol.io/seps/3415-events-extension), MCP plėtinį, kuris dar yra beta versijos. Su juo asistentas ar programėlė gali užsiprenumeruoti perėjos ar tunelio būklės pasikeitimus, pavyzdžiui, tik Haukelifjell uždarymus ir važiavimą kolona, užuot klausę vėl ir vėl.",
          "Įvykiai vadinasi pass.status_changed ir tunnel.status_changed. Jie pristatomi, kai klientas paklausia (poll), arba kaip webhook klientui nurodytu adresu, kaip daro ChatGPT. Abu būdai remiasi istorija, kurią įrašome kas 15 minučių, todėl pakeitimas gali ateiti iki ketvirčio valandos po to, kai įvyko. Kiekvienas įvykis nurodo perėją ar tunelį, būklę prieš ir po bei Statens vegvesen kaip šaltinį. Pranešimo tekstą duoda būklės įrankiai. Kol kas nedaug asistentų palaiko MCP Events; kiti gali naudoti pass_changes. Webhook atveju saugome kliento nurodytą adresą ir pasirašymo raktą ir ištriname juos, kai prenumerata baigiasi ar nustoja galioti, ne vėliau kaip po savaitės be atnaujinimo.",
        ],
      },
      {
        h: "WebMCP svetainėje vegmcp.no",
        p: [
          "Svetainė užregistruoja tuos pačius įrankius jūsų naršyklėje naudodama [WebMCP](https://github.com/webmachinelearning/webmcp), W3C Web Machine Learning Community Group žiniatinklio standarto projektą. AI agentas jūsų naršyklėje gali čia pasitikrinti būklę, jums nieko nediegiant.",
          "Tai veikia tik naršyklėse, kurios priėmė WebMCP, ir kol kas yra eksperimentinė funkcija. Naršyklės be WebMCP nieko papildomai neįkelia.",
        ],
      },
      {
        h: "Iš kur gaunami duomenys",
        p: [
          "Eismo pranešimai gaunami iš Statens vegvesen [DATEX](https://www.vegvesen.no/en/fag/technology/open-data/a-selection-of-open-data/what-is-datex/) duomenų paslaugos pagal [Norvegijos atvirųjų valdžios duomenų licenciją (NLOD)](https://data.norge.no/nlod/en/2.0). Daugumos kalnų perėjų būklė gaunama iš DATEX perėjų paslaugos, kurią Statens vegvesen vis dar vadina ankstyvuoju bandymu. Ji taip pat duoda prognozę ateinančioms šešioms valandoms. Tuneliai ir perėjos, kurių DATEX neapima, nuskaitomi iš viešų [eismo puslapių vegvesen.no](https://www.vegvesen.no/trafikk/) kas 15 minučių. Ši užduotis skaito ne daugiau kaip keturis kartus per valandą, niekada neprisijungia ir kiekvienoje užklausoje nurodo, kas ji yra.",
          "Tai, kas nuskaityta iš [vegvesen.no](https://www.vegvesen.no/trafikk/), išsaugoma kaip vienas failas, iš kurio atsako serveris. Jei jis senesnis nei 45 minutės, serveris pagal jį neatsako.",
          "Kas 15 minučių taip pat įrašome, kas pasikeitė būklėje ir pranešimuose, o kartą per valandą šešių valandų prognozę. Taip kiekviena [kalnų perėja](https://vegmcp.no/lt/perejos/) ir kiekvienas [tunelis](https://vegmcp.no/lt/tuneliai/) turi puslapį, kuris prasideda atsakymu: ar atvira, kokia rizika artimiausiomis valandomis ir kada tai patikrinta, o istorija yra žemiau. Kai negauname naujos orų prognozės, puslapis rodo ankstesnę, ne senesnę kaip šešių valandų, ir nurodo, kada ji gauta. Pradėjome 2026 m. gruodžio 11 d.",
          "Paveikslėlis kiekvieno perėjos ir tunelio puslapio viršuje rodo būklę dabar ir orus toje vietoje artimiausią valandą. Orai yra [Norvegijos meteorologijos instituto (MET Norway)](https://api.met.no/) prognozė pagal CC BY 4.0. Prognozės tai vietai klausiame, kai puslapis kuriamas, ir naudojame atsakymą, kol MET nepasako, kad jis paseno. Orai naudojami tik svetainėje, ne atsakymuose, kuriuos gauna asistentas.",
          "Kiekvienos [perėjos](https://vegmcp.no/lt/perejos/) puslapis ir maršrutų puslapiai (kol kas norvegų ir anglų kalbomis) rodo greituosius įkroviklius prie perėjos iš [NOBIL](https://info.nobil.no/api), Enova įkrovimo stočių registro, pagal CC BY 4.0. Kol kas įkrovikliai naudojami tik svetainėje.",
          "Pranešimų tekstas lieka norvegų kalba ir nepakeistas, kaip reikalauja Statens vegvesen sąlygos. vegmcp nėra susijęs su Statens vegvesen.",
        ],
      },
      {
        h: "Kuo sukurta",
        p: [
          "Serveris veikia [Vercel](https://vercel.com/) ir sukurtas su Vercel [eve](https://vercel.com/eve). MCP adresas naudoja oficialų [MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk), nes jis leidžia įrankiams perduoti žemėlapį. Žemėlapis sukurtas su MCP Apps, [Leaflet](https://leafletjs.com/) ir Kartverket žemėlapiais. Svetainė sukurta su [Astro](https://astro.build/).",
        ],
      },
      {
        h: "Ką matuojame",
        id: "matavimai",
        p: [
          "MCP adresas naudoja [Sentry](https://sentry.io/), kad paslauga veiktų: kurie įrankiai iškviečiami, kiek laiko jie užtrunka, kurie sugenda ir kokia klaida, kai kažkas sugenda mūsų pusėje. Taip pat matome, kuri programėlė kreipiasi, pagal pavadinimą ir versiją, kuriuos ji siunčia. Sentry negauna to, ko klausia jūsų asistentas, ką atsako serveris, IP adresų, slapukų ar ko nors kito iš užklausos.",
          "Sentry taip pat praneša, kai nustoja veikti nuskaitymas iš [vegvesen.no](https://www.vegvesen.no/trafikk/) arba nepavyksta įrašyti istorijos. Jei įrankis sugenda mūsų pusėje, asistentas gali tai pranešti įrankiu report_problem: trumpa pastaba, ką bandė padaryti ir kas nepavyko. Svetainė naudoja Vercel Web Analytics, be slapukų. Viskas, ką gauname, ir kiek laiko tai saugome, aprašyta [privatumo](https://vegmcp.no/lt/privatumas/) puslapyje.",
        ],
      },
      {
        h: "Atviras kodas",
        p: ["Kodas atviras pagal MIT licenciją, adresu [github.com/kmelve/vegmcp](https://github.com/kmelve/vegmcp). Pranešimai apie klaidas ir patobulinimai laukiami."],
      },
      {
        h: "Prieš važiuodami",
        p: [
          "Pranešimai rodo tai, ką paskelbė Statens vegvesen. Tai ne prognozės, o uždarymai ir važiavimas kolona gali prasidėti netikėtai. Prieš važiuodami per kalnų perėją patikrinkite [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) arba skambinkite 175.",
        ],
      },
    ],
    back: "Grįžti į pradžios puslapį",
  },
};

export { linkify } from "../lib/links";
