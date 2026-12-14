// The climb and bends section on a pass page: the same pass_profile call an assistant makes,
// against this deployment's own /mcp, plus the drawing maths for its two pictures.
import type { PassProfile } from "../../../agent/lib/profile";
import fixture from "./profile-fixture.json";

export interface Gentler {
  id: string;
  name: string;
  road: string;
  steepestPct: number;
  hairpins: number;
}

export interface PassClimb {
  profile: PassProfile;
  gentler?: Gentler;
}

const TIMEOUT_MS = 4000;

/** The section's data out of an MCP tools/call answer (JSON or a one-event stream). Null without a profile. */
export function parseClimb(body: string): PassClimb | null {
  try {
    const line = body.split("\n").find((l) => l.startsWith("data:"));
    const msg = JSON.parse(line ? line.slice(5) : body);
    const res = msg?.result;
    if (!res || res.isError) return null;
    const d = res.structuredContent;
    if (!d?.profile?.elevation?.length || !d.profile.shape?.length) return null;
    return { profile: d.profile, ...(d.gentler ? { gentler: d.gentler } : {}) };
  } catch {
    return null;
  }
}

export async function loadClimb(origin: URL, name: string, timeoutMs = TIMEOUT_MS): Promise<PassClimb | null> {
  try {
    const r = await fetch(new URL("/mcp", origin), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "user-agent": "vegmcp-web (road page)" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "pass_profile", arguments: { pass: name } } }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return null;
    return parseClimb(await r.text());
  } catch {
    return null;
  }
}

// A made-up pass for the layout check (VEGMCP_WEB_FIXTURES=1 and no DATABASE_URL): three hairpins
// and a gentler pass with a long name, so the section is checked at its widest.
const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL;

export function fixtureClimb(): PassClimb {
  return {
    profile: fixture as PassProfile,
    gentler: { id: "hemsedalsfjellet", name: "Hemsedalsfjellet", road: "Rv52", steepestPct: 6.5, hairpins: 0 },
  };
}

export async function climbFor(origin: URL, name: string): Promise<PassClimb | null> {
  return FIXTURES ? fixtureClimb() : loadClimb(origin, name);
}

// ---- drawing ----

// Shared with the chat view (ui/pass-profile), so the page and the chat draw the same pictures.
export { PROFILE_W, PROFILE_H, SHAPE_SIZE, sparkline, plan } from "../../../agent/lib/profile-draw";
