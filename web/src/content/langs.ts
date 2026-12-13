// The site's languages and where each page lives in each of them. Norwegian is the original;
// the English, Polish and Lithuanian pages are translated from it with AI, and each says so
// (components/Translated.astro). Statens vegvesen's messages stay in Norwegian everywhere:
// their terms say not to translate them.

export type Lang = "nb" | "en" | "pl" | "lt";
export const LANGS: Lang[] = ["nb", "en", "pl", "lt"];
/** Each language in its own words, for the language menu. */
export const LANG_NAME: Record<Lang, string> = { nb: "Norsk", en: "English", pl: "Polski", lt: "Lietuvių" };
/** The short code the header shows on phones. */
export const LANG_CODE: Record<Lang, string> = { nb: "NO", en: "EN", pl: "PL", lt: "LT" };
/** Locales for dates, times and numbers. */
export const LOCALE: Record<Lang, string> = { nb: "nb-NO", en: "en-GB", pl: "pl-PL", lt: "lt-LT" };
/** Open Graph's form of the locale. */
export const OG_LOCALE: Record<Lang, string> = { nb: "nb_NO", en: "en_GB", pl: "pl_PL", lt: "lt_LT" };

export type PageKey = "home" | "about" | "privacy" | "terms" | "pass" | "tunnel";
export const PAGE_PATH: Record<Lang, Record<PageKey, string>> = {
  nb: { home: "/", about: "/om/", privacy: "/personvern/", terms: "/vilkar/", pass: "/fjell/", tunnel: "/tunnel/" },
  en: { home: "/en/", about: "/en/about/", privacy: "/en/privacy/", terms: "/en/terms/", pass: "/en/pass/", tunnel: "/en/tunnel/" },
  pl: { home: "/pl/", about: "/pl/o-projekcie/", privacy: "/pl/prywatnosc/", terms: "/pl/warunki/", pass: "/pl/przelecze/", tunnel: "/pl/tunele/" },
  lt: { home: "/lt/", about: "/lt/apie/", privacy: "/lt/privatumas/", terms: "/lt/salygos/", pass: "/lt/perejos/", tunnel: "/lt/tuneliai/" },
};

/** The same page in every language, for the language menu and hreflang links. */
export const alternates = (path: (l: Lang) => string): Record<Lang, string> =>
  Object.fromEntries(LANGS.map((l) => [l, path(l)])) as Record<Lang, string>;

/** A number written the local way: a decimal comma in all but English. */
export const decimal = (n: number, lang: Lang) => n.toLocaleString(LOCALE[lang], { maximumFractionDigits: 1 });

/** The language menu's name, read out by screen readers. */
export const LANG_LABEL: Record<Lang, string> = { nb: "Språk", en: "Language", pl: "Język", lt: "Kalba" };

/** The note on every page that isn't the Norwegian original: the words before the link, the link's words and the rest. */
export const TRANSLATED: Record<Exclude<Lang, "nb">, { before: string; link: string; after: string; binding: string }> = {
  en: {
    before: "This page is translated from Norwegian with AI. Use your own judgement, and check the ",
    link: "Norwegian original",
    after: " if something seems unclear.",
    binding: "If the two versions differ, the Norwegian one applies.",
  },
  pl: {
    before: "Ta strona została przetłumaczona z norweskiego przy pomocy AI. Kieruj się własnym osądem, a jeśli coś wydaje się niejasne, sprawdź ",
    link: "norweski oryginał",
    after: ".",
    binding: "Jeśli wersje się różnią, obowiązuje wersja norweska.",
  },
  lt: {
    before: "Šis puslapis išverstas iš norvegų kalbos naudojant DI. Vadovaukitės savo nuovoka, o jei kas nors atrodo neaišku, pasitikrinkite ",
    link: "originalą norvegų kalba",
    after: ".",
    binding: "Jei versijos skiriasi, galioja norvegiška versija.",
  },
};
