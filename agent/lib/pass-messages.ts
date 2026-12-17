// Which DATEX traffic messages are about a given mountain pass, and whether one of them closes
// it right now. Used two ways:
//  - when the pass feed doesn't answer and a pass's status comes from an older read, a closure
//    message in force now wins over an older "open" (agent/lib/datex.ts);
//  - the spot checks skip a pass whose closure hours start or end between the two reads they
//    compare, since both reads were right at their own time (agent/lib/spot-check.ts).
import { minDistanceKm } from "./geo";
import { normaliseRoad } from "./roads";
import { activeAt, type RoadMessage } from "./situations";
import type { WebPassRow } from "./web-source";

/** How near a message's points must come to the pass's own points to count as about it. */
export const PASS_NEAR_KM = 8;

type PassLike = Pick<WebPassRow, "name" | "road" | "lat" | "lon" | "points"> & { situationIds?: string[] };

/** The messages that are about this pass: linked to it by DATEX, or on its road and at it. */
export function messagesForPassRow(p: PassLike, messages: RoadMessage[]): RoadMessage[] {
  const road = normaliseRoad(p.road);
  const ids = new Set(p.situationIds ?? []);
  const here = [...(p.points ?? []), ...(p.lat != null && p.lon != null ? [{ lat: p.lat, lon: p.lon }] : [])];
  const name = p.name.toLowerCase();
  return messages.filter((m) => {
    if (m.situationIds?.some((s) => ids.has(s))) return true;
    if (!road || !m.roads.includes(road)) return false;
    if (`${m.locationText ?? ""} ${m.text}`.toLowerCase().includes(name)) return true;
    return here.length > 0 && m.points.length > 0 && m.points.some((pt) => minDistanceKm(pt, here) <= PASS_NEAR_KM);
  });
}

const CLOSES = new Set<RoadMessage["effect"]>(["closed", "winter_closed"]);

/** A message about the pass that closes it at this time, if there is one. */
export function closingMessage(p: PassLike, messages: RoadMessage[], at: Date): RoadMessage | undefined {
  return messagesForPassRow(p, messages).find((m) => CLOSES.has(m.effect) && activeAt(m, at));
}

/** Does any message about the pass come into force or end between two times? */
export function changesBetween(p: PassLike, messages: RoadMessage[], a: Date, b: Date): boolean {
  return messagesForPassRow(p, messages).some((m) => activeAt(m, a) !== activeAt(m, b));
}

type TunnelLike = { name: string; road?: string | null };

/**
 * A DATEX message in force now that closes this tunnel: on its road and naming it. Unlike passes,
 * nearness alone doesn't count, since a closure a few kilometres along the same road is often
 * a different stretch.
 */
export function tunnelClosingMessage(t: TunnelLike, messages: RoadMessage[], at: Date): RoadMessage | undefined {
  const road = normaliseRoad(t.road ?? undefined);
  const name = t.name.toLowerCase().trim();
  if (!road || name.length < 4) return undefined;
  return messages.find(
    (m) => CLOSES.has(m.effect) && m.roads.includes(road) && `${m.locationText ?? ""} ${m.text}`.toLowerCase().includes(name) && activeAt(m, at),
  );
}

/** A closure is looked for this far ahead, in steps of NEXT_STEP_MS. */
export const NEXT_CLOSURE_MS = 12 * 60 * 60_000;
const NEXT_STEP_MS = 5 * 60_000;

/** The first time within the horizon that the message's in-force state differs from what it is at `at`, if any. */
export function nextChange(m: RoadMessage, at: Date, horizonMs = 24 * 60 * 60_000): Date | undefined {
  const now = activeAt(m, at);
  for (let t = at.getTime() + NEXT_STEP_MS; t <= at.getTime() + horizonMs; t += NEXT_STEP_MS) {
    if (activeAt(m, new Date(t)) !== now) return new Date(t);
  }
  return undefined;
}

/**
 * The next DATEX closure of this tunnel that isn't in force yet but starts within NEXT_CLOSURE_MS,
 * such as tonight's night closure asked about in the afternoon. Same matching as tunnelClosingMessage.
 */
export function tunnelNextClosure(t: TunnelLike, messages: RoadMessage[], at: Date): { message: RoadMessage; from: Date } | undefined {
  const road = normaliseRoad(t.road ?? undefined);
  const name = t.name.toLowerCase().trim();
  if (!road || name.length < 4) return undefined;
  let best: { message: RoadMessage; from: Date } | undefined;
  for (const m of messages) {
    if (!CLOSES.has(m.effect) || !m.roads.includes(road) || !`${m.locationText ?? ""} ${m.text}`.toLowerCase().includes(name) || activeAt(m, at)) continue;
    const from = nextChange(m, at, NEXT_CLOSURE_MS);
    if (from && (!best || from < best.from)) best = { message: m, from };
  }
  return best;
}
