// What Statens vegvesen's road database (NVDB) says about the road over a pass, for heavy vehicles:
// the road use class (bruksklasse: highest total weight) and the longest vehicle combination
// allowed, and the height limits (tunnels, bridges) on the stretch.
//
// NVDB API Les v4 (https://nvdb-docs.atlas.vegvesen.no/nvdbapil/v4/introduksjon/Oversikt/) is open:
// no login, but every request must send an X-Client header naming the app. The data is under NLOD,
// and NVDB asks us to credit Statens vegvesen. It can hold errors: the road lists (veglister) are the
// regulation and always come first, so every answer links to them.
//
// Object types: 904 "Bruksklasse, normaltransport" and 591 "Høydebegrensning".

import type { LatLon } from "./geo";

const BASE = process.env.NVDB_API_URL ?? "https://nvdbapiles.atlas.vegvesen.no";
export const NVDB_CLIENT = "vegmcp (+https://vegmcp.no)";
export const NVDB_CREDIT = "Contains data under the Norwegian licence for Open Government data (NLOD) made available by Statens vegvesen (NVDB).";
/** The road lists, which are the regulation. NVDB's own objects point to this address. */
export const ROAD_LISTS_URL = "https://www.vegvesen.no/kjoretoy/yrkestransport/veglister-og-dispensasjoner/riks-fylkes-og-kommunale-veger/";
export const ROAD_LISTS_EN_URL = "https://www.vegvesen.no/en/vehicles/professional-transport/list-of-roads-and-dimensions/weights-dimensions-and-exempted-transport-on-national-roads--lists-of-roads/";
const TIMEOUT_MS = 6000;
const TTL_MS = 24 * 3_600_000;
const MAX_CACHE = 200;

export interface RoadClass {
  /** As NVDB writes it, e.g. "Bk10 - 50 tonn". */
  class: string;
  /** Highest total weight in tonnes, from the class or a special limit. */
  maxTonnes: number | null;
  /** Longest vehicle combination in metres. */
  maxLengthM: number | null;
  /** A lower class in winter, where NVDB has one, with its dates (yyyy-mm-dd). */
  winterClass?: string;
  winterFrom?: string;
  winterTo?: string;
  /** NVDB's description of the stretch, in Norwegian place names. */
  stretch?: string;
}

export interface HeightLimit {
  /** Signed height where there is a sign, else NVDB's calculated height. */
  metres: number;
  name?: string;
  /** "Tunnel", "Bru" and so on, in NVDB's Norwegian. */
  type?: string;
}

export interface HeavyFacts {
  road: string;
  /** The strictest values on the stretch, and every distinct class we found. */
  maxTonnes: number | null;
  maxLengthM: number | null;
  lowestHeightM: number | null;
  classes: RoadClass[];
  heights: HeightLimit[];
  /** County numbers NVDB gives for the stretch (Nordland 18, Troms 55, Finnmark 56 have earlier winter dates). */
  counties: number[];
  fetchedAt: string;
}

/** "Rv15" → "RV15", "E6" → "EV6", "Fv51" → "FV51". Null for anything else. */
export function roadRef(road: string): string | null {
  const m = road.trim().match(/^(Ev|E|Rv|Fv|Kv)\.?\s*(\d+)$/i);
  if (!m) return null;
  const cat = m[1].toUpperCase();
  return `${cat === "E" ? "EV" : cat}${m[2]}`;
}

/** A box around the pass: its points padded by about 1 km, or about 8 km around a single point. */
export function bboxOf(points: LatLon[]): [number, number, number, number] | null {
  const pts = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  if (!pts.length) return null;
  const lats = pts.map((p) => p.lat);
  const lons = pts.map((p) => p.lon);
  const [padLat, padLon] = pts.length > 1 ? [0.01, 0.02] : [0.07, 0.14];
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return [r(Math.min(...lons) - padLon), r(Math.min(...lats) - padLat), r(Math.max(...lons) + padLon), r(Math.max(...lats) + padLat)];
}

type Prop = { navn?: string; verdi?: unknown };
interface NvdbObject { id?: number; egenskaper?: Prop[]; lokasjon?: { fylker?: number[] } }
const props = (o: NvdbObject) => new Map((o.egenskaper ?? []).map((p) => [p.navn ?? "", p.verdi]));
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const tonnesOf = (cls: string | undefined) => num(cls?.match(/(\d+)\s*tonn/)?.[1]);

/** Road use classes out of a 904 answer, one per distinct class, length and stretch. */
export function parseRoadClasses(body: { objekter?: NvdbObject[] }): RoadClass[] {
  const out = new Map<string, RoadClass>();
  for (const o of body.objekter ?? []) {
    const p = props(o);
    const cls = str(p.get("Bruksklasse"));
    if (!cls) continue;
    const special = cls.startsWith("Spesiell");
    const maxTonnes = special ? num(p.get("Spesiell begrensning, totalvekt")) : tonnesOf(cls);
    const lengthRaw = str(p.get("Maks vogntoglengde"));
    const maxLengthM = lengthRaw?.startsWith("Spesiell") ? num(p.get("Spesiell begrensning, vogntoglengde")) : num(lengthRaw);
    const winterClass = str(p.get("Bruksklasse vinter"));
    const winterFrom = str(p.get("Vinterbruksklasse fra dato"));
    const winterTo = str(p.get("Vinterbruksklasse til dato"));
    const stretch = str(p.get("Strekningsbeskrivelse"));
    const row: RoadClass = {
      class: cls,
      maxTonnes,
      maxLengthM,
      ...(winterClass && winterClass !== cls ? { winterClass } : {}),
      ...(winterClass && winterFrom ? { winterFrom } : {}),
      ...(winterClass && winterTo ? { winterTo } : {}),
      ...(stretch ? { stretch } : {}),
    };
    out.set(`${cls}|${maxLengthM}|${winterClass}|${stretch}`, row);
  }
  return [...out.values()];
}

/** Height limits out of a 591 answer, lowest first, one per name. */
export function parseHeights(body: { objekter?: NvdbObject[] }): HeightLimit[] {
  const out = new Map<string, HeightLimit>();
  for (const o of body.objekter ?? []) {
    const p = props(o);
    const metres = num(p.get("Skilta høyde")) ?? num(p.get("Beregnet høyde"));
    if (metres == null) continue;
    const name = str(p.get("Navn"));
    const type = str(p.get("Type hinder"));
    const key = name ?? `${o.id}`;
    const prev = out.get(key);
    if (!prev || metres < prev.metres) out.set(key, { metres, ...(name ? { name } : {}), ...(type ? { type } : {}) });
  }
  return [...out.values()].sort((a, b) => a.metres - b.metres);
}

const counties = (...bodies: { objekter?: NvdbObject[] }[]) =>
  [...new Set(bodies.flatMap((b) => (b.objekter ?? []).flatMap((o) => o.lokasjon?.fylker ?? [])))].sort((a, b) => a - b);

/** The facts for one road and box, from two NVDB answers. */
export function heavyFactsFrom(road: string, classes: { objekter?: NvdbObject[] }, heights: { objekter?: NvdbObject[] }, at = new Date()): HeavyFacts {
  const cls = parseRoadClasses(classes);
  const hs = parseHeights(heights);
  const min = (ns: (number | null)[]) => {
    const vs = ns.filter((n): n is number => n != null);
    return vs.length ? Math.min(...vs) : null;
  };
  return {
    road,
    maxTonnes: min(cls.map((c) => c.maxTonnes)),
    maxLengthM: min(cls.map((c) => c.maxLengthM)),
    lowestHeightM: hs[0]?.metres ?? null,
    classes: cls,
    heights: hs,
    counties: counties(classes, heights),
    fetchedAt: at.toISOString(),
  };
}

export function nvdbUrl(type: 904 | 591, ref: string, bbox: [number, number, number, number]): string {
  const q = new URLSearchParams({ vegsystemreferanse: ref, kartutsnitt: bbox.join(","), srid: "4326", inkluder: "egenskaper,lokasjon", antall: "100" });
  return `${BASE}/vegobjekter/api/v4/vegobjekter/${type}?${q}`;
}

const cache = new Map<string, { at: number; facts: HeavyFacts }>();
export function resetNvdbCache() {
  cache.clear();
}

/** Road class and height limits for a road through the box around a pass. Null when NVDB doesn't answer in time. */
export async function loadHeavyFacts(road: string, points: LatLon[], fetcher: typeof fetch = fetch, now = Date.now()): Promise<HeavyFacts | null> {
  const ref = roadRef(road);
  const bbox = bboxOf(points);
  if (!ref || !bbox) return null;
  const key = `${ref}|${bbox.join(",")}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.facts;
  const get = async (type: 904 | 591) => {
    const r = await fetcher(nvdbUrl(type, ref, bbox), {
      headers: { "X-Client": NVDB_CLIENT, accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!r.ok) throw new Error(`NVDB ${type} answered HTTP ${r.status}`);
    return (await r.json()) as { objekter?: NvdbObject[] };
  };
  try {
    const [classes, heights] = await Promise.all([get(904), get(591)]);
    const facts = heavyFactsFrom(road, classes, heights, new Date(now));
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value as string);
    cache.set(key, { at: now, facts });
    return facts;
  } catch {
    return hit?.facts ?? null;
  }
}
