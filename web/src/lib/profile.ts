// The climb and bends section on a pass page: the same pass_profile tool an assistant calls
// (lib/live.ts), plus the drawing maths for its two pictures.
import type { PassProfile } from "../../../agent/lib/profile";
import { keepPart, lastPart } from "../../../agent/lib/last-good";
import { callToolPatiently } from "./live";
import { slugify } from "./slug";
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

/**
 * Why a pass page has no climb section, so it can say so rather than leave a silent gap:
 * the three reasons pass_profile gives (see ProfileGap in agent/lib/profile.ts), or "unavailable"
 * when the call failed or took too long.
 */
export type ClimbGap = "no-ends" | "no-road-line" | "not-measured" | "unavailable";
export type ClimbResult = PassClimb | { gap: ClimbGap };

const GAPS = new Set<ClimbGap>(["no-ends", "no-road-line", "not-measured"]);
const TIMEOUT_MS = 4000;

export const hasClimb = (c: ClimbResult | null | undefined): c is PassClimb => !!c && "profile" in c;

/** The section's data out of a pass_profile answer, or why there is none. */
export function climbFrom(data: unknown): ClimbResult {
  const d = data as { profile?: PassProfile; gentler?: Gentler; profileGap?: ClimbGap } | null;
  if (d?.profile?.elevation?.length && d.profile.shape?.length) return { profile: d.profile, ...(d.gentler ? { gentler: d.gentler } : {}) };
  return { gap: d?.profileGap && GAPS.has(d.profileGap) ? d.profileGap : "unavailable" };
}

/**
 * The climb, or the one we fetched last when the call is slow or fails. The road doesn't move, and
 * the tool itself answers from a measurement up to 30 days old, so the section reads the same.
 */
export async function loadClimb(name: string, timeoutMs = TIMEOUT_MS): Promise<ClimbResult> {
  const id = slugify(name);
  let read: ReturnType<typeof lastPart<PassClimb>> | undefined;
  const last = () => (read ??= lastPart<PassClimb>("climb", id));
  const live = climbFrom(await callToolPatiently("pass_profile", { pass: name }, timeoutMs, async () => !!(await last())));
  if (hasClimb(live)) {
    keepPart("climb", id, live);
    return live;
  }
  if (live.gap !== "unavailable") return live;
  const kept = (await last())?.data;
  return kept?.profile?.elevation?.length && kept.profile.shape?.length ? kept : live;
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

export async function climbFor(name: string): Promise<ClimbResult> {
  // With fixtures, Kvalsund bru - Hammerfest shows the note for a pass we can't measure, so the layout check covers it.
  if (FIXTURES) return /kvalsund/i.test(name) ? { gap: "no-ends" } : fixtureClimb();
  return loadClimb(name);
}

// ---- drawing ----

// Shared with the chat view (ui/pass-profile), so the page and the chat draw the same pictures.
export { PROFILE_W, PROFILE_H, SHAPE_SIZE, sparkline, plan } from "../../../agent/lib/profile-draw";
