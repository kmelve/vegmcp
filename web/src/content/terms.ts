import type { Lang } from "./copy";
import type { About } from "./about";

// Terms of use, for people and for the ChatGPT app directory, which asks for a terms of service
// link. DRAFT: Knut reviews this wording before it is merged or used in any submission.
// Keep it in line with the privacy page (content/privacy.ts) and the about page, and move
// UPDATED when the wording changes.

export const TERMS_PATH: Record<Lang, string> = { nb: "/vilkar/", en: "/en/terms/" };
const UPDATED = { nb: "11. desember 2026", en: "11 December 2026" };
const ISSUES = "https://github.com/kmelve/vegmcp/issues";
const REPO = "https://github.com/kmelve/vegmcp";

export const terms: Record<Lang, About> = {
  nb: {
    title: "Vilkår for vegmcp",
    description: "Vilkårene for å bruke vegmcp: gratis, uten garanti, og vegdataene kan være forsinket eller feil.",
    h1: "Vilkår",
    navShort: "Vilkår",
    back: "Til forsiden",
    lead: `vegmcp er gratis å bruke og krever ingen konto. Vegdataene kan være forsinket eller feil, så sjekk alltid Statens vegvesen før du kjører. Sist endret ${UPDATED.nb}.`,
    sections: [
      {
        h: "Hva vegmcp er",
        p: [
          `vegmcp er et privat, åpent prosjekt drevet av Knut Melvær. Det gir assistenter som Claude og ChatGPT og nettsiden [vegmcp.no](https://vegmcp.no/) status for fjelloverganger, tunneler og trafikkmeldinger i Norge. vegmcp er ikke laget av, tilknyttet eller godkjent av Statens vegvesen.`,
        ],
      },
      {
        h: "Vegdataene",
        p: [
          "Dataene kommer fra Statens vegvesen og andre åpne kilder og kan være forsinket, ufullstendige eller feil. Noe kommer fra en pilot og er merket slik. Bruk vegmcp til å planlegge, ikke som eneste kilde når du skal kjøre.",
          "Sjekk alltid [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk), skilt og bommer langs vegen, eller ring 175, før du kjører over en fjellovergang eller gjennom en tunnel. Det som står på stedet, gjelder.",
        ],
      },
      {
        h: "Bruk",
        p: [
          "Du kan bruke vegmcp gratis, også i egne apper og assistenter. Bruk det med måte: Vi kan begrense eller stenge trafikk som belaster tjenesten eller kildene den henter fra.",
          "Tjenesten kan endres, ligge nede eller legges ned uten varsel.",
        ],
      },
      {
        h: "Lisenser",
        p: [
          "Vegdataene tilhører Statens vegvesen og brukes under [Norsk lisens for offentlige data (NLOD)](https://data.norge.no/nlod/no/2.0). Værvarselet kommer fra [Meteorologisk institutt](https://api.met.no/) og kartet fra Kartverket, begge under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Bruker du dataene videre, gjelder lisensene deres.",
          `Koden er åpen under MIT-lisensen og ligger [på GitHub](${REPO}).`,
        ],
      },
      {
        h: "Ingen garanti",
        p: [
          "vegmcp leveres som det er, uten garanti for at det er riktig, oppdatert eller tilgjengelig. Så langt loven tillater, er vi ikke ansvarlige for tap eller skade som følge av at du bruker eller stoler på tjenesten.",
        ],
      },
      {
        h: "Personvern",
        p: [
          "Hva vi får når du bruker vegmcp, og hvor lenge det lagres, står på [personvernsiden](https://vegmcp.no/personvern/).",
        ],
      },
      {
        h: "Endringer og kontakt",
        p: [
          `Vi kan endre disse vilkårene. Datoen øverst viser når de sist ble endret. Spørsmål kan du stille i [saker på GitHub](${ISSUES}).`,
        ],
      },
    ],
  },
  en: {
    title: "vegmcp terms of use",
    description: "The terms for using vegmcp: free, no warranty, and the road data can be late or wrong.",
    h1: "Terms of use",
    navShort: "Terms",
    back: "Back to the front page",
    lead: `vegmcp is free to use and needs no account. The road data can be late or wrong, so always check Statens vegvesen before you drive. Last changed ${UPDATED.en}.`,
    sections: [
      {
        h: "What vegmcp is",
        p: [
          `vegmcp is a private, open project run by Knut Melvær. It gives assistants such as Claude and ChatGPT, and the website [vegmcp.no](https://vegmcp.no/), the status of mountain passes, tunnels and traffic messages in Norway. vegmcp is not made by, affiliated with or endorsed by Statens vegvesen.`,
        ],
      },
      {
        h: "The road data",
        p: [
          "The data comes from Statens vegvesen and other open sources and can be late, incomplete or wrong. Some of it comes from a pilot and is labelled as such. Use vegmcp to plan, not as your only source when you drive.",
          "Always check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk), the signs and barriers along the road, or call 175 before you drive over a mountain pass or through a tunnel. What's on the road is what counts.",
        ],
      },
      {
        h: "Use",
        p: [
          "You can use vegmcp for free, also in your own apps and assistants. Use it in moderation: we may limit or block traffic that strains the service or the sources it reads from.",
          "The service can change, go down or be shut down without notice.",
        ],
      },
      {
        h: "Licences",
        p: [
          "The road data belongs to Statens vegvesen and is used under the [Norwegian Licence for Open Government Data (NLOD)](https://data.norge.no/nlod/en/2.0). The weather comes from [MET Norway](https://api.met.no/) and the map from Kartverket, both under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). If you pass the data on, their licences apply.",
          `The code is open under the MIT licence and is [on GitHub](${REPO}).`,
        ],
      },
      {
        h: "No warranty",
        p: [
          "vegmcp is provided as is, with no warranty that it is correct, current or available. As far as the law allows, we are not liable for any loss or damage from using or relying on the service.",
        ],
      },
      {
        h: "Privacy",
        p: [
          "What we receive when you use vegmcp, and how long it is kept, is on the [privacy page](https://vegmcp.no/en/privacy/).",
        ],
      },
      {
        h: "Changes and contact",
        p: [
          `We may change these terms. The date at the top shows when they last changed. Questions go to [GitHub issues](${ISSUES}).`,
        ],
      },
    ],
  },
};
