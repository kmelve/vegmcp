export type Lang = "nb" | "en";

export const copy = {
  nb: {
    lang: "nb",
    title: "vegmcp: fjelloverganger og trafikkmeldinger for AI-agenter",
    description:
      "En MCP-server som gir Claude, ChatGPT og andre agenter sanntidsstatus for norske veger og fjelloverganger, med data fra Statens vegvesen.",
    switchLabel: "English",
    switchHref: "/en/",
    badge: "Prototype",
    h1: "Spør agenten din om fjellet er åpent",
    lead:
      "vegmcp kobler AI-assistenten din til Statens vegvesens trafikkmeldinger. Planlegg turen over Hardangervidda, Haukelifjell eller Filefjell og få vite om vegen er åpen, har kolonnekjøring eller er stengt.",
    installH: "Kom i gang",
    remoteH: "Claude, ChatGPT og andre med tilkoblinger",
    remoteP: "Legg til en egendefinert tilkobling med denne adressen. Ingen innlogging.",
    codeH: "Claude Code",
    localH: "Lokalt, med egen DATEX-konto",
    localP: "Kjør serveren på din egen maskin med en gratis DATEX-konto fra Statens vegvesen.",
    toolsH: "Hva agenten kan spørre om",
    tools: [
      ["mountain_pass_status", "Status for fjelloverganger: åpen, kolonnekjøring, periodevis stengt, stengt eller vinterstengt."],
      ["trip_check", "Sjekker vegene på en planlagt tur i tidsrommet du kjører, og gir en kort vurdering."],
      ["road_messages", "Trafikkmeldinger filtrert på vegnummer, type, tidspunkt eller område."],
      ["list_mountain_passes", "Fjellovergangene som følges, med vegnummer og region."],
    ],
    promptsH: "Prøv å spørre",
    prompts: [
      "Vi kjører Oslo–Bergen over Hardangervidda fredag kl. 8. Er det kolonnekjøring?",
      "Hvilke fjelloverganger er stengt akkurat nå?",
      "Er det noe på E16 over Filefjell i ettermiddag?",
    ],
    caveatH: "Greit å vite",
    caveats: [
      "Meldingene viser det Statens vegvesen har publisert. De er ikke prognoser, og stenginger og kolonner kan komme på kort varsel.",
      "Sjekk alltid vegvesen.no/trafikk eller ring 175 før du kjører over fjellet.",
    ],
    creditH: "Data",
    credit:
      "Trafikkdata fra Statens vegvesen (DATEX II), under Norsk lisens for offentlige data (NLOD). vegmcp er ikke tilknyttet Statens vegvesen.",
    built: "Bygget med eve fra Vercel.",
  },
  en: {
    lang: "en",
    title: "vegmcp: Norwegian mountain passes and road status for AI agents",
    description:
      "An MCP server that gives Claude, ChatGPT and other agents live status for Norwegian roads and mountain passes, with data from Statens vegvesen.",
    switchLabel: "Norsk",
    switchHref: "/",
    badge: "Prototype",
    h1: "Ask your agent if the mountain pass is open",
    lead:
      "vegmcp connects your AI assistant to traffic messages from Statens vegvesen, the Norwegian Public Roads Administration. Plan a drive over Hardangervidda, Haukelifjell or Filefjell and find out if the road is open, running convoys or closed.",
    installH: "Get started",
    remoteH: "Claude, ChatGPT and other apps with connectors",
    remoteP: "Add a custom connector with this address. No sign-in.",
    codeH: "Claude Code",
    localH: "Locally, with your own DATEX account",
    localP: "Run the server on your own machine with a free DATEX account from Statens vegvesen.",
    toolsH: "What your agent can ask",
    tools: [
      ["mountain_pass_status", "Mountain pass status: open, convoy driving, closed for short periods, closed, or closed for the winter."],
      ["trip_check", "Checks the roads on a planned trip for the hours you drive, with a short verdict."],
      ["road_messages", "Traffic messages filtered by road number, type, time or area."],
      ["list_mountain_passes", "The passes we track, with road number and region."],
    ],
    promptsH: "Try asking",
    prompts: [
      "We're driving Oslo to Bergen over Hardangervidda on Friday at 8. Is there convoy driving?",
      "Which mountain passes are closed right now?",
      "Anything on the E16 over Filefjell this afternoon?",
    ],
    caveatH: "Good to know",
    caveats: [
      "Messages show what Statens vegvesen has published. They are not forecasts, and closures and convoys can start at short notice.",
      "Traffic message text stays in Norwegian, as Statens vegvesen published it. Their terms don't allow translating it. Road numbers, status and times are labelled in English.",
      "Always check vegvesen.no/trafikk or call 175 before you cross a mountain pass.",
    ],
    creditH: "Data",
    credit:
      "Traffic data from Statens vegvesen (DATEX II), under the Norwegian Licence for Open Government Data (NLOD). vegmcp is not affiliated with Statens vegvesen.",
    built: "Built with eve from Vercel.",
  },
} as const;
