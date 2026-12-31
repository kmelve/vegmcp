// The heavy vehicles section on a pass page: the same heavy_vehicles tool an assistant calls
// (lib/live.ts), so the page and the assistants show the same road data.
import type { Lang } from "../content/langs";
import { keepPart, lastPart } from "../../../agent/lib/last-good";
import { slugify } from "./slug";
import { callToolPatiently } from "./live";
import type { HeavyFacts } from "../../../agent/lib/nvdb";

export interface PassHeavy {
  /** DATEX's status for heavy vehicles, when it differs from the pass's own. */
  status?: string;
  road: HeavyFacts | null;
  northern: boolean;
  /** Set when the live call failed and the road's limits are the last ones we fetched: when that was. */
  keptFrom?: string;
}

const TIMEOUT_MS = 4000;

/** The section's data out of a heavy_vehicles answer. Null if it has no pass. */
export function heavyFrom(data: unknown): PassHeavy | null {
  const d = data as { pass?: { heavyVehicles?: string }; roadData?: HeavyFacts; northernTreadPeriod?: unknown } | null;
  if (!d?.pass) return null;
  return { ...(d.pass.heavyVehicles ? { status: d.pass.heavyVehicles } : {}), road: d.roadData ?? null, northern: !!d.northernTreadPeriod };
}

export async function loadHeavy(name: string, lang: Lang, timeoutMs = TIMEOUT_MS): Promise<PassHeavy | null> {
  const id = slugify(name);
  let read: ReturnType<typeof lastPart<Pick<PassHeavy, "road" | "northern">>> | undefined;
  const last = () => (read ??= lastPart<Pick<PassHeavy, "road" | "northern">>("heavy", id));
  const live = heavyFrom(await callToolPatiently("heavy_vehicles", { pass: name, language: lang }, timeoutMs, async () => !!(await last())));
  if (live?.road) {
    // The road's limits only: the status for heavy vehicles is for now, so an old one is never shown.
    keepPart("heavy", id, { road: live.road, northern: live.northern });
    return live;
  }
  const kept = await last();
  if (!kept?.data.road || !Array.isArray(kept.data.road.classes) || !Array.isArray(kept.data.road.heights)) return live;
  return { ...(live?.status ? { status: live.status } : {}), road: kept.data.road, northern: !!kept.data.northern, keptFrom: new Date(kept.fetchedAt).toISOString() };
}

// Made-up road data for the layout check (VEGMCP_WEB_FIXTURES=1 and no DATABASE_URL), with a long
// tunnel name and a winter class, so the section is checked at its widest.
const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL;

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
  // With fixtures, Valdresflye shows road facts from an earlier fetch, so the layout check covers that line.
  if (FIXTURES) return { ...fixtureHeavy(), ...(/valdresfly/i.test(name) ? { keptFrom: new Date(Date.now() - 9 * 86_400_000).toISOString() } : {}) };
  return loadHeavy(name, lang);
}
