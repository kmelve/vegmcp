// The heavy vehicles section on a pass page: the same heavy_vehicles call an assistant makes,
// against this deployment's own /mcp, so the page and the assistants show the same road data.
import type { Lang } from "../content/langs";
import type { HeavyFacts } from "../../../agent/lib/nvdb";

export interface PassHeavy {
  /** DATEX's status for heavy vehicles, when it differs from the pass's own. */
  status?: string;
  road: HeavyFacts | null;
  northern: boolean;
}

const TIMEOUT_MS = 4000;

/** The section's data out of an MCP tools/call answer (JSON or a one-event stream). Null if it isn't one. */
export function parseHeavy(body: string): PassHeavy | null {
  try {
    const line = body.split("\n").find((l) => l.startsWith("data:"));
    const msg = JSON.parse(line ? line.slice(5) : body);
    const res = msg?.result;
    if (!res || res.isError) return null;
    const d = res.structuredContent;
    if (!d?.pass) return null;
    return { ...(d.pass.heavyVehicles ? { status: d.pass.heavyVehicles } : {}), road: d.roadData ?? null, northern: !!d.northernTreadPeriod };
  } catch {
    return null;
  }
}

export async function loadHeavy(origin: URL, name: string, lang: Lang, timeoutMs = TIMEOUT_MS): Promise<PassHeavy | null> {
  try {
    const r = await fetch(new URL("/mcp", origin), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "user-agent": "vegmcp-web (road page)" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "heavy_vehicles", arguments: { pass: name, language: lang } } }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return null;
    return parseHeavy(await r.text());
  } catch {
    return null;
  }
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

export async function heavyFor(origin: URL, name: string, lang: Lang): Promise<PassHeavy | null> {
  return FIXTURES ? fixtureHeavy() : loadHeavy(origin, name, lang);
}
