// The fast chargers section on pass pages (layouts/Road.astro), in Norwegian, English, Polish and
// Lithuanian. The data is NOBIL's (agent/lib/nobil.ts), under CC BY 4.0. Polish and Lithuanian are
// translated from Norwegian with AI, like the rest of those pages.
import { LOCALE, type Lang } from "./langs";

const num = (n: number, lang: Lang) => n.toLocaleString(LOCALE[lang], { maximumFractionDigits: 1 });
type Row = { maxKw: number; fastPoints: number; km: number };

export const passChargers: Record<Lang, {
  h: string;
  lead: (km: number, from: "ends" | "middle") => string;
  row: (c: Row) => string;
  open24h: string;
  none: string;
  source: string;
  credit: string;
}> = {
  nb: {
    h: "Hurtigladere nær fjellet",
    lead: (km, from) => `Offentlige ladestasjoner med minst 50 kW innen ${km} km fra ${from === "ends" ? "hver ende av fjellovergangen" : "midten av fjellovergangen"}, nærmest først. Avstanden er i luftlinje, ikke langs vegen.`,
    row: (c) => `opptil ${c.maxKw} kW, ${c.fastPoints} ${c.fastPoints === 1 ? "hurtigpunkt" : "hurtigpunkter"}, ${num(c.km, "nb")} km unna`,
    open24h: "døgnåpen",
    none: "Ingen offentlige hurtigladere i nærheten ifølge NOBIL.",
    source: "Kilde: [NOBIL](https://info.nobil.no/api) fra Enova, CC BY 4.0. Sjekk at laderen virker før du regner med den.",
    credit: "Ladestasjoner: NOBIL fra Enova, CC BY 4.0.",
  },
  en: {
    h: "Fast chargers near the pass",
    lead: (km, from) => `Public charging stations with at least 50 kW within ${km} km of ${from === "ends" ? "either end of the pass" : "the middle of the pass"}, nearest first. Distances are in a straight line, not along the road.`,
    row: (c) => `up to ${c.maxKw} kW, ${c.fastPoints} fast ${c.fastPoints === 1 ? "point" : "points"}, ${num(c.km, "en")} km away`,
    open24h: "open 24 hours",
    none: "No public fast chargers nearby, according to NOBIL.",
    source: "Source: [NOBIL](https://info.nobil.no/api) by Enova, CC BY 4.0. Check that a charger works before you count on it.",
    credit: "Charging stations: NOBIL by Enova, CC BY 4.0.",
  },
  pl: {
    h: "Szybkie ładowarki w pobliżu przełęczy",
    lead: (km, from) => `Publiczne stacje ładowania o mocy co najmniej 50 kW w promieniu ${km} km od ${from === "ends" ? "każdego z końców przełęczy" : "środka przełęczy"}, od najbliższej. Odległość w linii prostej, nie wzdłuż drogi.`,
    row: (c) => `do ${c.maxKw} kW, szybkie punkty: ${c.fastPoints}, ${num(c.km, "pl")} km stąd`,
    open24h: "czynna całą dobę",
    none: "Według NOBIL w pobliżu nie ma publicznych szybkich ładowarek.",
    source: "Źródło: [NOBIL](https://info.nobil.no/api) od Enova, CC BY 4.0. Sprawdź, czy ładowarka działa, zanim na nią liczysz.",
    credit: "Stacje ładowania: NOBIL od Enova, CC BY 4.0.",
  },
  lt: {
    h: "Greitieji įkrovikliai prie perėjos",
    lead: (km, from) => `Viešos įkrovimo stotys, kurių galia ne mažesnė kaip 50 kW, iki ${km} km nuo ${from === "ends" ? "kurio nors perėjos galo" : "perėjos vidurio"}, artimiausios pirmos. Atstumas tiesia linija, ne keliu.`,
    row: (c) => `iki ${c.maxKw} kW, greitųjų taškų: ${c.fastPoints}, už ${num(c.km, "lt")} km`,
    open24h: "veikia visą parą",
    none: "Pasak NOBIL, netoliese viešų greitųjų įkroviklių nėra.",
    source: "Šaltinis: [NOBIL](https://info.nobil.no/api) iš Enova, CC BY 4.0. Prieš pasikliaudami įkrovikliu, patikrinkite, ar jis veikia.",
    credit: "Įkrovimo stotys: NOBIL iš Enova, CC BY 4.0.",
  },
};
