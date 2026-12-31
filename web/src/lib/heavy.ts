// The heavy vehicles section on a pass page: the same heavy_vehicles tool an assistant calls
// (lib/live.ts), so the page and the assistants show the same road data.
import type { Lang } from "../content/langs";
import { callTool } from "./live";
import type { HeavyFacts } from "../../../agent/lib/nvdb";

export interface PassHeavy {
  /** DATEX's status for heavy vehicles, when it differs from the pass's own. */
  status?: string;
  road: HeavyFacts | null;
  northern: boolean;
}

const TIMEOUT_MS = 4000;

/** The section's data out of a heavy_vehicles answer. Null if it has no pass. */
export function heavyFrom(data: unknown): PassHeavy | null {
  const d = data as { pass?: { heavyVehicles?: string }; roadData?: HeavyFacts; northernTreadPeriod?: unknown } | null;
  if (!d?.pass) return null;
  return { ...(d.pass.heavyVehicles ? { status: d.pass.heavyVehicles } : {}), road: d.roadData ?? null, northern: !!d.northernTreadPeriod };
}

export async function loadHeavy(name: string, lang: Lang, timeoutMs = TIMEOUT_MS): Promise<PassHeavy | null> {
  return heavyFrom(await callTool("heavy_vehicles", { pass: name, language: lang }, timeoutMs));
}

// Made-up road data for the layout check (VEGMCP_WEB_FIXTURES=1 and no DATABASE_URL), with a long
// tunnel name and a winter class, so the section is checked at its widest.
const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL && process.env.VEGMCP_REVIEW_LIVE !== "1"; // REVIEW BRANCH ONLY

export function fixtureHeavy(): PassHeavy {
  return {
    status: "Kolonnekjøring",
    road: {
      road: "E134",
      maxTonnes: 50,
      maxLengthM: 19.5,
      lowestHeightM: 4.2,
      classes: [{ class: "Bk10 - 50 tonn", maxTonnes: 50, maxLengthM: 19.5, winterClass: "BkT8 - 40 tonn", winterFrom: "2026-11-01", winterTo: "2027-04-30", stretch: "Røldal x Fv520 - Vestfold og Telemark gr. Austmannalitunnelen" }],
      heights: [{ metres: 4.2, name: "Svandalsflona vegoverbygg", type: "Tunnel" }],
      counties: [46],
      fetchedAt: new Date().toISOString(),
    },
    northern: false,
  };
}

export async function heavyFor(name: string, lang: Lang): Promise<PassHeavy | null> {
  return FIXTURES ? fixtureHeavy() : loadHeavy(name, lang);
}
