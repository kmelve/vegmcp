import type { Lang } from "./copy";
import type { About } from "./about";

// The privacy policy, for people and for the app directories (Claude, ChatGPT) that ask for one.
// Every claim here has to match the code: agent/lib/monitoring.ts (Sentry), agent/lib/webhooks.ts
// (what a webhook subscription stores and when it's deleted), agent/lib/answer-cache.ts (60 s in
// memory), the analytics and font tags in web/src/layouts and web/src/scripts/near.ts (area and
// favourites, kept in the browser). Change this page in the same pull
// request as the code, and move UPDATED.

export const PRIVACY_PATH: Record<Lang, string> = { nb: "/personvern/", en: "/en/privacy/" };
const UPDATED = { nb: "13. desember 2026", en: "13 December 2026" };
const ISSUES = "https://github.com/kmelve/vegmcp/issues";

export const privacy: Record<Lang, About> = {
  nb: {
    title: "Personvern i vegmcp",
    description: "Hvilke opplysninger vegmcp får når en assistent bruker verktøyene eller du besøker nettsiden, hvem som får dem og hvor lenge de lagres.",
    h1: "Personvern",
    navShort: "Personvern",
    lead: `vegmcp har ingen kontoer og ingen innlogging, og verktøyene leser bare offentlige vegdata. Vi lagrer ikke hva du eller assistenten din spør om. Denne siden sier hva vi får, hvem som får det og hvor lenge det lagres. Sist endret ${UPDATED.nb}.`,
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
          "Assistenten din (for eksempel Claude eller ChatGPT) sender oss et verktøykall med det den vil vite: et vegnummer, navnet på en fjellovergang, et tidspunkt eller et område. Vi bruker det bare til å svare. Samtalen din ser vi ikke. Den håndterer selskapet bak assistenten etter sine egne vilkår.",
          "Svaret holdes i minnet på serveren i opptil 60 sekunder, slik at like spørsmål kan dele svar. Det skrives ikke ned. Verktøyene pass_changes og crossing_window gir assistenten en markør som assistenten selv tar vare på. Vi lagrer den ikke.",
          "For crossing_window henter serveren værvarsel fra [Meteorologisk institutt](https://api.met.no/) for noen punkter langs fjellovergangen. Meteorologisk institutt får de punktene og serverens adresse, ikke noe om deg eller hva du spurte om.",
          "For heavy_vehicles, pass_profile og avsnittene om tunge kjøretøy og stigning på sidene for fjelloverganger spør serveren [NVDB](https://nvdbapiles.atlas.vegvesen.no/), Statens vegvesens vegdatabase, om vegnummeret og et område rundt fjellovergangen. NVDB får det og serverens adresse, ikke noe om deg.",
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
          "Tjenesten kjører på [Vercel](https://vercel.com/). Vercels logger viser adresse, tidspunkt, svarkode og User-Agent for hver forespørsel, og vi kan se dem i én time. Vercel behandler dem etter sin egen personvernerklæring. Historikken over vegstatus lagres i [Neon](https://neon.com/) i EU og inneholder bare vegdata.",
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
    lead: `vegmcp has no accounts and no sign-in, and its tools only read public road data. We don't store what you or your assistant asks. This page says what we receive, who gets it and how long it's kept. Last changed ${UPDATED.en}.`,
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
          "Your assistant (Claude or ChatGPT, for example) sends us a tool call with what it wants to know: a road number, the name of a mountain pass, a time or an area. We use it only to answer. We don't see your conversation. The company behind your assistant handles that under its own terms.",
          "The answer is held in the server's memory for up to 60 seconds, so identical questions can share it. It isn't written down. The pass_changes and crossing_window tools give your assistant a cursor that the assistant keeps. We don't store it.",
          "For crossing_window the server fetches MET Norway's forecast from [api.met.no](https://api.met.no/) for a few points along the pass. MET Norway gets those points and the server's address, nothing about you or what you asked.",
          "For heavy_vehicles, pass_profile and the heavy vehicles and climb sections on pass pages, the server asks [NVDB](https://nvdbapiles.atlas.vegvesen.no/), Statens vegvesen's road database, about the road number and an area around the pass. NVDB gets that and the server's address, nothing about you.",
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
          "The service runs on [Vercel](https://vercel.com/). Vercel's logs show the address, time, status code and User-Agent of each request, and we can see them for one hour. Vercel handles them under its own privacy policy. The road status history is stored in [Neon](https://neon.com/) in the EU and holds only road data.",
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
};
