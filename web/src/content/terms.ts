import type { Lang } from "./copy";
import { PAGE_PATH } from "./langs";
import type { About } from "./about";

// Terms of use, for people and for the ChatGPT app directory, which asks for a terms of service
// link. DRAFT: Knut reviews this wording before it is merged or used in any submission.
// Keep it in line with the privacy page (content/privacy.ts) and the about page, and move
// UPDATED when the wording changes.

export const TERMS_PATH: Record<Lang, string> = { nb: PAGE_PATH.nb.terms, en: PAGE_PATH.en.terms, pl: PAGE_PATH.pl.terms, lt: PAGE_PATH.lt.terms };
const UPDATED = { nb: "11. desember 2026", en: "11 December 2026", pl: "11 grudnia 2026 r.", lt: "2026 m. gruodžio 11 d." };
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
  pl: {
    title: "Warunki korzystania z vegmcp",
    description: "Warunki korzystania z vegmcp: bezpłatnie, bez gwarancji, a dane drogowe mogą być spóźnione lub błędne.",
    h1: "Warunki korzystania",
    navShort: "Warunki",
    back: "Wróć na stronę główną",
    lead: `vegmcp jest bezpłatny i nie wymaga konta. Dane drogowe mogą być spóźnione lub błędne, więc zawsze sprawdź Statens vegvesen przed wyjazdem. Ostatnia zmiana: ${UPDATED.pl}.`,
    sections: [
      {
        h: "Czym jest vegmcp",
        p: [
          `vegmcp to prywatny, otwarty projekt prowadzony przez Knuta Melværa. Daje asystentom takim jak Claude i ChatGPT oraz stronie [vegmcp.no](https://vegmcp.no/pl/) stan przełęczy górskich, tuneli i komunikatów drogowych w Norwegii. vegmcp nie jest tworzony, wspierany ani powiązany ze Statens vegvesen.`,
        ],
      },
      {
        h: "Dane drogowe",
        p: [
          "Dane pochodzą od Statens vegvesen i z innych otwartych źródeł i mogą być spóźnione, niepełne lub błędne. Część pochodzi z pilotażu i jest tak oznaczona. Używaj vegmcp do planowania, a nie jako jedynego źródła w czasie jazdy.",
          "Zawsze sprawdź [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk), znaki i szlabany przy drodze lub zadzwoń pod 175, zanim pojedziesz przez przełęcz górską lub tunel. Liczy się to, co jest na drodze.",
        ],
      },
      {
        h: "Korzystanie",
        p: [
          "Możesz korzystać z vegmcp bezpłatnie, także we własnych aplikacjach i asystentach. Korzystaj z umiarem: możemy ograniczyć lub zablokować ruch, który obciąża usługę lub źródła, z których czyta.",
          "Usługa może się zmienić, przestać działać lub zostać wyłączona bez uprzedzenia.",
        ],
      },
      {
        h: "Licencje",
        p: [
          "Dane drogowe należą do Statens vegvesen i są używane na [norweskiej licencji otwartych danych publicznych (NLOD)](https://data.norge.no/nlod/en/2.0). Pogoda pochodzi od [Norweskiego Instytutu Meteorologicznego](https://api.met.no/), a mapa z Kartverket, obie na licencji [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Jeśli przekazujesz dane dalej, obowiązują ich licencje.",
          `Kod jest otwarty na licencji MIT i jest [na GitHubie](${REPO}).`,
        ],
      },
      {
        h: "Brak gwarancji",
        p: [
          "vegmcp jest udostępniany w obecnej postaci, bez gwarancji, że jest poprawny, aktualny lub dostępny. W zakresie, na jaki pozwala prawo, nie odpowiadamy za straty ani szkody wynikające z korzystania z usługi lub polegania na niej.",
        ],
      },
      {
        h: "Prywatność",
        p: [
          "Co otrzymujemy, gdy korzystasz z vegmcp, i jak długo to przechowujemy, opisuje [strona o prywatności](https://vegmcp.no/pl/prywatnosc/).",
        ],
      },
      {
        h: "Zmiany i kontakt",
        p: [
          `Możemy zmienić te warunki. Data na górze pokazuje, kiedy zmieniły się ostatnio. Pytania kieruj do [zgłoszeń na GitHubie](${ISSUES}).`,
        ],
      },
    ],
  },
  lt: {
    title: "vegmcp naudojimo sąlygos",
    description: "vegmcp naudojimo sąlygos: nemokamai, be garantijų, o kelių duomenys gali vėluoti arba būti klaidingi.",
    h1: "Naudojimo sąlygos",
    navShort: "Sąlygos",
    back: "Grįžti į pradžios puslapį",
    lead: `vegmcp naudotis nemokama ir nereikia paskyros. Kelių duomenys gali vėluoti arba būti klaidingi, todėl prieš važiuodami visada pasitikrinkite Statens vegvesen. Paskutinį kartą keista ${UPDATED.lt}.`,
    sections: [
      {
        h: "Kas yra vegmcp",
        p: [
          `vegmcp yra privatus, atviras projektas, kurį valdo Knut Melvær. Jis asistentams, tokiems kaip Claude ir ChatGPT, bei svetainei [vegmcp.no](https://vegmcp.no/lt/) teikia Norvegijos kalnų perėjų, tunelių ir eismo pranešimų būklę. vegmcp nėra sukurtas, remiamas ar susijęs su Statens vegvesen.`,
        ],
      },
      {
        h: "Kelių duomenys",
        p: [
          "Duomenys gaunami iš Statens vegvesen ir kitų atvirų šaltinių ir gali vėluoti, būti neišsamūs arba klaidingi. Dalis jų gaunama iš bandomojo projekto ir taip pažymėta. Naudokite vegmcp planuodami, o ne kaip vienintelį šaltinį vairuodami.",
          "Prieš važiuodami per kalnų perėją ar tunelį visada pasitikrinkite [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk), ženklus ir užtvarus prie kelio arba skambinkite 175. Svarbu tai, kas yra kelyje.",
        ],
      },
      {
        h: "Naudojimas",
        p: [
          "vegmcp galite naudotis nemokamai, taip pat savo programėlėse ir asistentuose. Naudokitės saikingai: galime apriboti arba užblokuoti srautą, kuris apkrauna paslaugą ar šaltinius, iš kurių ji skaito.",
          "Paslauga gali pasikeisti, nustoti veikti arba būti išjungta be įspėjimo.",
        ],
      },
      {
        h: "Licencijos",
        p: [
          "Kelių duomenys priklauso Statens vegvesen ir naudojami pagal [Norvegijos atvirųjų valdžios duomenų licenciją (NLOD)](https://data.norge.no/nlod/en/2.0). Orai gaunami iš [Norvegijos meteorologijos instituto](https://api.met.no/), o žemėlapis iš Kartverket, abu pagal [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Jei duomenis perduodate toliau, galioja jų licencijos.",
          `Kodas atviras pagal MIT licenciją ir yra [GitHub](${REPO}).`,
        ],
      },
      {
        h: "Jokių garantijų",
        p: [
          "vegmcp teikiamas toks, koks yra, be garantijų, kad jis teisingas, naujausias ar pasiekiamas. Kiek leidžia įstatymai, neatsakome už nuostolius ar žalą, kilusius naudojantis paslauga ar ja pasikliaujant.",
        ],
      },
      {
        h: "Privatumas",
        p: [
          "Ką gauname, kai naudojatės vegmcp, ir kiek laiko tai saugome, rašoma [privatumo puslapyje](https://vegmcp.no/lt/privatumas/).",
        ],
      },
      {
        h: "Pakeitimai ir kontaktai",
        p: [
          `Šias sąlygas galime keisti. Data viršuje rodo, kada jos buvo pakeistos paskutinį kartą. Klausimus rašykite [GitHub pranešimuose](${ISSUES}).`,
        ],
      },
    ],
  },
};
