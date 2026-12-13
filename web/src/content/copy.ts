/** The public source repository. */
export const REPO_URL = "https://github.com/kmelve/vegmcp";

/** Who made it, credited in the footer. */
export const AUTHOR = {
  name: "Knut Melvær",
  x: "https://x.com/kmelve",
  linkedin: "https://www.linkedin.com/in/knutmelvaer/",
};

export type Lang = "nb" | "en";

/** A value the user types into a client's form, shown with a copy button. */
type Field = { label: string; value: string };
/** A file the user picks in a client's form, such as an icon. */
type Download = { label: string; href: string; file: string };
type Client = { id: string; name: string; note: string; steps: string[]; fields?: Field[]; download?: Download };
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
  board: { h: string; lead: string; loading: string; failed: string; read: string; saved: string; checking: string; more: string; states: Record<string, string> };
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
      lead: "Dette er det assistenten din ser: status fra Statens vegvesens datatjeneste DATEX, og fra [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) for fjelloverganger DATEX ikke dekker.",
      loading: "Henter status …",
      failed: "Fikk ikke hentet status akkurat nå. Se [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/).",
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
      codex: { name: "Codex", note: "Terminal, app og IDE-utvidelse deler oppsettet" },
      gemini: { name: "Gemini CLI", note: "Kjør i terminalen" },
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
    passesH: "Fjellovergangene vi følger",
    passesLead: "Disse 16 er de mest kjente. Assistenten kjenner alle de rundt 90 fjellovergangene Statens vegvesen viser.",
    faqH: "Spørsmål og svar",
    faq: [
      ["Koster det noe?", "Nei. vegmcp er gratis og krever ingen innlogging. Du trenger en AI-assistent som kan bruke eksterne MCP-servere."],
      ["Er dette fra Statens vegvesen?", "Nei. vegmcp er et uavhengig prosjekt som bruker åpne data fra Statens vegvesen. Det er ikke laget eller godkjent av dem."],
      ["Hvor ferske er opplysningene?", "Trafikkmeldinger og status for de fleste fjelloverganger kommer fra Statens vegvesens datatjeneste DATEX og er bare noen minutter gamle. Tunneler og fjelloverganger som DATEX ikke dekker, leser vi fra [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) hvert 15. minutt. Assistenten sier alltid når dataene ble lest."],
      ["Kan assistenten si om fjellovergangen kommer til å stenge?", "For mange fjelloverganger har Statens vegvesen et varsel for de neste seks timene, med sjansen for stenging eller kolonnekjøring. Assistenten får det varselet når det finnes. Det er Statens vegvesens anslag, ikke en garanti, og stenginger kan komme på kort varsel."],
      ["Kan jeg se hvordan en fjellovergang har vært før?", "Ja. Hver fjellovergang og tunnel har en egen side med status nå og meldingene fra Statens vegvesen over tid. Vi begynte å lagre historikken 11. desember 2026, så den blir lengre utover vinteren."],
      ["Kan jeg få beskjed når en fjellovergang stenger?", "Ja, hvis assistenten eller appen din støtter MCP Events, en ny utvidelse av MCP. ChatGPT gjør det i Work-chatter. Den kan da abonnere på statusendringer for fjelloverganger og tunneler og få dem innen omtrent et kvarter. Få assistenter støtter det ennå. Ellers kan du be assistenten sjekke igjen senere, så forteller den hva som er nytt."],
      ["Hvorfor snør det på siden til fjellovergangen?", "Bildet øverst på siden til hver fjellovergang og tunnel viser været der neste time, fra Meteorologisk institutt (MET Norway), og status fra Statens vegvesen: bom når vegen er stengt, kolonne bak brøytebilen ved kolonnekjøring. Det er bare et bilde. Status og meldinger står under det."],
      ["Hvorfor står meldingene alltid på norsk?", "Statens vegvesens vilkår sier at meldingsteksten ikke skal oversettes eller endres. Vegnummer, status og tidspunkt forklares på språket du skriver på."],
      ["Hva lagres om meg?", "Ingenting om deg. Assistenten sender bare spørsmålet om veger og tidspunkt, og vi lagrer ikke spørsmålene. Alt annet du skriver, blir hos den som leverer assistenten."],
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
      lead: "This is what your assistant sees: status from Statens vegvesen's DATEX data service, and from [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) for passes DATEX doesn't cover. Messages stay in Norwegian.",
      loading: "Loading status …",
      failed: "Couldn't load the status right now. See [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/).",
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
      codex: { name: "Codex", note: "The CLI, app and IDE extension share one setup" },
      gemini: { name: "Gemini CLI", note: "Run in your terminal" },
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
    passesH: "The mountain passes we track",
    passesLead: "These 16 are the best known. Your assistant knows all of the roughly 90 passes Statens vegvesen lists.",
    faqH: "Questions and answers",
    faq: [
      ["Does it cost anything?", "No. vegmcp is free and needs no sign-in. You need an AI assistant that can use remote MCP servers."],
      ["Is this from Statens vegvesen?", "No. vegmcp is an independent project using open data from Statens vegvesen. It isn't made or endorsed by them."],
      ["How fresh is the information?", "Traffic messages and the status of most mountain passes come from Statens vegvesen's DATEX data service and are only minutes old. Tunnels, and passes DATEX doesn't cover, are read from [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) every 15 minutes. Your assistant always tells you when the data was read."],
      ["Can my assistant tell me if a pass is about to close?", "For many passes, Statens vegvesen publishes a forecast for the next six hours, with the chance of a closure or convoy driving. Your assistant gets that forecast where there is one. It's Statens vegvesen's estimate, not a promise, and closures can start at short notice."],
      ["Can I see how a pass has been before?", "Yes. Each mountain pass and tunnel has its own page with its status now and Statens vegvesen's messages over time. We started keeping this history on 11 December 2026, so it grows through the winter."],
      ["Can I get told when a pass closes?", "Yes, if your assistant or app supports MCP Events, a new MCP extension. ChatGPT does in Work chats. It can then subscribe to status changes for passes and tunnels and get them within about a quarter of an hour. Few assistants support it yet. Otherwise, ask your assistant to check again later and it will tell you what is new."],
      ["Why is it snowing on the pass page?", "The picture at the top of each mountain pass and tunnel page shows the weather there for the next hour, from the Norwegian Meteorological Institute (MET Norway), and the status from Statens vegvesen: a barrier when the road is closed, a column behind the plow for convoy driving. It's only a picture. The status and messages are below it."],
      ["Why are the messages always in Norwegian?", "Statens vegvesen's terms say the message text must not be translated or changed. Road numbers, status and times are explained in the language you write in."],
      ["What is stored about me?", "Nothing about you. Your assistant only sends the question about roads and times, and we don't store the questions. Everything else you write stays with your assistant's provider."],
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
};
