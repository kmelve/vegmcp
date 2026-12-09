import type { LatLon } from "./geo";

export interface MountainPass {
  id: string;
  name: string;
  road: string; // normalised, e.g. "Rv7"
  /** Words that show up in Vegvesen's location text for this stretch. */
  keywords: string[];
  /** Rough midpoint of the exposed stretch. Approximate; used with radiusKm. */
  point: LatLon;
  radiusKm: number;
  /** Closed for the whole winter season (not a weather closure). */
  winterClosedSeasonally?: boolean;
  region: string;
}

// Curated starter list. Coordinates are approximate midpoints and should be
// checked against NVDB before launch. Keywords matter more than coordinates.
// Road numbers checked against vegvesen.no/trafikk's pass list on Dec 9, 2026
// (Aurlandsfjellet Fv5627, Gaularfjellet Fv613, Imingfjell Fv2814 after the 2020 renumbering).
export const PASSES: MountainPass[] = [
  { id: "haukelifjell", name: "Haukelifjell", road: "E134", keywords: ["haukelifjell", "haukeliseter", "dyrskar"], point: { lat: 59.81, lon: 7.2 }, radiusKm: 25, region: "Vestfold og Telemark / Vestland" },
  { id: "hardangervidda", name: "Hardangervidda", road: "Rv7", keywords: ["hardangervidda", "haugastøl", "dyranut", "halne", "vøringsfossen", "eidfjord"], point: { lat: 60.42, lon: 7.6 }, radiusKm: 35, region: "Buskerud / Vestland" },
  { id: "hemsedalsfjellet", name: "Hemsedalsfjellet", road: "Rv52", keywords: ["hemsedalsfjellet", "breistølen", "borlaug"], point: { lat: 61.0, lon: 8.45 }, radiusKm: 20, region: "Buskerud / Vestland" },
  { id: "filefjell", name: "Filefjell", road: "E16", keywords: ["filefjell", "smeddalen", "nystova", "maristova"], point: { lat: 61.17, lon: 8.22 }, radiusKm: 20, region: "Innlandet / Vestland" },
  { id: "valdresflya", name: "Valdresflya", road: "Fv51", keywords: ["valdresflya", "valdresflye", "bygdin", "besstrond"], point: { lat: 61.38, lon: 8.83 }, radiusKm: 20, winterClosedSeasonally: true, region: "Innlandet" },
  { id: "sognefjellet", name: "Sognefjellet", road: "Fv55", keywords: ["sognefjell", "turtagrø", "krossbu", "bøverdalen"], point: { lat: 61.56, lon: 7.99 }, radiusKm: 25, winterClosedSeasonally: true, region: "Innlandet / Vestland" },
  { id: "tyin-ardal", name: "Tyin–Årdal", road: "Fv53", keywords: ["tyin", "eidsbugarden", "øvre årdal"], point: { lat: 61.22, lon: 8.05 }, radiusKm: 20, region: "Vestland" },
  { id: "aurlandsfjellet", name: "Aurlandsfjellet (Snøvegen)", road: "Fv5627", keywords: ["aurlandsfjellet", "snøvegen", "stegastein"], point: { lat: 60.88, lon: 7.25 }, radiusKm: 15, winterClosedSeasonally: true, region: "Vestland" },
  { id: "vikafjellet", name: "Vikafjellet", road: "Rv13", keywords: ["vikafjell", "vikafjellet", "myrkdalen"], point: { lat: 60.93, lon: 6.55 }, radiusKm: 15, region: "Vestland" },
  { id: "gaularfjellet", name: "Gaularfjellet", road: "Fv613", keywords: ["gaularfjell", "gaularfjellet"], point: { lat: 61.37, lon: 6.1 }, radiusKm: 15, region: "Vestland" },
  { id: "strynefjellet", name: "Strynefjellet", road: "Rv15", keywords: ["strynefjell", "strynefjellet", "grotli", "videseter"], point: { lat: 61.97, lon: 7.4 }, radiusKm: 25, region: "Innlandet / Vestland" },
  { id: "dovrefjell", name: "Dovrefjell", road: "E6", keywords: ["dovrefjell", "hjerkinn", "kongsvoll", "fokstugu"], point: { lat: 62.27, lon: 9.57 }, radiusKm: 25, region: "Innlandet / Trøndelag" },
  { id: "saltfjellet", name: "Saltfjellet", road: "E6", keywords: ["saltfjell", "saltfjellet", "polarsirkel"], point: { lat: 66.55, lon: 15.32 }, radiusKm: 30, region: "Nordland" },
  { id: "bjornfjell", name: "Bjørnfjell", road: "E10", keywords: ["bjørnfjell", "riksgrensen", "katterat"], point: { lat: 68.43, lon: 18.1 }, radiusKm: 20, region: "Nordland" },
  { id: "kvaenangsfjellet", name: "Kvænangsfjellet", road: "E6", keywords: ["kvænangsfjell", "kvænangsfjellet"], point: { lat: 69.95, lon: 21.45 }, radiusKm: 20, region: "Troms" },
  { id: "imingfjell", name: "Imingfjell", road: "Fv2814", keywords: ["imingfjell"], point: { lat: 60.18, lon: 8.6 }, radiusKm: 15, winterClosedSeasonally: true, region: "Buskerud" },
];

export function findPass(query: string): MountainPass | undefined {
  const q = query.trim().toLowerCase();
  return (
    PASSES.find((p) => p.id === q || p.name.toLowerCase() === q) ??
    PASSES.find((p) => p.name.toLowerCase().includes(q) || p.keywords.some((k) => k.includes(q) || q.includes(k)))
  );
}
