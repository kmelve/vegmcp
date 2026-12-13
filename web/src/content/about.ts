import type { Lang } from "./copy";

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

export const ABOUT_PATH: Record<Lang, string> = { nb: "/om/", en: "/en/about/" };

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
          ["mountain_pass_status", "Status for de rundt 90 fjellovergangene Statens vegvesen viser: åpen, kolonnekjøring, stengt i perioder, stengt eller vinterstengt. For mange også Statens vegvesens varsel for de neste seks timene."],
          ["trip_check", "Sjekker vegene på en planlagt tur for tidsrommet du kjører, med fjelloverganger og tunneler på ruten."],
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
          "Hvert 15. minutt lagrer vi også hva som har endret seg i status og meldinger, og én gang i timen varselet for de neste seks timene. Slik har hver [fjellovergang](https://vegmcp.no/fjell/) og [tunnel](https://vegmcp.no/tunnel/) en side med historikken sin. Vi begynte 11. desember 2026.",
          "Bildet øverst på siden til hver fjellovergang og tunnel viser status nå og været der neste time. Været er varselet fra [Meteorologisk institutt (MET Norway)](https://api.met.no/), under CC BY 4.0. Vi spør om varselet for stedet når siden lages, og bruker svaret til MET sier det er utdatert. Været brukes bare på nettsiden, ikke i svarene til assistenten.",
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
          ["mountain_pass_status", "Status for the roughly 90 mountain passes Statens vegvesen lists: open, convoy driving, closed at times, closed or closed for the winter. For many, also Statens vegvesen's forecast for the next six hours."],
          ["trip_check", "Checks the roads on a planned trip for the hours you drive, with the passes and tunnels on the route."],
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
          "Every 15 minutes we also save what has changed in status and messages, and once an hour the six-hour forecast. That gives each [mountain pass](https://vegmcp.no/en/pass/) and [tunnel](https://vegmcp.no/en/tunnel/) a page with its history. We started on 11 December 2026.",
          "The picture at the top of each mountain pass and tunnel page shows its status now and the weather there for the next hour. The weather is the forecast from the [Norwegian Meteorological Institute (MET Norway)](https://api.met.no/), under CC BY 4.0. We ask for the forecast for that spot when the page is made, and reuse the answer until MET says it's out of date. The weather is only used on the website, not in the answers your assistant gets.",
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
};

export { linkify } from "../lib/links";
