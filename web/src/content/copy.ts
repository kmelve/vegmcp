/** The public source repository. */
export const REPO_URL = "https://github.com/kmelve/vegmcp";

/** Who made it, credited in the footer. */
export const AUTHOR = {
  name: "Knut Melvær",
  x: "https://x.com/kmelve",
  linkedin: "https://www.linkedin.com/in/knutmelvaer/",
};

import type { Lang } from "./langs";
export type { Lang } from "./langs";

/** A value the user types into a client's form, shown with a copy button. */
type Field = { label: string; value: string };
/** A file the user picks in a client's form, such as an icon. */
type Download = { label: string; href: string; file: string };
type Client = { id: string; name: string; note: string; steps: string[]; fields?: Field[]; download?: Download };
type Card = { title: string; text: string };
type DevKey = "claudeCode" | "cursor" | "vscode" | "vscodeInsiders" | "lmStudio" | "codex" | "gemini" | "many" | "other";

export type Copy = {
  lang: Lang;
  title: string;
  description: string;
  badge: string;
  h1: string;
  lead: string;
  ctaPrimary: string;
  ctaSecondary: string;
  board: { h: string; lead: string; loading: string; failed: string; none: string; read: string; saved: string; checking: string; more: string; states: Record<string, string> };
  example: { label: string; you: string; before: string; after: string; road: string; message: string; source: string };
  whoH: string;
  who: Card[];
  askH: string;
  askLead: string;
  prompts: string[];
  installH: string;
  installLead: string;
  urlLabel: string;
  copy: string;
  copied: string;
  openIn: string;
  apps: Client[];
  devH: string;
  devLead: string;
  dev: Record<DevKey, { name: string; note: string }>;
  knowsH: string;
  knows: Card[];
  faqH: string;
  faq: [string, string][];
  safety: string;
  creditH: string;
  credit: string;
  built: string;
  /** Footer line on what Sentry gets, linking to the full text on the about page. */
  measured: string;
  measuredLink: string;
  /** Footer link to the source code on GitHub. */
  source: string;
  madeBy: string;
};


export const copy: Record<Lang, Copy> = {
  nb: {
    lang: "nb",
    title: "vegmcp: spør AI-assistenten om fjellet er åpent",
    description:
      "Koble Claude, ChatGPT eller en annen AI-assistent til trafikkmeldingene fra Statens vegvesen. Få vite om fjellovergangen er åpen, har kolonnekjøring eller er stengt før du kjører.",
    badge: "Pilot",
    h1: "Er fjellet åpent? Spør assistenten din.",
    lead:
      "vegmcp gir AI-assistenten din trafikkmeldingene fra Statens vegvesen. Spør om turen du skal kjøre, og få vite om fjellovergangen er åpen, har kolonnekjøring eller er stengt. Gratis, uten innlogging.",
    ctaPrimary: "Legg til i assistenten",
    ctaSecondary: "Se hva du kan spørre om",
    board: {
      h: "Fjelloverganger nå",
      lead: "Dette er det assistenten din ser: status fra Statens vegvesens datatjeneste DATEX, og fra [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) for fjelloverganger DATEX ikke dekker.",
      loading: "Henter status …",
      failed: "Fikk ikke hentet status akkurat nå. Se [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/).",
      none: "Statens vegvesen lister ingen fjelloverganger akkurat nå. Det er uvanlig, så sjekk [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) før du kjører.",
      read: "Lest fra Statens vegvesen kl.",
      saved: "Status fra kl.",
      checking: "ser etter oppdateringer …",
      more: "Åpne",
      states: { open: "Åpen", caution: "Åpen, varsel", convoy: "Kolonnekjøring", intermittent_closures: "Periodevis stengt", closed: "Stengt", winter_closed: "Vinterstengt", unknown: "Ukjent" },
    },
    example: {
      label: "Eksempel",
      you: "Vi skal til Geilo fredag ettermiddag via Hemsedal. Er fjellet åpent?",
      before: "Rv52 over Hemsedalsfjellet er stengt akkurat nå. Statens vegvesen skriver:",
      after: "Rv7 over Hardangervidda er åpen, så den kan være et alternativ. Vil du at jeg sjekker igjen før dere drar?",
      road: "Rv52 Hemsedalsfjellet",
      message: "Stengt på grunn av uvær. Ny vurdering kl. 14:00.",
      source: "Kilde: Statens vegvesen",
    },
    whoH: "Laget for deg som skal over fjellet",
    who: [
      { title: "Hyttetur og ferie", text: "Påske, vinterferie og fredag ettermiddag. Spør før dere pakker bilen, og få beskjed hvis noe endrer seg." },
      { title: "Yrkessjåfører", text: "Varebil, buss og lastebil. Sjekk kolonnetider og stenginger på ruta for hele skiftet, ikke bare akkurat nå." },
      { title: "Turister i leiebil", text: "Assistenten forklarer status og tidspunkt på turistens språk, og viser meldingen fra Statens vegvesen slik den er skrevet." },
      { title: "Lange turer", text: "Ruter med flere fjelloverganger samme dag. Assistenten sjekker hver av dem for tidsrommet dere kjører." },
    ],
    askH: "Spør som du ville spurt en venn",
    askLead: "Assistenten finner ut hvilke veger turen bruker, sjekker dem for tidspunktet du kjører, og sier fra hvis noe er stengt.",
    prompts: [
      "Vi kjører Oslo–Bergen over Hardangervidda fredag kl. 8. Er det kolonnekjøring?",
      "Hvilke fjelloverganger er stengt akkurat nå?",
      "Er Oslofjordtunnelen åpen i kveld?",
      "Er det noe på E16 over Filefjell i ettermiddag?",
      "Sjekk Haukelifjell igjen om en time og si fra hvis noe har endret seg.",
    ],
    installH: "Legg den til",
    installLead: "Du trenger ingen app og ingen konto. Kopier adressen, og følg stegene for assistenten du bruker:",
    urlLabel: "Adresse",
    copy: "Kopier",
    copied: "Kopiert",
    openIn: "Legg til i",
    apps: [
      { id: "claude", name: "Claude", note: "claude.ai, Claude Desktop og mobilappen", steps: ["Åpne Customize og velg Connectors.", "Velg Add custom connector og lim inn adressen.", "Velg No sign-in og lagre. På Team og Enterprise legger en Owner den til under Organization settings."] },
      {
        id: "chatgpt",
        name: "ChatGPT",
        note: "Business, Enterprise og Edu",
        steps: [
          "Åpne Plugins, velg + og så Add custom MCP server.",
          "Fyll inn Name og Description med tekstene under. Under Choose icon kan du bruke ikonet under (PNG, under 10 KB).",
          "Lim inn adressen i Server URL under Connection, og velg No authentication under Authentication.",
          "Kryss av for I understand and want to continue, og velg Create as a plugin.",
        ],
        fields: [
          { label: "Name", value: "VegMCP" },
          { label: "Description", value: "vegmcp gir AI-assistenten din trafikkmeldingene fra Statens vegvesen. Spør om turen du skal kjøre, og få vite om fjellovergangen er åpen, har kolonnekjøring eller er stengt. Gratis, uten innlogging." },
        ],
        download: { label: "Last ned ikonet", href: "/icon-512.png", file: "vegmcp.png" },
      },
      { id: "lechat", name: "Le Chat", note: "Mistral", steps: ["Åpne Connectors og velg + Add Connector.", "Velg Custom MCP Connector, kall den vegmcp og lim inn adressen."] },
      { id: "grok", name: "Grok", note: "grok.com", steps: ["Gå til grok.com/connectors og velg New Connector.", "Velg Custom og lim inn adressen."] },
      { id: "muse", name: "Meta Muse", note: "Settes opp i chatten", steps: ["Skriv til Muse: «Koble til MCP-serveren på denne adressen. Den bruker HTTP og trenger ingen innlogging.»", "Lim inn adressen i samme melding."] },
    ],
    devH: "For utviklere og kodeverktøy",
    devLead: "vegmcp er en ekstern MCP-server (Streamable HTTP) uten autentisering. Alle verktøyene er skrivebeskyttet.",
    dev: {
      claudeCode: { name: "Claude Code", note: "Kjør i terminalen" },
      cursor: { name: "Cursor", note: "Åpner Cursor og legger til serveren" },
      vscode: { name: "VS Code", note: "GitHub Copilot i agentmodus" },
      vscodeInsiders: { name: "VS Code Insiders", note: "Åpner VS Code Insiders og legger til serveren" },
      codex: { name: "Codex", note: "Terminal, app og IDE-utvidelse deler oppsettet" },
      gemini: { name: "Gemini CLI", note: "Kjør i terminalen" },
      lmStudio: { name: "LM Studio", note: "Åpner LM Studio og legger til serveren" },
      many: { name: "Mange apper på én gang", note: "Windsurf, Zed, OpenCode, Claude Desktop og flere, med add-mcp" },
      other: { name: "Andre MCP-klienter", note: "Konfigurasjon for en Streamable HTTP-server" },
    },
    knowsH: "Hva assistenten får vite",
    knows: [
      { title: "Fjelloverganger og tunneler", text: "Åpen, kolonnekjøring, periodevis stengt, stengt eller vinterstengt, for rundt 90 fjelloverganger og 40 tunneler, som Oslofjordtunnelen. For mange fjelloverganger også Statens vegvesens varsel for de neste seks timene." },
      { title: "Turen din, time for time", text: "Alle vegene på ruta i tidsrommet du kjører, med en kort vurdering." },
      { title: "Trafikkmeldinger", text: "Stenginger, vegarbeid og hendelser på et vegnummer, i et område eller på et tidspunkt." },
      { title: "Hva som har endret seg", text: "Assistenten kan sjekke igjen senere og si fra bare om det som er nytt: stengt, åpnet igjen eller kolonne." },
    ],
    faqH: "Spørsmål og svar",
    faq: [
      ["Koster det noe?", "Nei. vegmcp er gratis og krever ingen innlogging. Du trenger en AI-assistent som kan bruke eksterne MCP-servere."],
      ["Er dette fra Statens vegvesen?", "Nei. vegmcp er et uavhengig prosjekt som bruker åpne data fra Statens vegvesen. Det er ikke laget eller godkjent av dem."],
      ["Hvor ferske er opplysningene?", "Trafikkmeldinger og status for de fleste fjelloverganger kommer fra Statens vegvesens datatjeneste DATEX og er bare noen minutter gamle. Tunneler og fjelloverganger som DATEX ikke dekker, leser vi fra [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) hvert 15. minutt. Assistenten sier alltid når dataene ble lest."],
      ["Kan assistenten si om fjellovergangen kommer til å stenge?", "For mange fjelloverganger har Statens vegvesen et varsel for de neste seks timene, med sjansen for stenging eller kolonnekjøring. Assistenten får det varselet når det finnes. Det er Statens vegvesens anslag, ikke en garanti, og stenginger kan komme på kort varsel."],
      ["Kan assistenten si hvilken veg over fjellet jeg bør ta?", "Ja, mellom Oslo og [Bergen](https://vegmcp.no/rute/oslo-bergen), [Trondheim](https://vegmcp.no/rute/oslo-trondheim) og [Haugesund](https://vegmcp.no/rute/oslo-haugesund), og mellom [Bergen og Sogndal](https://vegmcp.no/rute/bergen-sogndal). Vegene står i rekkefølge etter vegstatus og Statens vegvesens risiko for stenging og kolonnekjøring de neste seks timene, ikke etter kjøretid. Ligger de omtrent likt, sier vi det. Skal du kjøre senere, får du statusen nå, men ingen anbefaling."],
      ["Kan jeg se hvordan en fjellovergang har vært før?", "Ja. Hver fjellovergang og tunnel har en egen side med status nå og meldingene fra Statens vegvesen over tid. Vi begynte å lagre historikken 11. desember 2026, så den blir lengre utover vinteren."],
      ["Kan jeg få beskjed når en fjellovergang stenger?", "Ja, hvis assistenten eller appen din støtter MCP Events, en ny utvidelse av MCP. ChatGPT gjør det i Work-chatter. Den kan da abonnere på statusendringer for fjelloverganger og tunneler og få dem innen omtrent et kvarter. Få assistenter støtter det ennå. Ellers kan du be assistenten sjekke igjen senere, så forteller den hva som er nytt."],
      ["Hvorfor snør det på siden til fjellovergangen?", "Bildet øverst på siden til hver fjellovergang og tunnel viser været der neste time, fra Meteorologisk institutt (MET Norway), og status fra Statens vegvesen: bom når vegen er stengt, kolonne bak brøytebilen ved kolonnekjøring. Det er bare et bilde. Status og meldinger står under det."],
      ["Hvorfor står meldingene alltid på norsk?", "Statens vegvesens vilkår sier at meldingsteksten ikke skal oversettes eller endres. Vegnummer, status og tidspunkt forklares på språket du skriver på."],
      ["Hva lagres om meg?", "Ingenting om deg. Assistenten sender bare spørsmålet om veger og tidspunkt, og vi lagrer ikke spørsmålene. Vi teller bare hvilke verktøy, fjelloverganger og veger det spørres om, uten å vite hvem som spør. Alt annet du skriver, blir hos den som leverer assistenten."],
      ["Hva måler dere?", "Vi bruker Sentry til å se hvilke verktøy som brukes, hvor raskt de svarer og hva som feiler. Sentry får ikke hva du spør om, hva serveren svarer eller IP-adressen din. Nettsiden bruker Vercel Web Analytics uten informasjonskapsler."],
      ["Hva gjør assistenten hvis noe ikke virker?", "Den kan melde fra til oss med verktøyet report_problem: en kort beskrivelse av hva den prøvde og hva som gikk galt. Du kan også melde fra på GitHub."],
    ],
    safety: "Meldingene viser det Statens vegvesen har publisert. De er ikke prognoser, og stenginger og kolonner kan komme på kort varsel. Sjekk [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) eller ring 175 før du kjører over fjellet.",
    creditH: "Data",
    credit: "Data fra Statens vegvesen under Norsk lisens for offentlige data (NLOD): datatjenesten DATEX, vegdatabasen NVDB og, i piloten, [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/). Kilde: Statens vegvesen. vegmcp er ikke tilknyttet Statens vegvesen.",
    built: "Bygget med eve fra Vercel.",
    measured: "Vi bruker Sentry til å se feil og hvor raskt verktøyene svarer. Sentry får ikke hva du spør om, hva serveren svarer eller IP-adressen din.",
    measuredLink: "Hva vi måler",
    source: "Kildekode (MIT)",
    madeBy: "Laget av",
  },
  en: {
    lang: "en",
    title: "vegmcp: ask your AI assistant if the mountain pass is open",
    description:
      "Connect Claude, ChatGPT or another AI assistant to traffic messages from the Norwegian Public Roads Administration. Find out whether a mountain pass is open, running convoys or closed before you drive.",
    badge: "Pilot",
    h1: "Is the mountain pass open? Ask your assistant.",
    lead:
      "vegmcp gives your AI assistant the traffic messages from Statens vegvesen, the Norwegian Public Roads Administration. Ask about the drive you're planning, and find out whether the pass is open, running convoys or closed. Free, with no sign-in.",
    ctaPrimary: "Add it to your assistant",
    ctaSecondary: "See what you can ask",
    board: {
      h: "Mountain passes now",
      lead: "This is what your assistant sees: status from Statens vegvesen's DATEX data service, and from [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) for passes DATEX doesn't cover. Messages stay in Norwegian.",
      loading: "Loading status …",
      failed: "Couldn't load the status right now. See [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/).",
      none: "Statens vegvesen lists no mountain passes right now. That's unusual, so check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) before you drive.",
      read: "Read from Statens vegvesen at",
      saved: "Status as of",
      checking: "checking for updates …",
      more: "Open",
      states: { open: "Open", caution: "Open, warning", convoy: "Convoy driving", intermittent_closures: "Closed at times", closed: "Closed", winter_closed: "Closed for winter", unknown: "Unknown" },
    },
    example: {
      label: "Example",
      you: "We're driving to Geilo on Friday afternoon via Hemsedal. Is the pass open?",
      before: "Rv52 over Hemsedalsfjellet is closed right now, and Statens vegvesen will reassess at 14:00. Their message, as published in Norwegian:",
      after: "Rv7 over Hardangervidda is open, so it could be an alternative. Want me to check again before you leave?",
      road: "Rv52 Hemsedalsfjellet",
      message: "Stengt på grunn av uvær. Ny vurdering kl. 14:00.",
      source: "Source: Statens vegvesen",
    },
    whoH: "Made for anyone crossing the mountains",
    who: [
      { title: "Visiting Norway", text: "Driving a rental car in winter? Your assistant explains the status and times in English, and shows the official message as Statens vegvesen wrote it." },
      { title: "Cabin trips and holidays", text: "Easter, winter break and Friday afternoons. Ask before you pack the car, and hear about it if something changes." },
      { title: "Professional drivers", text: "Vans, buses and trucks. Check convoy times and closures on your route for the whole shift, not just right now." },
      { title: "Long drives", text: "Routes with several passes in one day. Your assistant checks each of them for the hours you drive." },
    ],
    askH: "Ask the way you'd ask a friend",
    askLead: "Your assistant works out which roads the trip uses, checks them for the time you drive, and tells you if anything is closed.",
    prompts: [
      "We're driving Oslo to Bergen over Hardangervidda on Friday at 8. Is there convoy driving?",
      "Which mountain passes are closed right now?",
      "Is Oslofjordtunnelen open tonight?",
      "Anything on the E16 over Filefjell this afternoon?",
      "Check Haukelifjell again in an hour and tell me if anything has changed.",
    ],
    installH: "Add it",
    installLead: "You need no app and no account. Copy the address, then follow the steps for the assistant you use:",
    urlLabel: "Address",
    copy: "Copy",
    copied: "Copied",
    openIn: "Add to",
    apps: [
      { id: "claude", name: "Claude", note: "claude.ai, Claude Desktop and the mobile app", steps: ["Open Customize and choose Connectors.", "Choose Add custom connector and paste the address.", "Choose No sign-in and save. On Team and Enterprise, an Owner adds it under Organization settings."] },
      {
        id: "chatgpt",
        name: "ChatGPT",
        note: "Business, Enterprise and Edu",
        steps: [
          "Open Plugins, choose + and then Add custom MCP server.",
          "Fill in Name and Description with the text below. Under Choose icon you can use the icon below (PNG, under 10 KB).",
          "Paste the address into Server URL under Connection, and choose No authentication under Authentication.",
          "Tick I understand and want to continue, and choose Create as a plugin.",
        ],
        fields: [
          { label: "Name", value: "VegMCP" },
          { label: "Description", value: "vegmcp gives your AI assistant the traffic messages from Statens vegvesen, the Norwegian Public Roads Administration. Ask about the drive you're planning, and find out whether the pass is open, running convoys or closed. Free, with no sign-in." },
        ],
        download: { label: "Download the icon", href: "/icon-512.png", file: "vegmcp.png" },
      },
      { id: "lechat", name: "Le Chat", note: "Mistral", steps: ["Open Connectors and choose + Add Connector.", "Choose Custom MCP Connector, name it vegmcp and paste the address."] },
      { id: "grok", name: "Grok", note: "grok.com", steps: ["Go to grok.com/connectors and choose New Connector.", "Choose Custom and paste the address."] },
      { id: "muse", name: "Meta Muse", note: "Set up in the chat", steps: ["Tell Muse: \"Connect to the MCP server at this address. It uses HTTP and needs no sign-in.\"", "Paste the address in the same message."] },
    ],
    devH: "For developers and coding tools",
    devLead: "vegmcp is a remote MCP server (Streamable HTTP) with no authentication. Every tool is read-only.",
    dev: {
      claudeCode: { name: "Claude Code", note: "Run in your terminal" },
      cursor: { name: "Cursor", note: "Opens Cursor and adds the server" },
      vscode: { name: "VS Code", note: "GitHub Copilot in agent mode" },
      vscodeInsiders: { name: "VS Code Insiders", note: "Opens VS Code Insiders and adds the server" },
      codex: { name: "Codex", note: "The CLI, app and IDE extension share one setup" },
      gemini: { name: "Gemini CLI", note: "Run in your terminal" },
      lmStudio: { name: "LM Studio", note: "Opens LM Studio and adds the server" },
      many: { name: "Many apps at once", note: "Windsurf, Zed, OpenCode, Claude Desktop and more, with add-mcp" },
      other: { name: "Other MCP clients", note: "Config for a Streamable HTTP server" },
    },
    knowsH: "What your assistant learns",
    knows: [
      { title: "Mountain passes and tunnels", text: "Open, convoy driving, closed for short periods, closed, or closed for the winter, for about 90 passes and 40 tunnels, such as Oslofjordtunnelen. For many passes, also Statens vegvesen's forecast for the next six hours." },
      { title: "Your trip, hour by hour", text: "Every road on the route for the hours you drive, with a short verdict." },
      { title: "Traffic messages", text: "Closures, roadworks and incidents on a road number, in an area or at a given time." },
      { title: "What has changed", text: "Your assistant can check again later and tell you only what's new: closed, reopened or convoy driving." },
    ],
    faqH: "Questions and answers",
    faq: [
      ["Does it cost anything?", "No. vegmcp is free and needs no sign-in. You need an AI assistant that can use remote MCP servers."],
      ["Is this from Statens vegvesen?", "No. vegmcp is an independent project using open data from Statens vegvesen. It isn't made or endorsed by them."],
      ["How fresh is the information?", "Traffic messages and the status of most mountain passes come from Statens vegvesen's DATEX data service and are only minutes old. Tunnels, and passes DATEX doesn't cover, are read from [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) every 15 minutes. Your assistant always tells you when the data was read."],
      ["Can my assistant tell me if a pass is about to close?", "For many passes, Statens vegvesen publishes a forecast for the next six hours, with the chance of a closure or convoy driving. Your assistant gets that forecast where there is one. It's Statens vegvesen's estimate, not a promise, and closures can start at short notice."],
      ["Can my assistant tell me which road over the mountains to take?", "Yes, between Oslo and [Bergen](https://vegmcp.no/en/route/oslo-bergen), [Trondheim](https://vegmcp.no/en/route/oslo-trondheim) and [Haugesund](https://vegmcp.no/en/route/oslo-haugesund), and between [Bergen and Sogndal](https://vegmcp.no/en/route/bergen-sogndal). The roads are in order by road status and Statens vegvesen's risk of a closure and convoy driving over the next six hours, not by driving time. When they are about equal, we say so. If you leave later than that, you get the status now but no recommendation."],
      ["Can I see how a pass has been before?", "Yes. Each mountain pass and tunnel has its own page with its status now and Statens vegvesen's messages over time. We started keeping this history on 11 December 2026, so it grows through the winter."],
      ["Can I get told when a pass closes?", "Yes, if your assistant or app supports MCP Events, a new MCP extension. ChatGPT does in Work chats. It can then subscribe to status changes for passes and tunnels and get them within about a quarter of an hour. Few assistants support it yet. Otherwise, ask your assistant to check again later and it will tell you what is new."],
      ["Why is it snowing on the pass page?", "The picture at the top of each mountain pass and tunnel page shows the weather there for the next hour, from the Norwegian Meteorological Institute (MET Norway), and the status from Statens vegvesen: a barrier when the road is closed, a column behind the plow for convoy driving. It's only a picture. The status and messages are below it."],
      ["Why are the messages always in Norwegian?", "Statens vegvesen's terms say the message text must not be translated or changed. Road numbers, status and times are explained in the language you write in."],
      ["What is stored about me?", "Nothing about you. Your assistant only sends the question about roads and times, and we don't store the questions. We only count which tools, mountain passes and roads are asked about, without knowing who asks. Everything else you write stays with your assistant's provider."],
      ["What do you measure?", "We use Sentry to see which tools are used, how fast they answer and what fails. Sentry doesn't get what you ask, what the server answers or your IP address. The website uses Vercel Web Analytics, without cookies."],
      ["What does my assistant do if something breaks?", "It can tell us with the report_problem tool: a short note on what it tried and what went wrong. You can also open an issue on GitHub."],
    ],
    safety: "Messages show what Statens vegvesen has published. They are not forecasts, and closures and convoys can start at short notice. Check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or call 175 before you cross a mountain pass.",
    creditH: "Data",
    credit: "Data from Statens vegvesen under the Norwegian Licence for Open Government Data (NLOD): the DATEX data service, the NVDB road database and, during the pilot, [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/). Source: Statens vegvesen. vegmcp is not affiliated with Statens vegvesen.",
    built: "Built with eve from Vercel.",
    measured: "We use Sentry to see errors and how fast the tools answer. Sentry doesn't get what you ask, what the server answers or your IP address.",
    measuredLink: "What we measure",
    source: "Source code (MIT)",
    madeBy: "Made by",
  },
  pl: {
    lang: "pl",
    title: "vegmcp: zapytaj asystenta AI, czy przełęcz jest otwarta",
    description:
      "Połącz Claude, ChatGPT lub innego asystenta AI z komunikatami drogowymi norweskiego urzędu dróg Statens vegvesen. Sprawdź przed wyjazdem, czy przełęcz górska jest otwarta, czy jest jazda w konwoju, czy jest zamknięta.",
    badge: "Pilotaż",
    h1: "Czy przełęcz jest otwarta? Zapytaj asystenta.",
    lead:
      "vegmcp daje twojemu asystentowi AI komunikaty drogowe od Statens vegvesen, norweskiego urzędu dróg publicznych. Zapytaj o planowaną trasę i dowiedz się, czy przełęcz jest otwarta, czy jest jazda w konwoju, czy jest zamknięta. Bezpłatnie i bez logowania.",
    ctaPrimary: "Dodaj do asystenta",
    ctaSecondary: "Zobacz, o co możesz zapytać",
    board: {
      h: "Przełęcze teraz",
      lead: "To widzi twój asystent: stan z usługi danych DATEX Statens vegvesen oraz z [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) dla przełęczy, których DATEX nie obejmuje. Komunikaty pozostają po norwesku.",
      loading: "Wczytywanie stanu …",
      failed: "Nie udało się teraz wczytać stanu. Zobacz [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/).",
      none: "Statens vegvesen nie podaje teraz żadnych przełęczy. To nietypowe, więc przed wyjazdem sprawdź [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/).",
      read: "Odczytano od Statens vegvesen o",
      saved: "Stan z",
      checking: "sprawdzanie aktualizacji …",
      more: "Otwórz",
      states: { open: "Otwarta", caution: "Otwarta, ostrzeżenie", convoy: "Jazda w konwoju", intermittent_closures: "Okresowo zamknięta", closed: "Zamknięta", winter_closed: "Zamknięta na zimę", unknown: "Nieznany" },
    },
    example: {
      label: "Przykład",
      you: "W piątek po południu jedziemy do Geilo przez Hemsedal. Czy przełęcz jest otwarta?",
      before: "Rv52 przez Hemsedalsfjellet jest teraz zamknięta, a Statens vegvesen oceni sytuację ponownie o 14:00. Ich komunikat, opublikowany po norwesku:",
      after: "Rv7 przez Hardangervidda jest otwarta, więc może być alternatywą. Mam sprawdzić jeszcze raz przed wyjazdem?",
      road: "Rv52 Hemsedalsfjellet",
      message: "Stengt på grunn av uvær. Ny vurdering kl. 14:00.",
      source: "Źródło: Statens vegvesen",
    },
    whoH: "Dla każdego, kto jedzie przez góry",
    who: [
      { title: "Podróż do Norwegii", text: "Jedziesz zimą wypożyczonym samochodem? Asystent wyjaśni stan i godziny po polsku i pokaże oficjalny komunikat tak, jak napisał go Statens vegvesen." },
      { title: "Domki i urlopy", text: "Wielkanoc, ferie zimowe i piątkowe popołudnia. Zapytaj, zanim spakujesz samochód, i dowiedz się, jeśli coś się zmieni." },
      { title: "Kierowcy zawodowi", text: "Busy, autobusy i ciężarówki. Sprawdź godziny konwojów i zamknięcia na trasie na całą zmianę, nie tylko na teraz." },
      { title: "Długie trasy", text: "Trasy z kilkoma przełęczami jednego dnia. Asystent sprawdzi każdą z nich na godziny, w których jedziesz." },
    ],
    askH: "Pytaj tak, jak zapytałbyś znajomego",
    askLead: "Asystent ustala, których dróg używa trasa, sprawdza je na czas przejazdu i mówi, czy coś jest zamknięte.",
    prompts: [
      "W piątek o 8 jedziemy z Oslo do Bergen przez Hardangervidda. Czy jest jazda w konwoju?",
      "Które przełęcze są teraz zamknięte?",
      "Czy Oslofjordtunnelen jest dziś wieczorem otwarty?",
      "Czy coś się dzieje na E16 przez Filefjell dziś po południu?",
      "Sprawdź Haukelifjell za godzinę i powiedz mi, jeśli coś się zmieniło.",
    ],
    installH: "Dodaj",
    installLead: "Nie potrzebujesz aplikacji ani konta. Skopiuj adres, a potem wykonaj kroki dla asystenta, z którego korzystasz. Nazwy menu podajemy tak, jak wyglądają w angielskiej wersji aplikacji:",
    urlLabel: "Adres",
    copy: "Kopiuj",
    copied: "Skopiowano",
    openIn: "Dodaj do",
    apps: [
      { id: "claude", name: "Claude", note: "claude.ai, Claude Desktop i aplikacja mobilna", steps: ["Otwórz Customize i wybierz Connectors.", "Wybierz Add custom connector i wklej adres.", "Wybierz No sign-in i zapisz. W planach Team i Enterprise dodaje go Owner w Organization settings."] },
      {
        id: "chatgpt",
        name: "ChatGPT",
        note: "Business, Enterprise i Edu",
        steps: [
          "Otwórz Plugins, wybierz +, a potem Add custom MCP server.",
          "Wpisz w Name i Description tekst poniżej. W Choose icon możesz użyć ikony poniżej (PNG, poniżej 10 KB).",
          "Wklej adres w Server URL w sekcji Connection i wybierz No authentication w sekcji Authentication.",
          "Zaznacz I understand and want to continue i wybierz Create as a plugin.",
        ],
        fields: [
          { label: "Name", value: "VegMCP" },
          { label: "Description", value: "vegmcp daje twojemu asystentowi AI komunikaty drogowe od Statens vegvesen, norweskiego urzędu dróg publicznych. Zapytaj o planowaną trasę i dowiedz się, czy przełęcz jest otwarta, czy jest jazda w konwoju, czy jest zamknięta. Bezpłatnie i bez logowania." },
        ],
        download: { label: "Pobierz ikonę", href: "/icon-512.png", file: "vegmcp.png" },
      },
      { id: "lechat", name: "Le Chat", note: "Mistral", steps: ["Otwórz Connectors i wybierz + Add Connector.", "Wybierz Custom MCP Connector, nazwij go vegmcp i wklej adres."] },
      { id: "grok", name: "Grok", note: "grok.com", steps: ["Wejdź na grok.com/connectors i wybierz New Connector.", "Wybierz Custom i wklej adres."] },
      { id: "muse", name: "Meta Muse", note: "Konfiguracja w rozmowie", steps: ["Napisz do Muse: „Połącz się z serwerem MCP pod tym adresem. Używa HTTP i nie wymaga logowania.”", "Wklej adres w tej samej wiadomości."] },
    ],
    devH: "Dla programistów i narzędzi do kodowania",
    devLead: "vegmcp to zdalny serwer MCP (Streamable HTTP) bez uwierzytelniania. Każde narzędzie tylko odczytuje dane.",
    dev: {
      claudeCode: { name: "Claude Code", note: "Uruchom w terminalu" },
      cursor: { name: "Cursor", note: "Otwiera Cursor i dodaje serwer" },
      vscode: { name: "VS Code", note: "GitHub Copilot w trybie agenta" },
      vscodeInsiders: { name: "VS Code Insiders", note: "Otwiera VS Code Insiders i dodaje serwer" },
      codex: { name: "Codex", note: "CLI, aplikacja i rozszerzenie IDE mają jedną konfigurację" },
      gemini: { name: "Gemini CLI", note: "Uruchom w terminalu" },
      lmStudio: { name: "LM Studio", note: "Otwiera LM Studio i dodaje serwer" },
      many: { name: "Wiele aplikacji naraz", note: "Windsurf, Zed, OpenCode, Claude Desktop i inne, przez add-mcp" },
      other: { name: "Inne klienty MCP", note: "Konfiguracja serwera Streamable HTTP" },
    },
    knowsH: "Czego dowiaduje się asystent",
    knows: [
      { title: "Przełęcze i tunele", text: "Otwarta, jazda w konwoju, krótko zamknięta, zamknięta lub zamknięta na zimę, dla około 90 przełęczy i 40 tuneli, takich jak Oslofjordtunnelen. Dla wielu przełęczy także prognoza Statens vegvesen na najbliższe sześć godzin." },
      { title: "Twoja trasa, godzina po godzinie", text: "Każda droga na trasie na godziny, w których jedziesz, z krótką oceną." },
      { title: "Komunikaty drogowe", text: "Zamknięcia, roboty drogowe i zdarzenia na drodze o danym numerze, w danym obszarze lub o danej porze." },
      { title: "Co się zmieniło", text: "Asystent może sprawdzić później jeszcze raz i powiedzieć tylko o tym, co nowe: zamknięcie, ponowne otwarcie lub jazda w konwoju." },
    ],
    faqH: "Pytania i odpowiedzi",
    faq: [
      ["Czy to coś kosztuje?", "Nie. vegmcp jest bezpłatny i nie wymaga logowania. Potrzebujesz asystenta AI, który obsługuje zdalne serwery MCP."],
      ["Czy to od Statens vegvesen?", "Nie. vegmcp to niezależny projekt korzystający z otwartych danych Statens vegvesen. Nie jest przez nich tworzony ani wspierany."],
      ["Jak świeże są informacje?", "Komunikaty drogowe i stan większości przełęczy pochodzą z usługi danych DATEX Statens vegvesen i mają zaledwie kilka minut. Tunele i przełęcze, których DATEX nie obejmuje, są odczytywane z [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) co 15 minut. Asystent zawsze mówi, kiedy dane zostały odczytane."],
      ["Czy asystent powie mi, że przełęcz zaraz zostanie zamknięta?", "Dla wielu przełęczy Statens vegvesen publikuje prognozę na najbliższe sześć godzin z szansą zamknięcia lub jazdy w konwoju. Asystent dostaje tę prognozę tam, gdzie jest. To szacunek Statens vegvesen, a nie obietnica, a zamknięcia mogą zacząć się z krótkim wyprzedzeniem."],
      ["Czy asystent powie mi, którą drogą przez góry jechać?", "Tak, między Oslo a Bergen, Trondheim i Haugesund oraz między Bergen a Sogndal. Drogi są ustawione według stanu drogi i podawanego przez Statens vegvesen ryzyka zamknięcia i jazdy w konwoju na najbliższe sześć godzin, a nie według czasu jazdy. Gdy wypadają podobnie, mówimy o tym. Jeśli ruszasz później, dostajesz obecny stan, ale bez rekomendacji."],
      ["Czy mogę zobaczyć, jak było na przełęczy wcześniej?", "Tak. Każda przełęcz i tunel ma własną stronę z obecnym stanem i komunikatami Statens vegvesen w czasie. Historię zaczęliśmy zapisywać 11 grudnia 2026 r., więc rośnie przez zimę."],
      ["Czy mogę dostać powiadomienie, gdy przełęcz zostanie zamknięta?", "Tak, jeśli twój asystent lub aplikacja obsługuje MCP Events, nowe rozszerzenie MCP. ChatGPT obsługuje je w czatach Work. Może wtedy subskrybować zmiany stanu przełęczy i tuneli i dostawać je w ciągu około kwadransa. Niewielu asystentów już to obsługuje. W przeciwnym razie poproś asystenta, żeby sprawdził później, a powie ci, co nowego."],
      ["Dlaczego na stronie przełęczy pada śnieg?", "Obrazek na górze strony każdej przełęczy i tunelu pokazuje tamtejszą pogodę na najbliższą godzinę, według Norweskiego Instytutu Meteorologicznego (MET Norway), oraz stan od Statens vegvesen: szlaban, gdy droga jest zamknięta, kolumnę za pługiem przy jeździe w konwoju. To tylko obrazek. Stan i komunikaty są pod nim."],
      ["Dlaczego komunikaty są zawsze po norwesku?", "Warunki Statens vegvesen mówią, że tekstu komunikatów nie wolno tłumaczyć ani zmieniać. Numery dróg, stan i godziny są wyjaśniane w języku, w którym piszesz."],
      ["Co jest o mnie przechowywane?", "Nic o tobie. Asystent wysyła tylko pytanie o drogi i godziny, a my nie przechowujemy pytań. Liczymy tylko, o które narzędzia, przełęcze i drogi się pyta, nie wiedząc, kto pyta. Wszystko inne, co piszesz, zostaje u dostawcy twojego asystenta."],
      ["Co mierzycie?", "Używamy Sentry, żeby widzieć, które narzędzia są używane, jak szybko odpowiadają i co zawodzi. Sentry nie dostaje tego, o co pytasz, co odpowiada serwer ani twojego adresu IP. Strona korzysta z Vercel Web Analytics, bez ciasteczek."],
      ["Co zrobi asystent, jeśli coś się zepsuje?", "Może nam to zgłosić narzędziem report_problem: krótka notatka o tym, co próbował zrobić i co poszło nie tak. Możesz też zgłosić problem na GitHubie."],
    ],
    safety: "Komunikaty pokazują to, co opublikował Statens vegvesen. Nie są prognozami, a zamknięcia i konwoje mogą zacząć się z krótkim wyprzedzeniem. Przed przejazdem przez przełęcz sprawdź [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) lub zadzwoń pod 175.",
    creditH: "Dane",
    credit: "Dane od Statens vegvesen na norweskiej licencji otwartych danych publicznych (NLOD): usługa danych DATEX, baza danych dróg NVDB oraz, w czasie pilotażu, [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/). Źródło: Statens vegvesen. vegmcp nie jest powiązany ze Statens vegvesen.",
    built: "Zbudowano z eve od Vercel.",
    measured: "Używamy Sentry, żeby widzieć błędy i to, jak szybko odpowiadają narzędzia. Sentry nie dostaje tego, o co pytasz, co odpowiada serwer ani twojego adresu IP.",
    measuredLink: "Co mierzymy",
    source: "Kod źródłowy (MIT)",
    madeBy: "Autor:",
  },
  lt: {
    lang: "lt",
    title: "vegmcp: paklauskite DI asistento, ar kalnų perėja atvira",
    description:
      "Prijunkite Claude, ChatGPT ar kitą DI asistentą prie Norvegijos kelių administracijos Statens vegvesen eismo pranešimų. Prieš važiuodami sužinokite, ar kalnų perėja atvira, ar važiuojama kolona, ar ji uždaryta.",
    badge: "Bandomasis",
    h1: "Ar kalnų perėja atvira? Paklauskite asistento.",
    lead:
      "vegmcp suteikia jūsų DI asistentui eismo pranešimus iš Statens vegvesen, Norvegijos viešųjų kelių administracijos. Paklauskite apie planuojamą kelionę ir sužinokite, ar perėja atvira, ar važiuojama kolona, ar ji uždaryta. Nemokamai ir be prisijungimo.",
    ctaPrimary: "Pridėkite prie asistento",
    ctaSecondary: "Ko galite paklausti",
    board: {
      h: "Kalnų perėjos dabar",
      lead: "Tai mato jūsų asistentas: būklė iš Statens vegvesen DATEX duomenų paslaugos ir iš [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) perėjoms, kurių DATEX neapima. Pranešimai lieka norvegų kalba.",
      loading: "Įkeliama būklė …",
      failed: "Dabar nepavyko įkelti būklės. Žr. [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/).",
      none: "Statens vegvesen šiuo metu nenurodo jokių kalnų perėjų. Tai neįprasta, todėl prieš važiuodami patikrinkite [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/).",
      read: "Nuskaityta iš Statens vegvesen",
      saved: "Būklė",
      checking: "tikrinami atnaujinimai …",
      more: "Atidaryti",
      states: { open: "Atvira", caution: "Atvira, įspėjimas", convoy: "Važiavimas kolona", intermittent_closures: "Kartais uždaryta", closed: "Uždaryta", winter_closed: "Uždaryta žiemai", unknown: "Nežinoma" },
    },
    example: {
      label: "Pavyzdys",
      you: "Penktadienio popietę važiuojame į Geilo per Hemsedalį. Ar perėja atvira?",
      before: "Rv52 per Hemsedalsfjellet dabar uždaryta, o Statens vegvesen iš naujo įvertins 14:00. Jų pranešimas, paskelbtas norvegiškai:",
      after: "Rv7 per Hardangervidda atvira, tad ji gali būti alternatyva. Ar patikrinti dar kartą prieš jums išvykstant?",
      road: "Rv52 Hemsedalsfjellet",
      message: "Stengt på grunn av uvær. Ny vurdering kl. 14:00.",
      source: "Šaltinis: Statens vegvesen",
    },
    whoH: "Visiems, kas važiuoja per kalnus",
    who: [
      { title: "Kelionė į Norvegiją", text: "Žiemą vairuojate nuomotą automobilį? Asistentas lietuviškai paaiškins būklę ir laikus bei parodys oficialų pranešimą taip, kaip jį parašė Statens vegvesen." },
      { title: "Nameliai ir atostogos", text: "Velykos, žiemos atostogos ir penktadienio popietės. Paklauskite prieš krausdami automobilį ir sužinokite, jei kas nors pasikeis." },
      { title: "Profesionalūs vairuotojai", text: "Furgonai, autobusai ir sunkvežimiai. Patikrinkite kolonų laikus ir uždarymus maršrute visai pamainai, ne tik dabar." },
      { title: "Ilgos kelionės", text: "Maršrutai su keliomis perėjomis per dieną. Asistentas patikrins kiekvieną iš jų tomis valandomis, kai važiuojate." },
    ],
    askH: "Klauskite taip, kaip klaustumėte draugo",
    askLead: "Asistentas išsiaiškina, kuriais keliais eina kelionė, patikrina juos važiavimo laikui ir pasako, ar kas nors uždaryta.",
    prompts: [
      "Penktadienį 8 val. važiuojame iš Oslo į Bergeną per Hardangervidda. Ar važiuojama kolona?",
      "Kurios kalnų perėjos dabar uždarytos?",
      "Ar Oslofjordtunnelen šįvakar atviras?",
      "Ar šią popietę kas nors vyksta E16 per Filefjell?",
      "Po valandos dar kartą patikrink Haukelifjell ir pasakyk, jei kas nors pasikeitė.",
    ],
    installH: "Pridėkite",
    installLead: "Jums nereikia programėlės ar paskyros. Nukopijuokite adresą ir atlikite veiksmus savo asistentui. Meniu pavadinimus pateikiame taip, kaip jie atrodo angliškoje programėlės versijoje:",
    urlLabel: "Adresas",
    copy: "Kopijuoti",
    copied: "Nukopijuota",
    openIn: "Pridėti prie",
    apps: [
      { id: "claude", name: "Claude", note: "claude.ai, Claude Desktop ir mobilioji programėlė", steps: ["Atidarykite Customize ir pasirinkite Connectors.", "Pasirinkite Add custom connector ir įklijuokite adresą.", "Pasirinkite No sign-in ir išsaugokite. Team ir Enterprise planuose jį prideda Owner per Organization settings."] },
      {
        id: "chatgpt",
        name: "ChatGPT",
        note: "Business, Enterprise ir Edu",
        steps: [
          "Atidarykite Plugins, pasirinkite + ir tada Add custom MCP server.",
          "Laukuose Name ir Description įrašykite toliau pateiktą tekstą. Ties Choose icon galite naudoti toliau pateiktą piktogramą (PNG, mažiau nei 10 KB).",
          "Įklijuokite adresą į Server URL skiltyje Connection ir skiltyje Authentication pasirinkite No authentication.",
          "Pažymėkite I understand and want to continue ir pasirinkite Create as a plugin.",
        ],
        fields: [
          { label: "Name", value: "VegMCP" },
          { label: "Description", value: "vegmcp suteikia jūsų DI asistentui eismo pranešimus iš Statens vegvesen, Norvegijos viešųjų kelių administracijos. Paklauskite apie planuojamą kelionę ir sužinokite, ar perėja atvira, ar važiuojama kolona, ar ji uždaryta. Nemokamai ir be prisijungimo." },
        ],
        download: { label: "Atsisiųsti piktogramą", href: "/icon-512.png", file: "vegmcp.png" },
      },
      { id: "lechat", name: "Le Chat", note: "Mistral", steps: ["Atidarykite Connectors ir pasirinkite + Add Connector.", "Pasirinkite Custom MCP Connector, pavadinkite jį vegmcp ir įklijuokite adresą."] },
      { id: "grok", name: "Grok", note: "grok.com", steps: ["Eikite į grok.com/connectors ir pasirinkite New Connector.", "Pasirinkite Custom ir įklijuokite adresą."] },
      { id: "muse", name: "Meta Muse", note: "Nustatoma pokalbyje", steps: ["Parašykite Muse: „Prisijunk prie MCP serverio šiuo adresu. Jis naudoja HTTP ir nereikalauja prisijungimo.“", "Įklijuokite adresą toje pačioje žinutėje."] },
    ],
    devH: "Programuotojams ir kodavimo įrankiams",
    devLead: "vegmcp yra nuotolinis MCP serveris (Streamable HTTP) be autentifikavimo. Kiekvienas įrankis tik skaito duomenis.",
    dev: {
      claudeCode: { name: "Claude Code", note: "Paleiskite terminale" },
      cursor: { name: "Cursor", note: "Atidaro Cursor ir prideda serverį" },
      vscode: { name: "VS Code", note: "GitHub Copilot agento režimu" },
      vscodeInsiders: { name: "VS Code Insiders", note: "Atidaro VS Code Insiders ir prideda serverį" },
      codex: { name: "Codex", note: "CLI, programėlė ir IDE plėtinys turi vieną nustatymą" },
      gemini: { name: "Gemini CLI", note: "Paleiskite terminale" },
      lmStudio: { name: "LM Studio", note: "Atidaro LM Studio ir prideda serverį" },
      many: { name: "Daug programėlių iš karto", note: "Windsurf, Zed, OpenCode, Claude Desktop ir kitos, per add-mcp" },
      other: { name: "Kiti MCP klientai", note: "Streamable HTTP serverio konfigūracija" },
    },
    knowsH: "Ką sužino jūsų asistentas",
    knows: [
      { title: "Kalnų perėjos ir tuneliai", text: "Atvira, važiavimas kolona, trumpam uždaryta, uždaryta arba uždaryta žiemai, maždaug 90 perėjų ir 40 tunelių, pavyzdžiui, Oslofjordtunnelen. Daugeliui perėjų taip pat Statens vegvesen prognozė kitoms šešioms valandoms." },
      { title: "Jūsų kelionė valanda po valandos", text: "Kiekvienas maršruto kelias tomis valandomis, kai važiuojate, su trumpu įvertinimu." },
      { title: "Eismo pranešimai", text: "Uždarymai, kelio darbai ir įvykiai kelyje pagal numerį, vietovėje ar tam tikru laiku." },
      { title: "Kas pasikeitė", text: "Asistentas gali vėliau patikrinti dar kartą ir pasakyti tik tai, kas nauja: uždaryta, vėl atidaryta ar važiuojama kolona." },
    ],
    faqH: "Klausimai ir atsakymai",
    faq: [
      ["Ar tai kainuoja?", "Ne. vegmcp nemokamas ir nereikalauja prisijungimo. Jums reikia DI asistento, kuris gali naudoti nuotolinius MCP serverius."],
      ["Ar tai iš Statens vegvesen?", "Ne. vegmcp yra nepriklausomas projektas, naudojantis atviruosius Statens vegvesen duomenis. Jo nekūrė ir neremia Statens vegvesen."],
      ["Kokia šviežia informacija?", "Eismo pranešimai ir daugumos kalnų perėjų būklė gaunami iš Statens vegvesen DATEX duomenų paslaugos ir yra vos kelių minučių senumo. Tuneliai ir perėjos, kurių DATEX neapima, nuskaitomi iš [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) kas 15 minučių. Asistentas visada pasako, kada duomenys buvo nuskaityti."],
      ["Ar asistentas gali pasakyti, kad perėja tuoj bus uždaryta?", "Daugeliui perėjų Statens vegvesen skelbia prognozę kitoms šešioms valandoms su uždarymo ar važiavimo kolona tikimybe. Asistentas gauna tą prognozę, kur ji yra. Tai Statens vegvesen įvertinimas, o ne pažadas, ir uždarymai gali prasidėti netikėtai."],
      ["Ar asistentas gali pasakyti, kuriuo keliu važiuoti per kalnus?", "Taip, tarp Oslo ir Bergen, Trondheim bei Haugesund, taip pat tarp Bergen ir Sogndal. Keliai surikiuoti pagal kelio būklę ir Statens vegvesen skelbiamą uždarymo ir važiavimo kolona riziką artimiausioms šešioms valandoms, o ne pagal važiavimo laiką. Jei jie maždaug lygūs, taip ir pasakome. Jei išvykstate vėliau, gaunate dabartinę būklę, bet be rekomendacijos."],
      ["Ar galiu pamatyti, kaip perėjoje buvo anksčiau?", "Taip. Kiekviena kalnų perėja ir tunelis turi savo puslapį su dabartine būkle ir Statens vegvesen pranešimais per laiką. Šią istoriją pradėjome saugoti 2026 m. gruodžio 11 d., tad per žiemą ji auga."],
      ["Ar galiu gauti pranešimą, kai perėja uždaroma?", "Taip, jei jūsų asistentas ar programėlė palaiko MCP Events, naują MCP plėtinį. ChatGPT jį palaiko Work pokalbiuose. Tada jis gali užsiprenumeruoti perėjų ir tunelių būklės pokyčius ir gauti juos per maždaug ketvirtį valandos. Kol kas tai palaiko nedaug asistentų. Kitu atveju paprašykite asistento patikrinti vėliau, ir jis pasakys, kas nauja."],
      ["Kodėl perėjos puslapyje sninga?", "Paveikslėlis kiekvienos kalnų perėjos ir tunelio puslapio viršuje rodo ten esančius orus kitai valandai pagal Norvegijos meteorologijos institutą (MET Norway) ir Statens vegvesen būklę: užtvarą, kai kelias uždarytas, koloną už sniego valytuvo, kai važiuojama kolona. Tai tik paveikslėlis. Būklė ir pranešimai yra po juo."],
      ["Kodėl pranešimai visada norvegiškai?", "Statens vegvesen sąlygose rašoma, kad pranešimų teksto negalima versti ar keisti. Kelių numeriai, būklė ir laikai paaiškinami ta kalba, kuria rašote."],
      ["Kas apie mane saugoma?", "Nieko apie jus. Asistentas siunčia tik klausimą apie kelius ir laikus, o klausimų mes nesaugome. Skaičiuojame tik, apie kuriuos įrankius, kalnų perėjas ir kelius klausiama, nežinodami, kas klausia. Visa kita, ką rašote, lieka jūsų asistento tiekėjui."],
      ["Ką matuojate?", "Naudojame Sentry, kad matytume, kurie įrankiai naudojami, kaip greitai jie atsako ir kas sugenda. Sentry negauna to, ko klausiate, ką atsako serveris, ar jūsų IP adreso. Svetainė naudoja Vercel Web Analytics be slapukų."],
      ["Ką daro asistentas, jei kas nors sugenda?", "Jis gali mums pranešti įrankiu report_problem: trumpa pastaba apie tai, ką bandė ir kas nepavyko. Taip pat galite pranešti apie problemą GitHub."],
    ],
    safety: "Pranešimai rodo tai, ką paskelbė Statens vegvesen. Tai ne prognozės, o uždarymai ir kolonos gali prasidėti netikėtai. Prieš važiuodami per kalnų perėją patikrinkite [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) arba skambinkite 175.",
    creditH: "Duomenys",
    credit: "Duomenys iš Statens vegvesen pagal Norvegijos atvirųjų valdžios duomenų licenciją (NLOD): DATEX duomenų paslauga, NVDB kelių duomenų bazė ir, bandomuoju laikotarpiu, [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/). Šaltinis: Statens vegvesen. vegmcp nėra susijęs su Statens vegvesen.",
    built: "Sukurta su eve iš Vercel.",
    measured: "Naudojame Sentry, kad matytume klaidas ir kaip greitai atsako įrankiai. Sentry negauna to, ko klausiate, ką atsako serveris, ar jūsų IP adreso.",
    measuredLink: "Ką matuojame",
    source: "Šaltinio kodas (MIT)",
    madeBy: "Sukūrė",
  },
};
