// The site map in every page's footer (components/SiteFooter.astro): a few of the most-searched
// passes and tunnels, the route pages, where the data comes from and under which licence, and the
// pages about the site. Each road group ends with a link to the full list, so the footer stays
// short and the list pages carry the rest. sitemap.xml (pages/sitemap.xml.ts) lists every page.
//
// The slugs must be ones the history log has (slugify of Statens vegvesen's name, lib/slug.ts);
// test/footer.test.ts checks them against the names here. Picked by search volume in Norway,
// Dec 2025 to Nov 2026 (keyword research on the vegmcp upgrade plan).

import type { Lang } from "./langs";

export interface FooterRoad { name: string; slug: string }

export const FOOTER_PASSES: FooterRoad[] = [
  { name: "Hardangervidda", slug: "hardangervidda" },
  { name: "Haukelifjell", slug: "haukelifjell" },
  { name: "Dovrefjell", slug: "dovrefjell" },
  { name: "Filefjell", slug: "filefjell" },
  { name: "Hemsedalsfjellet", slug: "hemsedalsfjellet" },
  { name: "Strynefjellet", slug: "strynefjellet" },
  { name: "Sognefjellet", slug: "sognefjellet" },
  { name: "Valdresflye", slug: "valdresflye" },
];

export const FOOTER_TUNNELS: FooterRoad[] = [
  { name: "Lærdalstunnelen", slug: "laerdalstunnelen" },
  { name: "Oslofjordtunnelen", slug: "oslofjordtunnelen" },
  { name: "Atlanterhavstunnelen", slug: "atlanterhavstunnelen" },
  { name: "Ryfylketunnelen", slug: "ryfylketunnelen" },
  { name: "Eiksundtunnelen", slug: "eiksundtunnelen" },
  { name: "Gudvangatunnelen", slug: "gudvangatunnelen" },
];

/** Where the data comes from, each with its own site and its licence. */
export const FOOTER_SOURCES: { name: string; href: string; licence: "NLOD" | "CC BY 4.0" }[] = [
  { name: "Statens vegvesen", href: "https://www.vegvesen.no/trafikk/", licence: "NLOD" },
  { name: "NVDB", href: "https://nvdb.no/", licence: "NLOD" },
  { name: "MET Norway", href: "https://www.met.no/", licence: "CC BY 4.0" },
  { name: "NOBIL", href: "https://info.nobil.no/api", licence: "CC BY 4.0" },
];

/** The licence text, in Norwegian for the Norwegian pages and in English for the rest. */
export const licenceHref = (licence: "NLOD" | "CC BY 4.0", lang: Lang) =>
  licence === "NLOD" ? `https://data.norge.no/nlod/${lang === "nb" ? "no" : "en"}/2.0` : "https://creativecommons.org/licenses/by/4.0/";

export interface FooterCopy {
  /** The nav's name for screen readers. */
  label: string;
  passes: string;
  allPasses: string;
  tunnels: string;
  allTunnels: string;
  routes: string;
  /** After a route link that only exists in English (Polish and Lithuanian). */
  inEnglish: string;
  sources: string;
  site: string;
}

export const footer: Record<Lang, FooterCopy> = {
  nb: {
    label: "Sidekart",
    passes: "Fjelloverganger",
    allPasses: "Alle fjelloverganger",
    tunnels: "Tunneler",
    allTunnels: "Alle tunneler",
    routes: "Ruter",
    inEnglish: "",
    sources: "Kilder og lisenser",
    site: "Om nettstedet",
  },
  en: {
    label: "Site map",
    passes: "Mountain passes",
    allPasses: "All mountain passes",
    tunnels: "Tunnels",
    allTunnels: "All tunnels",
    routes: "Routes",
    inEnglish: "",
    sources: "Sources and licences",
    site: "About the site",
  },
  pl: {
    label: "Mapa strony",
    passes: "Przełęcze",
    allPasses: "Wszystkie przełęcze",
    tunnels: "Tunele",
    allTunnels: "Wszystkie tunele",
    routes: "Trasy",
    inEnglish: "(po angielsku)",
    sources: "Źródła i licencje",
    site: "O stronie",
  },
  lt: {
    label: "Svetainės žemėlapis",
    passes: "Kalnų perėjos",
    allPasses: "Visos kalnų perėjos",
    tunnels: "Tuneliai",
    allTunnels: "Visi tuneliai",
    routes: "Maršrutai",
    inEnglish: "(anglų kalba)",
    sources: "Šaltiniai ir licencijos",
    site: "Apie svetainę",
  },
};
