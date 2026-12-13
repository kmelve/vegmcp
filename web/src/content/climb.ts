// The climb and bends section on pass pages (layouts/Road.astro), in Norwegian and English.
import type { Side } from "../../../agent/lib/profile";

const nbNum = (n: number) => String(n).replace(".", ",");
const enNum = (n: number) => String(n);

export const passClimb = {
  nb: {
    h: "Stigning og svinger",
    lead: "Målt på vegens egen linje med høyder i NVDB, mellom endene av Statens vegvesens strekning for fjellovergangen.",
    side: { north: "nord", south: "sør", east: "øst", west: "vest" } as Record<Side, string>,
    from: (s: string) => `Fra ${s}`,
    profileLabel: (name: string) => `Høydeprofil for ${name}`,
    stretched: "Høyden er strukket for å synes. Den oransje biten er den bratteste halvkilometeren fra hver side.",
    top: (m: number) => `${m} moh.`,
    climb: (m: number, km: number) => (m < 20 ? "Nesten flatt til toppen." : `${m} m opp på ${nbNum(km)} km`),
    average: (pct: number) => `i snitt ${nbNum(pct)} %`,
    steepest: (pct: number, km: number) => `brattest ${nbNum(pct)} % over 500 m, ${nbNum(km)} km inn`,
    highest: "Høyeste punkt",
    lowest: "Laveste punkt",
    planLabel: (name: string) => `Vegen over ${name} sett ovenfra, med hårnålssvingene merket`,
    planCaption: (len: number, straight: number, ratio: number) =>
      `Vegen er ${nbNum(len)} km. I rett linje er det ${nbNum(straight)} km mellom endene, så vegen er ${nbNum(ratio)} ganger så lang.`,
    bends: (n: number, circles: number) =>
      `${n === 0 ? "Ingen hårnålssvinger" : n === 1 ? "1 hårnålssving" : `${n} hårnålssvinger`}, og alt i alt snur vegen ${nbNum(circles)} hele runder.`,
    straightBar: (km: number) => `Rett linje: ${nbNum(km)} km`,
    roadBar: (km: number) => `Vegen: ${nbNum(km)} km`,
    north: "N",
    gentler: (name: string, road: string, pct: number, pins: number) =>
      `Slakere for samme tur: ${name} (${road}), brattest ${nbNum(pct)} % over 500 m, ${pins === 1 ? "1 hårnålssving" : `${pins} hårnålssvinger`}.`,
    source:
      "Kilde: vegnettet i [NVDB](https://nvdb.no/), Statens vegvesens vegdatabase (NLOD). Se vegen i [Vegkart](https://vegkart.atlas.vegvesen.no/). Stigningen er snitt over 500 m, så korte bakker kan være brattere. En hårnålssving er en sving på 150 grader eller mer innenfor 160 m.",
    credit: "Stigning og svinger: NVDB, Statens vegvesen (NLOD).",
  },
  en: {
    h: "Climb and bends",
    lead: "Measured on the road's own line with heights in NVDB, between the ends of Statens vegvesen's stretch for the pass.",
    side: { north: "north", south: "south", east: "east", west: "west" } as Record<Side, string>,
    from: (s: string) => `From the ${s}`,
    profileLabel: (name: string) => `Altitude profile of ${name}`,
    stretched: "Heights are stretched to show. The orange piece is the steepest half kilometre from each side.",
    top: (m: number) => `${m} m`,
    climb: (m: number, km: number) => (m < 20 ? "Nearly flat to the top." : `${m} m up over ${enNum(km)} km`),
    average: (pct: number) => `${enNum(pct)} % on average`,
    steepest: (pct: number, km: number) => `steepest ${enNum(pct)} % over 500 m, ${enNum(km)} km in`,
    highest: "Highest point",
    lowest: "Lowest point",
    planLabel: (name: string) => `The road over ${name} seen from above, with the hairpin bends marked`,
    planCaption: (len: number, straight: number, ratio: number) =>
      `The road is ${enNum(len)} km. In a straight line the ends are ${enNum(straight)} km apart, so the road is ${enNum(ratio)} times as long.`,
    bends: (n: number, circles: number) =>
      `${n === 0 ? "No hairpin bends" : n === 1 ? "1 hairpin bend" : `${n} hairpin bends`}, and in all the road turns through ${enNum(circles)} full circles.`,
    straightBar: (km: number) => `Straight line: ${enNum(km)} km`,
    roadBar: (km: number) => `The road: ${enNum(km)} km`,
    north: "N",
    gentler: (name: string, road: string, pct: number, pins: number) =>
      `Gentler for the same trip: ${name} (${road}), steepest ${enNum(pct)} % over 500 m, ${pins === 1 ? "1 hairpin bend" : `${pins} hairpin bends`}.`,
    source:
      "Source: the road network in [NVDB](https://nvdb.no/), Statens vegvesen's road database (NLOD). See the road in [Vegkart](https://vegkart.atlas.vegvesen.no/). Grades are averaged over 500 m, so short hills can be steeper. A hairpin is a bend of 150 degrees or more within 160 m.",
    credit: "Climb and bends: NVDB, Statens vegvesen (NLOD).",
  },
};
