// The 404 page's words (pages/404.astro), in every language of the site.
import type { Lang } from "./langs";

export type NotFoundCopy = {
  title: string;
  h1: string;
  lead: string;
  findH: string;
  findLead: string;
  useLocation: string;
  locationNote: string;
  sample: string;
  allPasses: string;
  allTunnels: string;
  home: string;
  install: string;
};

export const notFound: Record<Lang, NotFoundCopy> = {
  nb: {
    title: "Fant ikke siden",
    h1: "Her slutter veien",
    lead: "Denne siden finnes ikke. Kanskje den er flyttet, eller så er det en skrivefeil i adressen. Snu her, så finner vi en annen vei over fjellet.",
    findH: "Finn fjelloverganger nær deg",
    findLead: "Trykk på knappen, så sorterer vi overgangene etter avstand fra der du er.",
    useLocation: "Bruk posisjonen min",
    locationNote: "Nettleseren spør først. Posisjonen rundes av og blir bare i denne nettleseren.",
    sample: "Uten posisjon viser vi et utvalg.",
    allPasses: "Alle fjelloverganger",
    allTunnels: "Alle tunneler",
    home: "Til forsiden",
    install: "Koble vegmcp til assistenten din",
  },
  en: {
    title: "Page not found",
    h1: "The road ends here",
    lead: "This page doesn't exist. It may have moved, or the address has a typo. Turn around here and we'll find you another way over the mountains.",
    findH: "Find mountain passes near you",
    findLead: "Tap the button and we'll sort the passes by distance from where you are.",
    useLocation: "Use my location",
    locationNote: "Your browser asks first. The position is rounded and stays in this browser.",
    sample: "Without your location, here is a selection.",
    allPasses: "All mountain passes",
    allTunnels: "All tunnels",
    home: "Go to the front page",
    install: "Connect vegmcp to your assistant",
  },
  pl: {
    title: "Nie znaleziono strony",
    h1: "Tu kończy się droga",
    lead: "Ta strona nie istnieje. Mogła zostać przeniesiona albo w adresie jest literówka. Zawróć tutaj, a znajdziemy inną drogę przez góry.",
    findH: "Znajdź przełęcze w pobliżu",
    findLead: "Naciśnij przycisk, a posortujemy przełęcze według odległości od miejsca, w którym jesteś.",
    useLocation: "Użyj mojej lokalizacji",
    locationNote: "Przeglądarka najpierw zapyta. Pozycja jest zaokrąglana i zostaje tylko w tej przeglądarce.",
    sample: "Bez twojej lokalizacji pokazujemy kilka przełęczy.",
    allPasses: "Wszystkie przełęcze",
    allTunnels: "Wszystkie tunele",
    home: "Strona główna",
    install: "Podłącz vegmcp do swojego asystenta",
  },
  lt: {
    title: "Puslapis nerastas",
    h1: "Čia kelias baigiasi",
    lead: "Šio puslapio nėra. Galbūt jis perkeltas arba adrese yra klaida. Apsisukite čia, ir surasime kitą kelią per kalnus.",
    findH: "Raskite netoliese esančias perėjas",
    findLead: "Paspauskite mygtuką ir surikiuosime perėjas pagal atstumą nuo jūsų vietos.",
    useLocation: "Naudoti mano buvimo vietą",
    locationNote: "Naršyklė pirmiausia paklaus. Vieta suapvalinama ir lieka tik šioje naršyklėje.",
    sample: "Be jūsų buvimo vietos rodome kelias perėjas.",
    allPasses: "Visos kalnų perėjos",
    allTunnels: "Visi tuneliai",
    home: "Į pradžios puslapį",
    install: "Prijunkite vegmcp prie savo asistento",
  },
};

/** The site's language for a path that matched no page: its prefix, or Norwegian. */
export function langOfPath(path: string): Lang {
  const m = /^\/(en|pl|lt)(\/|$)/.exec(path);
  return (m?.[1] as Lang | undefined) ?? "nb";
}
