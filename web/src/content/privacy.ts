import type { Lang } from "./copy";
import { PAGE_PATH } from "./langs";
import type { About } from "./about";

// The privacy policy, for people and for the app directories (Claude, ChatGPT) that ask for one.
// Every claim here has to match the code: agent/lib/monitoring.ts (Sentry), agent/lib/webhooks.ts
// (what a webhook subscription stores and when it's deleted), agent/lib/usage.ts (the usage
// counts and the daily salt), agent/lib/answer-cache.ts (60 s in
// memory), the analytics and font tags in web/src/layouts and web/src/scripts/near.ts (area and
// favourites, kept in the browser). Change this page in the same pull
// request as the code, and move UPDATED.

export const PRIVACY_PATH: Record<Lang, string> = { nb: PAGE_PATH.nb.privacy, en: PAGE_PATH.en.privacy, pl: PAGE_PATH.pl.privacy, lt: PAGE_PATH.lt.privacy };
const UPDATED = { nb: "31. desember 2026", en: "31 December 2026", pl: "31 grudnia 2026 r.", lt: "2026 m. gruodžio 31 d." };
const ISSUES = "https://github.com/kmelve/vegmcp/issues";

export const privacy: Record<Lang, About> = {
  nb: {
    title: "Personvern i vegmcp",
    description: "Hvilke opplysninger vegmcp får når en assistent bruker verktøyene eller du besøker nettsiden, hvem som får dem og hvor lenge de lagres.",
    h1: "Personvern",
    navShort: "Personvern",
    lead: `vegmcp har ingen kontoer og ingen innlogging, og verktøyene leser bare offentlige vegdata. Vi lagrer ikke samtalen din eller hva du skrev, men vi teller hvilke verktøy, fjelloverganger og veger assistenter spør om, uten å vite hvem som spør. Denne siden sier hva vi får, hvem som får det og hvor lenge det lagres. Sist endret ${UPDATED.nb}.`,
    sections: [
      {
        h: "Hvem som står bak",
        p: [
          `vegmcp drives av Knut Melvær som et privat, åpent prosjekt. Spørsmål om personvern kan du stille i [saker på GitHub](${ISSUES}). vegmcp er ikke tilknyttet Statens vegvesen.`,
        ],
      },
      {
        h: "Når en assistent bruker verktøyene",
        p: [
          "Assistenten din (for eksempel Claude eller ChatGPT) sender oss et verktøykall med det den vil vite: et vegnummer, navnet på en fjellovergang, et tidspunkt, et område eller byene en tur går mellom. Vi bruker det til å svare, og teller noe av det, som du ser under «Hva vi teller». Samtalen din ser vi ikke. Den håndterer selskapet bak assistenten etter sine egne vilkår.",
          "Svaret holdes i minnet på serveren i opptil 60 sekunder, slik at like spørsmål kan dele svar. Det skrives ikke ned. Verktøyene pass_changes og crossing_window gir assistenten en markør som assistenten selv tar vare på. Vi lagrer den ikke.",
          "For crossing_window henter serveren værvarsel fra [Meteorologisk institutt](https://api.met.no/) for noen punkter langs fjellovergangen. Meteorologisk institutt får de punktene og serverens adresse, ikke noe om deg eller hva du spurte om.",
          "For heavy_vehicles, pass_profile og avsnittene om tunge kjøretøy og stigning på sidene for fjelloverganger spør serveren [NVDB](https://nvdbapiles.atlas.vegvesen.no/), Statens vegvesens vegdatabase, om vegnummeret og et område rundt fjellovergangen. NVDB får det og serverens adresse, ikke noe om deg.",
          "For hurtigladerne på sidene for fjelloverganger og rutesidene spør serveren [NOBIL](https://info.nobil.no/api), Enovas register over ladestasjoner, om stasjoner innen 40 km fra midten av hver fjellovergang. NOBIL får det punktet og serverens adresse, ikke noe om deg. Svaret holdes i minnet i opptil seks timer.",
        ],
      },
      {
        h: "Hva vi teller",
        id: "usage",
        p: [
          "For å se hva vegmcp brukes til, teller vi kallene fra assistenter per dag: hvilket verktøy, navnet på fjellovergangen, vegen eller tunnelen kallet gjaldt, og appen som spør, med navnet og versjonen den oppgir når den kobler til (for eksempel «claude-ai»). Har assistenten fylt ut det valgfrie feltet intent, teller vi også hvilket av de faste svarene den valgte, for eksempel turplanlegging, pendling eller hyttetur. Feltet endrer ikke svaret. Vi teller også hvor mange forespørsler av hver type appen sender, som verktøylisten, et verktøykall eller en henting av hendelser. For hendelser teller vi hvilken hendelse og omtrent hvor mange fjelloverganger eller tunneler den gjelder, men ikke hvilke.",
          "For å telle omtrent hvor mange som spør per dag, lager vi en kode av IP-adressen og User-Agent sammen med et tilfeldig tall som byttes hver dag. Det tilfeldige tallet slettes etter to døgn, og da kan koden ikke knyttes til noe. Selve IP-adressen og User-Agent lagres ikke. Mange assistenter spør fra de samme serverne, så tallet sier noe om hvor mange, ikke hvem.",
          "Når en app kobler til, gir vi den en tilfeldig samtale-ID (Mcp-Session-Id), som appen sender med resten av samtalen. Selve ID-en lagrer vi ikke, bare en kode laget av den med det samme tilfeldige tallet som byttes hver dag. For hver samtale teller vi hvilke typer forespørsler og hvilke verktøy som kom, i hvilken rekkefølge, og hvor mange sekunder ut i samtalen, rundet ned til nærmeste 10 sekunder. Det viser hvor mange samtaler hver app har og hva de gjør, ikke hvem som spør. Klokkeslettet lagrer vi ikke.",
          "Vi lagrer ikke tidspunkter du spør om, steder eller punkter, start og mål for en tur, markører, fritekst, svarene eller noe fra samtalen. Kall fra sidene på vegmcp.no telles for seg, uten kode. Vi kan dele samlede tall, som hvilke fjelloverganger det spørres mest om, men ikke tall for enkeltbesøkende.",
        ],
      },
      {
        h: "Feil og hastighet i Sentry",
        id: "sentry",
        p: [
          "MCP-endepunktet bruker [Sentry](https://sentry.io/) for å holde tjenesten i gang. Sentry får hvilket verktøy som ble kalt, hvor lang tid det tok, om det feilet og feilmeldingen, og navnet og versjonen på appen som spør (de første 100 tegnene av User-Agent). Sentry får ikke hva assistenten spurte om, hva serveren svarte, IP-adresser, informasjonskapsler eller andre opplysninger fra forespørselen.",
          "Feiler et verktøy hos oss, kan assistenten melde fra med verktøyet report_problem. Da går teksten assistenten skriver til Sentry, så den inneholder det assistenten velger å skrive.",
          "Sentry lagrer dataene i EU (Tyskland). Feil lagres i 30 dager. Andre data slettes etter tidene i [Sentrys oversikt](https://docs.sentry.io/security-legal-pii/security/data-retention-periods/).",
        ],
      },
      {
        h: "Varsler som webhook",
        p: [
          "En app som abonnerer på varsler med webhook (se [om MCP Events](https://vegmcp.no/om/)), gir oss en adresse vi skal sende til, en signeringsnøkkel og hvilke fjelloverganger eller tunneler den vil høre om. Det lagrer vi så lenge abonnementet varer. Det slettes når appen avslutter abonnementet, når adressen svarer at den ikke finnes lenger, eller når abonnementet går ut, etter høyst sju dager uten fornyelse.",
          "Før vi sender til en ny adresse, sjekker vi at den svarer. At adressen svarte, husker vi i ett døgn, så vi slipper å sjekke på nytt. Deretter slettes det.",
        ],
      },
      {
        h: "Kartet i samtalen",
        p: [
          "Når assistenten viser kartet, henter appen din kartbilder direkte fra [Kartverket](https://www.kartverket.no/). Kartverket ser da IP-adressen din, slik alle nettsider gjør. Vi får ikke vite hva du ser på i kartet.",
        ],
      },
      {
        h: "Nettsiden vegmcp.no",
        p: [
          "Nettsiden bruker [Vercel Web Analytics](https://vercel.com/docs/analytics/privacy-policy), som teller sidevisninger uten informasjonskapsler. Den får adressen til siden, hvor du kom fra, land og by, og hvilken nettleser, hvilket operativsystem og hvilken type enhet du bruker. Du kjennes igjen i høyst 24 timer, med en kode laget av forespørselen, ikke med informasjonskapsler.",
          "Skriften lastes fra Google Fonts, så Google ser IP-adressen din når siden lastes. Siden til hver fjellovergang og tunnel henter værvarsel fra Meteorologisk institutt for stedet, og de andre sidene for Oslo, ikke for deg. Sidene for fjelloverganger viser også når det passer å kjøre over, fra det samme varselet langs vegen.",
          "Velger du et sted å sortere etter, eller stjernemerker fjelloverganger og tunneler, lagres valget i nettleseren din (localStorage), ikke hos oss. Velger du «Der jeg er nå», spør nettleseren deg først. Posisjonen rundes av til omtrent ti kilometer og blir værende på enheten din, og avstandene regnes ut der. For å sortere forsiden henter nettleseren en liste over hvor fjelloverganger og tunneler ligger, den samme for alle, uten noe om deg. Valgene forsvinner når du velger «Ikke sorter etter sted», fjerner stjernene eller sletter nettstedsdata for vegmcp.no.",
        ],
      },
      {
        h: "Drift",
        p: [
          "Tjenesten kjører på [Vercel](https://vercel.com/). Vercels logger viser adresse, tidspunkt, svarkode og User-Agent for hver forespørsel, og vi kan se dem i én time. Vercel behandler dem etter sin egen personvernerklæring. Historikken over vegstatus lagres i [Neon](https://neon.com/) i EU, sammen med tellingene under «Hva vi teller».",
          "Vi selger ingen data, viser ingen reklame og deler ikke det vi får med andre enn tjenestene på denne siden.",
        ],
      },
      {
        h: "Hvor vegdataene kommer fra",
        p: [
          "Trafikkmeldinger, status for fjelloverganger og tunneler og vegdata fra NVDB kommer fra Statens vegvesen, under [Norsk lisens for offentlige data (NLOD)](https://data.norge.no/nlod/no/2.0). Værvarselet på nettsiden kommer fra [Meteorologisk institutt](https://api.met.no/) og kartet fra Kartverket, begge under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Ingen av dem inneholder opplysninger om deg.",
        ],
      },
      {
        h: "Dine rettigheter",
        p: [
          `Vi har ingen opplysninger som er knyttet til deg som person, utenom en eventuell webhook-adresse. Vil du vite hva vi har, eller få noe slettet, kan du spørre i [saker på GitHub](${ISSUES}). Du kan også klage til [Datatilsynet](https://www.datatilsynet.no/).`,
          "Endrer vi hva vi samler inn, oppdaterer vi denne siden og datoen øverst.",
        ],
      },
    ],
    back: "Til forsiden",
  },
  en: {
    title: "Privacy at vegmcp",
    description: "What vegmcp receives when an assistant uses its tools or you visit the website, who gets it and how long it's kept.",
    h1: "Privacy",
    navShort: "Privacy",
    lead: `vegmcp has no accounts and no sign-in, and its tools only read public road data. We don't store your conversation or what you wrote, but we count which tools, mountain passes and roads assistants ask about, without knowing who asks. This page says what we receive, who gets it and how long it's kept. Last changed ${UPDATED.en}.`,
    sections: [
      {
        h: "Who runs it",
        p: [
          `vegmcp is run by Knut Melvær as a private, open project. You can ask about privacy in [GitHub issues](${ISSUES}). vegmcp is not affiliated with Statens vegvesen, the Norwegian Public Roads Administration.`,
        ],
      },
      {
        h: "When an assistant uses the tools",
        p: [
          "Your assistant (Claude or ChatGPT, for example) sends us a tool call with what it wants to know: a road number, the name of a mountain pass, a time, an area or the towns a trip goes between. We use it to answer, and count some of it, as \"What we count\" below says. We don't see your conversation. The company behind your assistant handles that under its own terms.",
          "The answer is held in the server's memory for up to 60 seconds, so identical questions can share it. It isn't written down. The pass_changes and crossing_window tools give your assistant a cursor that the assistant keeps. We don't store it.",
          "For crossing_window the server fetches MET Norway's forecast from [api.met.no](https://api.met.no/) for a few points along the pass. MET Norway gets those points and the server's address, nothing about you or what you asked.",
          "For heavy_vehicles, pass_profile and the heavy vehicles and climb sections on pass pages, the server asks [NVDB](https://nvdbapiles.atlas.vegvesen.no/), Statens vegvesen's road database, about the road number and an area around the pass. NVDB gets that and the server's address, nothing about you.",
          "For the fast chargers on the mountain pass and route pages, the server asks [NOBIL](https://info.nobil.no/api), Enova's register of charging stations, for stations within 40 km of the middle of each pass. NOBIL gets that point and the server's address, nothing about you. The answer is held in memory for up to six hours.",
        ],
      },
      {
        h: "What we count",
        id: "usage",
        p: [
          "To see what vegmcp is used for, we count assistants' calls per day: which tool, the name of the mountain pass, road or tunnel the call was about, and the app asking, by the name and version it gives when it connects (for example \"claude-ai\"). If the assistant filled in the optional intent field, we also count which of the fixed answers it picked, such as trip planning, commuting or a cabin trip. The field doesn't change the answer. We also count how many requests of each kind the app sends, such as the tool list, a tool call or a fetch of events. For events, we count which event and roughly how many mountain passes or tunnels it covers, but not which ones.",
          "To count roughly how many ask each day, we make a code from the IP address and User-Agent together with a random value that changes every day. The random value is deleted after two days, and then the code can't be tied to anything. The IP address and User-Agent themselves aren't stored. Many assistants ask from the same servers, so the number says something about how many, not who.",
          "When an app connects, we give it a random conversation id (Mcp-Session-Id), which the app sends with the rest of the conversation. We don't store the id itself, only a code made from it with the same random value that changes every day. For each conversation we count which kinds of requests and which tools came in, in what order, and how many seconds into the conversation, rounded down to the nearest 10 seconds. That shows how many conversations each app has and what they do, not who asks. We don't store the time of day.",
          "We don't store the times you ask about, places or points, the start and end of a trip, cursors, free text, the answers or anything from the conversation. Calls from the pages on vegmcp.no are counted apart, with no code. We may share totals, such as which mountain passes are asked about most, but not numbers for single visitors.",
        ],
      },
      {
        h: "Errors and speed in Sentry",
        id: "sentry",
        p: [
          "The MCP endpoint uses [Sentry](https://sentry.io/) to keep the service running. Sentry gets which tool was called, how long it took, whether it failed and the error message, and the name and version of the app asking (the first 100 characters of its User-Agent). Sentry doesn't get what the assistant asked, what the server answered, IP addresses, cookies or anything else from the request.",
          "If a tool fails on our side, the assistant can tell us with the report_problem tool. The text the assistant writes then goes to Sentry, so it holds whatever the assistant chooses to write.",
          "Sentry stores the data in the EU (Germany). Errors are kept for 30 days. Other data is deleted after the periods in [Sentry's overview](https://docs.sentry.io/security-legal-pii/security/data-retention-periods/).",
        ],
      },
      {
        h: "Webhook notifications",
        p: [
          "An app that subscribes to notifications by webhook (see [MCP Events](https://vegmcp.no/en/about/)) gives us an address to send to, a signing key and which mountain passes or tunnels it wants to hear about. We keep that while the subscription lasts. It's deleted when the app ends the subscription, when the address says it no longer exists, or when the subscription runs out, after at most seven days without renewal.",
          "Before we send to a new address, we check that it answers. We remember that it answered for one day, so we don't have to check again. Then it's deleted.",
        ],
      },
      {
        h: "The map in the conversation",
        p: [
          "When your assistant shows the map, your app loads map tiles straight from [Kartverket](https://www.kartverket.no/), the Norwegian Mapping Authority. Kartverket sees your IP address, as any website does. We don't learn what you look at on the map.",
        ],
      },
      {
        h: "The vegmcp.no website",
        p: [
          "The website uses [Vercel Web Analytics](https://vercel.com/docs/analytics/privacy-policy), which counts page views without cookies. It gets the page address, where you came from, your country and city, and your browser, operating system and kind of device. You're recognised for at most 24 hours, by a code made from the request, not by cookies.",
          "The fonts load from Google Fonts, so Google sees your IP address when the page loads. The page for each mountain pass and tunnel fetches a weather forecast from MET Norway for that place, and the other pages for Oslo, not for you. The mountain pass pages also show when to cross, from the same forecast along the road.",
          "If you pick a place to sort by, or star mountain passes and tunnels, the choice is saved in your browser (localStorage), not with us. If you pick “Where I am now”, your browser asks you first. The location is rounded to about ten kilometres and stays on your device, and the distances are worked out there. To sort the front page, the browser fetches a list of where the passes and tunnels are, the same for everyone, with nothing about you. The choices go away when you pick “Don't sort by place”, remove the stars or clear the site data for vegmcp.no.",
        ],
      },
      {
        h: "Hosting",
        p: [
          "The service runs on [Vercel](https://vercel.com/). Vercel's logs show the address, time, status code and User-Agent of each request, and we can see them for one hour. Vercel handles them under its own privacy policy. The road status history is stored in [Neon](https://neon.com/) in the EU, together with the counts under \"What we count\".",
          "We don't sell data, show ads or share what we receive with anyone but the services on this page.",
        ],
      },
      {
        h: "Where the road data comes from",
        p: [
          "Traffic messages, the status of mountain passes and tunnels, and road data from NVDB come from Statens vegvesen, under the [Norwegian Licence for Open Government Data (NLOD)](https://data.norge.no/nlod/en/2.0). The weather on the website comes from [MET Norway](https://api.met.no/) and the map from Kartverket, both under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). None of it holds information about you.",
        ],
      },
      {
        h: "Your rights",
        p: [
          `We hold nothing tied to you as a person, apart from a webhook address if your app set one up. To ask what we hold, or to have something deleted, ask in [GitHub issues](${ISSUES}). You can also complain to [Datatilsynet](https://www.datatilsynet.no/en/), the Norwegian Data Protection Authority.`,
          "If we change what we collect, we update this page and the date at the top.",
        ],
      },
    ],
    back: "Back to the front page",
  },
  pl: {
    title: "Prywatność w vegmcp",
    description: "Co vegmcp otrzymuje, gdy asystent korzysta z jego narzędzi lub gdy odwiedzasz stronę, kto to dostaje i jak długo jest przechowywane.",
    h1: "Prywatność",
    navShort: "Prywatność",
    lead: `vegmcp nie ma kont ani logowania, a jego narzędzia tylko odczytują publiczne dane drogowe. Nie przechowujemy twojej rozmowy ani tego, co napisałeś, ale liczymy, o które narzędzia, przełęcze i drogi pytają asystenci, nie wiedząc, kto pyta. Ta strona mówi, co otrzymujemy, kto to dostaje i jak długo jest przechowywane. Ostatnia zmiana: ${UPDATED.pl}.`,
    sections: [
      {
        h: "Kto prowadzi usługę",
        p: [
          `vegmcp prowadzi Knut Melvær jako prywatny, otwarty projekt. O prywatność możesz zapytać w [zgłoszeniach na GitHubie](${ISSUES}). vegmcp nie jest powiązany ze Statens vegvesen, norweskim urzędem dróg publicznych.`,
        ],
      },
      {
        h: "Gdy asystent korzysta z narzędzi",
        p: [
          "Twój asystent (na przykład Claude lub ChatGPT) wysyła nam wywołanie narzędzia z tym, czego chce się dowiedzieć: numer drogi, nazwę przełęczy, czas, obszar lub miasta na początku i końcu podróży. Używamy tego do odpowiedzi i liczymy część z tego, jak opisano niżej w części „Co liczymy”. Nie widzimy twojej rozmowy. Zajmuje się nią firma stojąca za twoim asystentem, na własnych warunkach.",
          "Odpowiedź jest trzymana w pamięci serwera do 60 sekund, żeby identyczne pytania mogły z niej skorzystać. Nie jest nigdzie zapisywana. Narzędzia pass_changes i crossing_window dają asystentowi kursor, który przechowuje asystent. My go nie przechowujemy.",
          "Dla crossing_window serwer pobiera prognozę Norweskiego Instytutu Meteorologicznego z [api.met.no](https://api.met.no/) dla kilku punktów wzdłuż przełęczy. Instytut dostaje te punkty i adres serwera, nic o tobie ani o twoim pytaniu.",
          "Dla heavy_vehicles, pass_profile oraz sekcji o pojazdach ciężkich i podjeździe na stronach przełęczy serwer pyta [NVDB](https://nvdbapiles.atlas.vegvesen.no/), bazę danych dróg Statens vegvesen, o numer drogi i obszar wokół przełęczy. NVDB dostaje to i adres serwera, nic o tobie.",
          "Dla szybkich ładowarek na stronach przełęczy i tras serwer pyta [NOBIL](https://info.nobil.no/api), rejestr stacji ładowania prowadzony przez Enova, o stacje w promieniu 40 km od środka każdej przełęczy. NOBIL dostaje ten punkt i adres serwera, nic o tobie. Odpowiedź jest trzymana w pamięci do sześciu godzin.",
        ],
      },
      {
        h: "Co liczymy",
        id: "usage",
        p: [
          "Aby wiedzieć, do czego służy vegmcp, liczymy dziennie wywołania od asystentów: które narzędzie, nazwę przełęczy, drogi lub tunelu, których dotyczyło wywołanie, oraz aplikację, która pyta, po nazwie i wersji, które podaje przy połączeniu (na przykład „claude-ai”). Jeśli asystent wypełnił opcjonalne pole intent, liczymy też, którą ze stałych odpowiedzi wybrał, na przykład planowanie podróży, dojazdy do pracy lub wyjazd do domku. To pole nie zmienia odpowiedzi. Liczymy też, ile zapytań każdego rodzaju wysyła aplikacja, na przykład listę narzędzi, wywołanie narzędzia lub pobranie zdarzeń. W przypadku zdarzeń liczymy, którego zdarzenia dotyczą i mniej więcej ilu przełęczy lub tuneli, ale nie których.",
          "Aby policzyć w przybliżeniu, ile osób pyta każdego dnia, tworzymy kod z adresu IP i User-Agent razem z losową wartością, która zmienia się codziennie. Losowa wartość jest usuwana po dwóch dniach i wtedy kodu nie da się z niczym powiązać. Samego adresu IP ani User-Agent nie przechowujemy. Wielu asystentów pyta z tych samych serwerów, więc liczba mówi coś o tym, ilu, a nie kto.",
          "Gdy aplikacja się łączy, dajemy jej losowy identyfikator rozmowy (Mcp-Session-Id), który aplikacja wysyła z resztą rozmowy. Samego identyfikatora nie przechowujemy, tylko kod utworzony z niego z tą samą losową wartością, która zmienia się codziennie. Dla każdej rozmowy liczymy, jakie rodzaje zapytań i które narzędzia przyszły, w jakiej kolejności i ile sekund od początku rozmowy, zaokrąglone w dół do 10 sekund. To pokazuje, ile rozmów ma każda aplikacja i co w nich robi, a nie kto pyta. Nie przechowujemy godziny.",
          "Nie przechowujemy czasu, o który pytasz, miejsc ani punktów, początku i końca podróży, znaczników, wolnego tekstu, odpowiedzi ani niczego z rozmowy. Wywołania ze stron vegmcp.no liczymy osobno, bez kodu. Możemy udostępniać zbiorcze liczby, na przykład o które przełęcze pyta się najczęściej, ale nie liczby dla pojedynczych odwiedzających.",
        ],
      },
      {
        h: "Błędy i szybkość w Sentry",
        id: "sentry",
        p: [
          "Adres MCP korzysta z [Sentry](https://sentry.io/), żeby usługa działała. Sentry dostaje informację, które narzędzie wywołano, ile to trwało, czy się nie udało i komunikat błędu, a także nazwę i wersję pytającej aplikacji (pierwsze 100 znaków jej User-Agent). Sentry nie dostaje tego, o co pytał asystent, co odpowiedział serwer, adresów IP, ciasteczek ani niczego innego z zapytania.",
          "Jeśli narzędzie zawiedzie po naszej stronie, asystent może nam to zgłosić narzędziem report_problem. Tekst, który wtedy pisze asystent, trafia do Sentry, więc zawiera to, co asystent zdecyduje się napisać.",
          "Sentry przechowuje dane w UE (Niemcy). Błędy są przechowywane przez 30 dni. Pozostałe dane są usuwane po okresach podanych w [zestawieniu Sentry](https://docs.sentry.io/security-legal-pii/security/data-retention-periods/).",
        ],
      },
      {
        h: "Powiadomienia przez webhook",
        p: [
          "Aplikacja, która subskrybuje powiadomienia przez webhook (zobacz [MCP Events](https://vegmcp.no/pl/o-projekcie/)), podaje nam adres, na który mamy wysyłać, klucz podpisu i to, o których przełęczach lub tunelach chce słyszeć. Przechowujemy to, dopóki trwa subskrypcja. Dane są usuwane, gdy aplikacja kończy subskrypcję, gdy adres mówi, że już nie istnieje, lub gdy subskrypcja wygaśnie, najpóźniej po siedmiu dniach bez odnowienia.",
          "Zanim wyślemy coś na nowy adres, sprawdzamy, czy odpowiada. Pamiętamy przez jeden dzień, że odpowiedział, żeby nie sprawdzać ponownie. Potem jest to usuwane.",
        ],
      },
      {
        h: "Mapa w rozmowie",
        p: [
          "Gdy asystent pokazuje mapę, twoja aplikacja wczytuje kafelki mapy bezpośrednio z [Kartverket](https://www.kartverket.no/), norweskiego urzędu kartograficznego. Kartverket widzi twój adres IP, jak każda strona internetowa. Nie dowiadujemy się, co oglądasz na mapie.",
        ],
      },
      {
        h: "Strona vegmcp.no",
        p: [
          "Strona korzysta z [Vercel Web Analytics](https://vercel.com/docs/analytics/privacy-policy), które liczy wyświetlenia bez ciasteczek. Otrzymuje adres strony, skąd przychodzisz, twój kraj i miasto oraz przeglądarkę, system operacyjny i rodzaj urządzenia. Jesteś rozpoznawany najwyżej przez 24 godziny, za pomocą kodu utworzonego z zapytania, a nie ciasteczek.",
          "Czcionki wczytują się z Google Fonts, więc Google widzi twój adres IP, gdy strona się wczytuje. Strona każdej przełęczy i tunelu pobiera prognozę pogody z Norweskiego Instytutu Meteorologicznego dla tego miejsca, a pozostałe strony dla Oslo, nie dla ciebie. Strony przełęczy pokazują też, kiedy przejechać, na podstawie tej samej prognozy wzdłuż drogi.",
          "Jeśli wybierzesz miejsce do sortowania albo oznaczysz gwiazdką przełęcze i tunele, wybór zapisuje się w twojej przeglądarce (localStorage), a nie u nas. Jeśli wybierzesz „Tam, gdzie jestem teraz”, przeglądarka najpierw cię zapyta. Położenie jest zaokrąglane do około dziesięciu kilometrów i zostaje na twoim urządzeniu, a odległości są liczone właśnie tam. Do sortowania strony głównej przeglądarka pobiera listę położeń przełęczy i tuneli, taką samą dla wszystkich, bez niczego o tobie. Wybory znikają, gdy wybierzesz „Nie sortuj według miejsca”, usuniesz gwiazdki lub wyczyścisz dane witryny vegmcp.no.",
        ],
      },
      {
        h: "Hosting",
        p: [
          "Usługa działa na [Vercel](https://vercel.com/). Logi Vercel pokazują adres, czas, kod stanu i User-Agent każdego zapytania, a my możemy je widzieć przez godzinę. Vercel zajmuje się nimi zgodnie z własną polityką prywatności. Historia stanu dróg jest przechowywana w [Neon](https://neon.com/) w UE, razem z danymi z części „Co liczymy”.",
          "Nie sprzedajemy danych, nie pokazujemy reklam i nie udostępniamy tego, co otrzymujemy, nikomu poza usługami wymienionymi na tej stronie.",
        ],
      },
      {
        h: "Skąd pochodzą dane drogowe",
        p: [
          "Komunikaty drogowe, stan przełęczy i tuneli oraz dane drogowe z NVDB pochodzą od Statens vegvesen, na [norweskiej licencji otwartych danych publicznych (NLOD)](https://data.norge.no/nlod/en/2.0). Pogoda na stronie pochodzi od [Norweskiego Instytutu Meteorologicznego](https://api.met.no/), a mapa z Kartverket, obie na licencji [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Żadne z nich nie zawierają informacji o tobie.",
        ],
      },
      {
        h: "Twoje prawa",
        p: [
          `Nie przechowujemy niczego powiązanego z tobą jako osobą, poza adresem webhooka, jeśli twoja aplikacja go ustawiła. Aby zapytać, co przechowujemy, lub poprosić o usunięcie, napisz w [zgłoszeniach na GitHubie](${ISSUES}). Możesz też złożyć skargę do [Datatilsynet](https://www.datatilsynet.no/en/), norweskiego organu ochrony danych.`,
          "Jeśli zmienimy to, co zbieramy, zaktualizujemy tę stronę i datę na górze.",
        ],
      },
    ],
    back: "Wróć na stronę główną",
  },
  lt: {
    title: "Privatumas vegmcp",
    description: "Ką vegmcp gauna, kai asistentas naudoja jo įrankius arba kai lankotės svetainėje, kas tai gauna ir kiek laiko saugoma.",
    h1: "Privatumas",
    navShort: "Privatumas",
    lead: `vegmcp neturi paskyrų ir prisijungimo, o jo įrankiai tik skaito viešus kelių duomenis. Nesaugome jūsų pokalbio ar to, ką parašėte, bet skaičiuojame, apie kuriuos įrankius, kalnų perėjas ir kelius klausia asistentai, nežinodami, kas klausia. Šiame puslapyje rašoma, ką gauname, kas tai gauna ir kiek laiko saugoma. Paskutinį kartą keista ${UPDATED.lt}.`,
    sections: [
      {
        h: "Kas valdo paslaugą",
        p: [
          `vegmcp valdo Knut Melvær kaip privatų, atvirą projektą. Apie privatumą galite paklausti [GitHub pranešimuose](${ISSUES}). vegmcp nėra susijęs su Statens vegvesen, Norvegijos viešųjų kelių administracija.`,
        ],
      },
      {
        h: "Kai asistentas naudoja įrankius",
        p: [
          "Jūsų asistentas (pavyzdžiui, Claude ar ChatGPT) atsiunčia mums įrankio iškvietimą su tuo, ką nori sužinoti: kelio numeriu, kalnų perėjos pavadinimu, laiku, vietove ar miestais, tarp kurių keliaujate. Tai naudojame atsakymui ir dalį suskaičiuojame, kaip rašoma toliau skyriuje „Ką skaičiuojame“. Jūsų pokalbio nematome. Juo pagal savo sąlygas rūpinasi jūsų asistento įmonė.",
          "Atsakymas laikomas serverio atmintyje iki 60 sekundžių, kad vienodi klausimai galėtų juo pasinaudoti. Jis niekur neįrašomas. Įrankiai pass_changes ir crossing_window duoda asistentui žymeklį, kurį saugo asistentas. Mes jo nesaugome.",
          "Įrankiui crossing_window serveris parsisiunčia Norvegijos meteorologijos instituto prognozę iš [api.met.no](https://api.met.no/) keliems taškams palei perėją. Institutas gauna tuos taškus ir serverio adresą, nieko apie jus ar jūsų klausimą.",
          "Įrankiams heavy_vehicles ir pass_profile bei sunkiųjų transporto priemonių ir kilimo skyriams perėjų puslapiuose serveris klausia [NVDB](https://nvdbapiles.atlas.vegvesen.no/), Statens vegvesen kelių duomenų bazės, apie kelio numerį ir vietovę aplink perėją. NVDB gauna tai ir serverio adresą, nieko apie jus.",
          "Greitiesiems įkrovikliams perėjų ir maršrutų puslapiuose serveris klausia [NOBIL](https://info.nobil.no/api), Enova įkrovimo stočių registro, apie stotis 40 km spinduliu nuo kiekvienos perėjos vidurio. NOBIL gauna tą tašką ir serverio adresą, nieko apie jus. Atsakymas laikomas atmintyje iki šešių valandų.",
        ],
      },
      {
        h: "Ką skaičiuojame",
        id: "usage",
        p: [
          "Kad žinotume, kam naudojamas vegmcp, kasdien skaičiuojame asistentų iškvietimus: kuris įrankis, kurios kalnų perėjos, kelio ar tunelio jis lietė ir kuri programėlė klausia, pagal pavadinimą ir versiją, kuriuos ji nurodo prisijungdama (pavyzdžiui, „claude-ai“). Jei asistentas užpildė neprivalomą lauką intent, skaičiuojame ir kurį iš nustatytų atsakymų jis pasirinko, pavyzdžiui, kelionės planavimą, važinėjimą į darbą ar kelionę į sodybą. Šis laukas atsakymo nekeičia. Taip pat skaičiuojame, kiek kiekvienos rūšies užklausų siunčia programėlė, pavyzdžiui, įrankių sąrašo, įrankio iškvietimo ar įvykių gavimo. Įvykių atveju skaičiuojame, kurio įvykio užklausa ir maždaug kiek kalnų perėjų ar tunelių ji apima, bet ne kurių.",
          "Kad apytiksliai suskaičiuotume, kiek klausia kasdien, iš IP adreso ir User-Agent kartu su atsitiktine reikšme, kuri keičiasi kasdien, sukuriame kodą. Atsitiktinė reikšmė ištrinama po dviejų parų, ir tada kodo nebegalima su niekuo susieti. Paties IP adreso ir User-Agent nesaugome. Daug asistentų klausia iš tų pačių serverių, todėl skaičius rodo, kiek, o ne kas.",
          "Kai programėlė prisijungia, suteikiame jai atsitiktinį pokalbio identifikatorių (Mcp-Session-Id), kurį ji siunčia su likusiu pokalbiu. Paties identifikatoriaus nesaugome, tik iš jo sukurtą kodą su ta pačia kasdien besikeičiančia atsitiktine reikšme. Kiekvienam pokalbiui skaičiuojame, kokios rūšies užklausos ir kurie įrankiai atėjo, kokia tvarka ir kiek sekundžių nuo pokalbio pradžios, suapvalinus žemyn iki 10 sekundžių. Tai rodo, kiek pokalbių turi kiekviena programėlė ir ką juose daro, o ne kas klausia. Paros laiko nesaugome.",
          "Nesaugome laiko, apie kurį klausiate, vietų ar taškų, kelionės pradžios ir pabaigos, žymeklių, laisvo teksto, atsakymų ar nieko iš pokalbio. Iškvietimai iš vegmcp.no puslapių skaičiuojami atskirai, be kodo. Galime dalytis bendrais skaičiais, pavyzdžiui, apie kurias kalnų perėjas klausiama dažniausiai, bet ne skaičiais apie pavienius lankytojus.",
        ],
      },
      {
        h: "Klaidos ir greitis Sentry",
        id: "sentry",
        p: [
          "MCP adresas naudoja [Sentry](https://sentry.io/), kad paslauga veiktų. Sentry gauna, kuris įrankis buvo iškviestas, kiek laiko užtruko, ar nepavyko, klaidos pranešimą bei klausiančios programėlės pavadinimą ir versiją (pirmuosius 100 jos User-Agent simbolių). Sentry negauna to, ko klausė asistentas, ką atsakė serveris, IP adresų, slapukų ar ko nors kito iš užklausos.",
          "Jei įrankis sugenda mūsų pusėje, asistentas gali mums pranešti įrankiu report_problem. Tada asistento parašytas tekstas patenka į Sentry, todėl jame yra tai, ką asistentas nusprendžia parašyti.",
          "Sentry saugo duomenis ES (Vokietijoje). Klaidos saugomos 30 dienų. Kiti duomenys ištrinami po laikotarpių, nurodytų [Sentry apžvalgoje](https://docs.sentry.io/security-legal-pii/security/data-retention-periods/).",
        ],
      },
      {
        h: "Pranešimai per webhook",
        p: [
          "Programėlė, kuri užsiprenumeruoja pranešimus per webhook (žr. [MCP Events](https://vegmcp.no/lt/apie/)), pateikia mums adresą, kuriuo siųsti, pasirašymo raktą ir kurias kalnų perėjas ar tunelius nori stebėti. Tai saugome, kol galioja prenumerata. Duomenys ištrinami, kai programėlė baigia prenumeratą, kai adresas praneša, kad nebeegzistuoja, arba kai prenumerata nustoja galioti, ne vėliau kaip po septynių dienų be atnaujinimo.",
          "Prieš siųsdami nauju adresu, patikriname, ar jis atsako. Vieną dieną atsimename, kad atsakė, kad nereikėtų tikrinti dar kartą. Tada tai ištrinama.",
        ],
      },
      {
        h: "Žemėlapis pokalbyje",
        p: [
          "Kai asistentas rodo žemėlapį, jūsų programėlė žemėlapio plyteles įkelia tiesiai iš [Kartverket](https://www.kartverket.no/), Norvegijos kartografijos tarnybos. Kartverket mato jūsų IP adresą, kaip ir bet kuri svetainė. Mes nesužinome, ką žiūrite žemėlapyje.",
        ],
      },
      {
        h: "Svetainė vegmcp.no",
        p: [
          "Svetainė naudoja [Vercel Web Analytics](https://vercel.com/docs/analytics/privacy-policy), kuri skaičiuoja puslapių peržiūras be slapukų. Ji gauna puslapio adresą, iš kur atėjote, jūsų šalį ir miestą bei naršyklę, operacinę sistemą ir įrenginio tipą. Esate atpažįstami ne ilgiau kaip 24 valandas pagal kodą, sudarytą iš užklausos, o ne pagal slapukus.",
          "Šriftai įkeliami iš Google Fonts, todėl Google mato jūsų IP adresą, kai puslapis įkeliamas. Kiekvienos kalnų perėjos ir tunelio puslapis parsisiunčia Norvegijos meteorologijos instituto orų prognozę tai vietai, o kiti puslapiai Oslui, ne jums. Perėjų puslapiai taip pat rodo, kada važiuoti, pagal tą pačią prognozę palei kelią.",
          "Jei pasirenkate vietą rūšiavimui arba pažymite kalnų perėjas ir tunelius žvaigždute, pasirinkimas išsaugomas jūsų naršyklėje (localStorage), o ne pas mus. Jei pasirenkate „Ten, kur esu dabar“, naršyklė pirmiausia jūsų paklausia. Vieta suapvalinama iki maždaug dešimties kilometrų ir lieka jūsų įrenginyje, o atstumai apskaičiuojami ten. Pradžios puslapiui rūšiuoti naršyklė parsisiunčia perėjų ir tunelių vietų sąrašą, vienodą visiems, be nieko apie jus. Pasirinkimai dingsta, kai pasirenkate „Nerūšiuoti pagal vietą“, pašalinate žvaigždutes arba išvalote vegmcp.no svetainės duomenis.",
        ],
      },
      {
        h: "Talpinimas",
        p: [
          "Paslauga veikia [Vercel](https://vercel.com/). Vercel žurnaluose matyti kiekvienos užklausos adresas, laikas, būsenos kodas ir User-Agent, o mes juos galime matyti vieną valandą. Vercel jais rūpinasi pagal savo privatumo politiką. Kelių būklės istorija saugoma [Neon](https://neon.com/) ES, kartu su skyriaus „Ką skaičiuojame“ skaičiais.",
          "Neparduodame duomenų, nerodome reklamų ir niekam, išskyrus šiame puslapyje nurodytas paslaugas, neperduodame to, ką gauname.",
        ],
      },
      {
        h: "Iš kur gaunami kelių duomenys",
        p: [
          "Eismo pranešimai, kalnų perėjų ir tunelių būklė bei kelių duomenys iš NVDB gaunami iš Statens vegvesen pagal [Norvegijos atvirųjų valdžios duomenų licenciją (NLOD)](https://data.norge.no/nlod/en/2.0). Orai svetainėje gaunami iš [Norvegijos meteorologijos instituto](https://api.met.no/), o žemėlapis iš Kartverket, abu pagal [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Nė viename jų nėra informacijos apie jus.",
        ],
      },
      {
        h: "Jūsų teisės",
        p: [
          `Nesaugome nieko, kas susieta su jumis kaip asmeniu, išskyrus webhook adresą, jei jūsų programėlė jį nustatė. Norėdami paklausti, ką saugome, arba paprašyti ką nors ištrinti, rašykite [GitHub pranešimuose](${ISSUES}). Taip pat galite pateikti skundą [Datatilsynet](https://www.datatilsynet.no/en/), Norvegijos duomenų apsaugos institucijai.`,
          "Jei pakeisime tai, ką renkame, atnaujinsime šį puslapį ir datą viršuje.",
        ],
      },
    ],
    back: "Grįžti į pradžios puslapį",
  },
};
