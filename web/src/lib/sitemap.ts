// The sitemap's XML (pages/sitemap.xml.ts): every public page, each with its address in every
// language it has. Kept apart from the route so tests can build it from made-up rows.
import { LANGS, PAGE_PATH, type Lang, type PageKey } from "../content/langs";
import { TRUCK_PATH } from "../content/trucks";
import { WINTER_PATH } from "../content/winter";
import { ROUTES, ROUTE_LANGS, ROUTE_PATH } from "../content/routes";
import type { Kind } from "./roads";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** One page in several languages: a <url> for each language, each naming all of them. */
export function urlSet(site: string, paths: Partial<Record<Lang, string>>): string {
  const langs = LANGS.filter((l) => paths[l]);
  const href = (l: Lang) => esc(new URL(paths[l]!, site).toString());
  const alternates = langs.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${href(l)}" />`);
  const fallback = paths.nb ? [`    <xhtml:link rel="alternate" hreflang="x-default" href="${href("nb")}" />`] : [];
  return langs.map((l) => ["  <url>", `    <loc>${href(l)}</loc>`, ...alternates, ...fallback, "  </url>"].join("\n")).join("\n");
}

const FIXED: PageKey[] = ["home", "about", "privacy", "terms", "pass", "tunnel"];

export function sitemap(site: string, items: Record<Kind, { slug: string }[]>): string {
  const pages: Partial<Record<Lang, string>>[] = [
    ...FIXED.map((key) => Object.fromEntries(LANGS.map((l) => [l, PAGE_PATH[l][key]]))),
    Object.fromEntries(LANGS.map((l) => [l, TRUCK_PATH[l]])),
    Object.fromEntries(LANGS.map((l) => [l, WINTER_PATH[l]])),
    ...ROUTES.map((r) => Object.fromEntries(ROUTE_LANGS.map((l) => [l, `${ROUTE_PATH[l]}${r.slug}`]))),
    ...(["pass", "tunnel"] as Kind[]).flatMap((kind) =>
      items[kind].map((i) => Object.fromEntries(LANGS.map((l) => [l, `${PAGE_PATH[l][kind]}${i.slug}`]))),
    ),
  ];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...pages.map((p) => urlSet(site, p)),
    "</urlset>",
    "",
  ].join("\n");
}

