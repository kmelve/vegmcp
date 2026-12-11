/** The public source repository. */
export const REPO_URL = "https://github.com/kmelve/vegmcp";

/** Who made it, credited in the footer. */
export const AUTHOR = {
  name: "Knut Melvær",
  x: "https://x.com/kmelve",
  linkedin: "https://www.linkedin.com/in/knutmelvaer/",
};

export type Lang = "nb" | "en";

type Client = { id: string; name: string; note: string; steps: string[] };
type Card = { title: string; text: string };
type DevKey = "claudeCode" | "cursor" | "vscode" | "codex" | "gemini" | "many" | "other";

export type Copy = {
  lang: Lang;
  title: string;
  description: string;
  switchLabel: string;
  switchHref: string;
  badge: string;
  h1: string;
  lead: string;
  ctaPrimary: string;
  ctaSecondary: string;
  board: { h: string; lead: string; loading: string; failed: string; read: string; more: string; states: Record<string, string> };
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
  passesH: string;
  passesLead: string;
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

// The passes vegmcp tracks by name (agent/lib/passes.ts).
export const PASS_NAMES = [
  "Haukelifjell", "Hardangervidda", "Hemsedalsfjellet", "Filefjell", "Valdresflya", "Sognefjellet",
  "Tyin–Årdal", "Aurlandsfjellet", "Vikafjellet", "Gaularfjellet", "Strynefjellet", "Dovrefjell",
  "Saltfjellet", "Bjørnfjell", "Kvænangsfjellet", "Imingfjell",
];

export const copy: Record<Lang, Copy> = {
  nb: {
    lang: "nb",
    title: "vegmcp: spør AI-assistenten om fjellet er åpent",
    description:
      "Koble Claude, ChatGPT eller en annen AI-assistent til trafikkmeldingene fra Statens vegvesen. Få vite om fjellovergangen er åpen, har kolonnekjøring eller er stengt før du kjører.",
    switchLabel: "English",
    switchHref: "/en/",
    badge: "Pilot",
    h1: "Er fjellet åpent? Spør assistenten din.",
    lead:
      "vegmcp gir AI-assistenten din trafikkmeldingene fra Statens vegvesen. Spør om turen du skal kjøre, og få vite om fjellovergangen er åpen, har kolonnekjøring eller er stengt. Gratis, uten innlogging.",
    ctaPrimary: "Legg til i assistenten",
    ctaSecondary: "Se hva du kan spørre om",
    board: {
      h: "Fjelloverganger nå",
      lead: "Dette er det assistenten din ser. Pilot: lest fra vegvesen.no/trafikk hvert 15. minutt.",
      loading: "Henter status …",
      failed: "Fikk ikke hentet status akkurat nå. Se vegvesen.no/trafikk.",
      read: "Lest fra Statens vegvesen kl.",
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
      { id: "chatgpt", name: "ChatGPT", note: "Business, Enterprise og Edu", steps: ["Åpne Plugins og velg +.", "Velg Add custom MCP server og lim inn adressen."] },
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
      codex: { name: "Codex", note: "Terminal, app og IDE-utvidelse deler oppsettet" },
      gemini: { name: "Gemini CLI", note: "Kjør i terminalen" },
      many: { name: "Mange apper på én gang", note: "Windsurf, Zed, OpenCode, Claude Desktop og flere, med add-mcp" },
      other: { name: "Andre MCP-klienter", note: "Konfigurasjon for en Streamable HTTP-server" },
    },
    knowsH: "Hva assistenten får vite",
    knows: [
      { title: "Fjelloverganger og tunneler", text: "Åpen, kolonnekjøring, periodevis stengt, stengt eller vinterstengt. Også om lag 40 tunneler, som Oslofjordtunnelen." },
      { title: "Turen din, time for time", text: "Alle vegene på ruta i tidsrommet du kjører, med en kort vurdering." },
      { title: "Trafikkmeldinger", text: "Stenginger, vegarbeid og hendelser på et vegnummer, i et område eller på et tidspunkt. Kommer etter piloten." },
      { title: "Hva som har endret seg", text: "Assistenten kan sjekke igjen senere og si fra bare om det som er nytt: stengt, åpnet igjen eller kolonne." },
    ],
    passesH: "Fjellovergangene vi følger",
    passesLead: "Disse 16 følges ved navn. I piloten kjenner assistenten også de andre fjellovergangene på vegvesen.no.",
    faqH: "Spørsmål og svar",
    faq: [
      ["Koster det noe?", "Nei. vegmcp er gratis og krever ingen innlogging. Du trenger en AI-assistent som kan bruke eksterne MCP-servere."],
      ["Er dette fra Statens vegvesen?", "Nei. vegmcp er et uavhengig prosjekt som bruker åpne data fra Statens vegvesen. Det er ikke laget eller godkjent av dem."],
      ["Hvor ferske er opplysningene?", "I piloten leser vi status for fjelloverganger og tunneler fra vegvesen.no/trafikk hvert 15. minutt. Assistenten sier når dataene ble lest. Trafikkmeldinger for andre veger kommer når vi får tilgang til Statens vegvesens datatjeneste (DATEX)."],
      ["Hvorfor står meldingene alltid på norsk?", "Statens vegvesens vilkår sier at meldingsteksten ikke skal oversettes eller endres. Vegnummer, status og tidspunkt forklares på språket du skriver på."],
      ["Hva lagres om meg?", "Ingenting. Assistenten sender bare spørsmålet om veger og tidspunkt. Alt annet du skriver, blir hos den som leverer assistenten."],
    ],
    safety: "Meldingene viser det Statens vegvesen har publisert. De er ikke prognoser, og stenginger og kolonner kan komme på kort varsel. Sjekk vegvesen.no/trafikk eller ring 175 før du kjører over fjellet.",
    creditH: "Data",
    credit: "Data fra Statens vegvesen (vegvesen.no/trafikk i piloten). Kilde: Statens vegvesen. vegmcp er ikke tilknyttet Statens vegvesen.",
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
    switchLabel: "Norsk",
    switchHref: "/",
    badge: "Pilot",
    h1: "Is the mountain pass open? Ask your assistant.",
    lead:
      "vegmcp gives your AI assistant the traffic messages from Statens vegvesen, the Norwegian Public Roads Administration. Ask about the drive you're planning, and find out whether the pass is open, running convoys or closed. Free, with no sign-in.",
    ctaPrimary: "Add it to your assistant",
    ctaSecondary: "See what you can ask",
    board: {
      h: "Mountain passes now",
      lead: "This is what your assistant sees. Pilot: read from vegvesen.no/trafikk every 15 minutes. Messages stay in Norwegian.",
      loading: "Loading status …",
      failed: "Couldn't load the status right now. See vegvesen.no/trafikk.",
      read: "Read from Statens vegvesen at",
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
      { id: "chatgpt", name: "ChatGPT", note: "Business, Enterprise and Edu", steps: ["Open Plugins and choose +.", "Choose Add custom MCP server and paste the address."] },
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
      codex: { name: "Codex", note: "The CLI, app and IDE extension share one setup" },
      gemini: { name: "Gemini CLI", note: "Run in your terminal" },
      many: { name: "Many apps at once", note: "Windsurf, Zed, OpenCode, Claude Desktop and more, with add-mcp" },
      other: { name: "Other MCP clients", note: "Config for a Streamable HTTP server" },
    },
    knowsH: "What your assistant learns",
    knows: [
      { title: "Mountain passes and tunnels", text: "Open, convoy driving, closed for short periods, closed, or closed for the winter. Also about 40 tunnels, such as Oslofjordtunnelen." },
      { title: "Your trip, hour by hour", text: "Every road on the route for the hours you drive, with a short verdict." },
      { title: "Traffic messages", text: "Closures, roadworks and incidents on a road number, in an area or at a given time. Coming after the pilot." },
      { title: "What has changed", text: "Your assistant can check again later and tell you only what's new: closed, reopened or convoy driving." },
    ],
    passesH: "The mountain passes we track",
    passesLead: "These 16 are tracked by name. In the pilot, your assistant also knows the other passes listed on vegvesen.no.",
    faqH: "Questions and answers",
    faq: [
      ["Does it cost anything?", "No. vegmcp is free and needs no sign-in. You need an AI assistant that can use remote MCP servers."],
      ["Is this from Statens vegvesen?", "No. vegmcp is an independent project using open data from Statens vegvesen. It isn't made or endorsed by them."],
      ["How fresh is the information?", "In the pilot, we read mountain pass and tunnel status from vegvesen.no/trafikk every 15 minutes. Your assistant tells you when it was read. Traffic messages for other roads come once we have access to Statens vegvesen's data service (DATEX)."],
      ["Why are the messages always in Norwegian?", "Statens vegvesen's terms say the message text must not be translated or changed. Road numbers, status and times are explained in the language you write in."],
      ["What is stored about me?", "Nothing. Your assistant only sends the question about roads and times. Everything else you write stays with your assistant's provider."],
    ],
    safety: "Messages show what Statens vegvesen has published. They are not forecasts, and closures and convoys can start at short notice. Check vegvesen.no/trafikk or call 175 before you cross a mountain pass.",
    creditH: "Data",
    credit: "Data from Statens vegvesen (vegvesen.no/trafikk during the pilot). Source: Statens vegvesen. vegmcp is not affiliated with Statens vegvesen.",
    built: "Built with eve from Vercel.",
    measured: "We use Sentry to see errors and how fast the tools answer. Sentry doesn't get what you ask, what the server answers or your IP address.",
    measuredLink: "What we measure",
    source: "Source code (MIT)",
    madeBy: "Made by",
  },
};
