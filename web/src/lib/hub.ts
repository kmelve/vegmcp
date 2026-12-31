// The mountain pass hub: the pass list page (/fjell/ and its translations) with every pass's
// status now, Statens vegvesen's closure and convoy risk for the next hours, a count at the top
// that can be quoted, and short "is it open now?" answers for the passes most people search for,
// each with its nearest fast charger. One mountain_pass_status call for every pass (the same one
// an assistant makes), the history log where the live read doesn't answer, and NOBIL for the
// featured passes, looked up around both ends of each pass.
import { callTool } from "./live";
import { itemFrom } from "./board";
import { riskFrom } from "./route";
import { chargersFor, type Charger } from "./chargers";
import { climbFor, hasClimb } from "./profile";
import { FOOTER_PASSES } from "../content/footer";
import type { RoadItem } from "./roads";

const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL;

export interface Risk { hours: number; closure?: number; convoy?: number }
export interface HubRow { item: RoadItem; state: string; risk: Risk | null; live: boolean }
export interface Featured { row: HubRow; nearest: Charger | null; chargers: boolean }
export type HubGroup = "open" | "warning" | "restricted" | "closed" | "unknown";
/**
 * readAt is when the status in the rows is from: now when the live read answered, else the newest
 * time the history log saw a pass (fromLog), so the count line never puts the current time on old data.
 */
export interface Hub { rows: HubRow[]; counts: Record<HubGroup, number>; featured: Featured[]; readAt: string; fromLog: boolean }

/** Which group a state counts in for the line at the top. */
export function groupOf(state: string): HubGroup {
  if (state === "open") return "open";
  if (state === "caution") return "warning";
  if (state === "convoy" || state === "intermittent_closures") return "restricted";
  if (state === "closed" || state === "winter_closed") return "closed";
  return "unknown";
}

export function countGroups(rows: { state: string }[]): Record<HubGroup, number> {
  const counts: Record<HubGroup, number> = { open: 0, warning: 0, restricted: 0, closed: 0, unknown: 0 };
  for (const r of rows) counts[groupOf(r.state)]++;
  return counts;
}

/** A risk worth showing on the list: at least this many percent for a closure or convoy driving. */
export const RISK_SHOWN = 10;
export const riskShown = (r: Risk | null) => !!r && ((r.closure ?? 0) >= RISK_SHOWN || (r.convoy ?? 0) >= RISK_SHOWN);

/** When the rows' status is from: now if any row has the live status, else the newest logged read. */
export function hubReadAt(rows: HubRow[], now = Date.now()): { readAt: string; fromLog: boolean } {
  if (!rows.length || rows.some((r) => r.live)) return { readAt: new Date(now).toISOString(), fromLog: false };
  const newest = Math.max(...rows.map((r) => Date.parse(r.item.seenAt)).filter((t) => !Number.isNaN(t)));
  return { readAt: new Date(Number.isFinite(newest) ? newest : now).toISOString(), fromLog: true };
}

/** Live status and risk on each logged pass, the logged state where the live read has none. */
export function hubRows(items: RoadItem[], status: unknown): HubRow[] {
  return items.map((item) => {
    const live = itemFrom(status, "pass", item.name, item.road);
    return { item, state: live?.state ?? item.state, risk: riskFrom(status, item.name, item.road), live: !!live };
  });
}

// Made-up risk for the layout check, so the risk line is drawn at its longest.
const fixtureStatus = (items: RoadItem[]) => ({
  passes: items.map((i, n) => ({ name: i.name, road: i.road, state: i.state, forecast: { hours: 6, closureRiskPercent: n % 3 === 0 ? 35 : 0, convoyRiskPercent: n % 2 === 0 ? 60 : 5 } })),
});

export async function loadHub(items: RoadItem[]): Promise<Hub> {
  const status = FIXTURES ? fixtureStatus(items) : await callTool("mountain_pass_status", {}, 4000);
  const rows = hubRows(items, status);
  const bySlug = new Map(rows.map((r) => [r.item.slug, r]));
  const picked = FOOTER_PASSES.map((p) => bySlug.get(p.slug)).filter((r): r is HubRow => !!r);
  const featured = await Promise.all(
    picked.map(async (row): Promise<Featured> => {
      // Around both ends of the pass where its climb profile says where they are, as on the pass page,
      // so a long pass like Hardangervidda finds the chargers at either end, not an empty plateau.
      const climb = await climbFor(row.item.name);
      const search = await chargersFor(row.item.name, row.item.road, row.item, hasClimb(climb) ? [climb.profile.start, climb.profile.end] : null);
      // "None nearby" only when we looked from both ends: from the middle of a long pass, none is no answer.
      return { row, nearest: search?.chargers[0] ?? null, chargers: !!search && (search.chargers.length > 0 || search.from === "ends") };
    }),
  );
  return { rows, counts: countGroups(rows), featured, ...hubReadAt(rows) };
}
