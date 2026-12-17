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

/**
 * The first whole minute within the horizon at which the message's in-force state differs from
 * what it is at `at`, if any. It steps NEXT_STEP_MS at a time, then narrows the last step down
 * minute by minute, so a night closure from 18:00 comes back as 18:00 and not a few minutes later.
 */
export function nextChange(m: RoadMessage, at: Date, horizonMs = 24 * 60 * 60_000): Date | undefined {
  const now = activeAt(m, at);
  const start = Math.ceil((at.getTime() + 1) / 60_000) * 60_000;
  const end = at.getTime() + horizonMs;
  for (let t = start; t <= end; t += NEXT_STEP_MS) {
    if (activeAt(m, new Date(t)) === now) continue;
    for (let u = Math.max(start, t - NEXT_STEP_MS + 60_000); u < t; u += 60_000) {
      if (activeAt(m, new Date(u)) !== now) return new Date(u);
    }
    return new Date(t);
  }
  return undefined;
}

/** What can be named ahead of time: planned closures and convoy or short-closure hours. */
export const PLANNED_EFFECTS = new Set<RoadMessage["effect"]>(["closed", "winter_closed", "convoy", "intermittent_closures"]);

/** A planned closure that isn't in force yet: the message, when it starts and when that stretch of it ends. */
export interface Planned {
  message: RoadMessage;
  from: Date;
  until?: Date;
}

/**
 * The earliest of these messages that isn't in force at `at` but comes into force within the
 * horizon: tonight's night closure asked about in the afternoon, or convoy hours later today.
 * Only messages Statens vegvesen has published with times can show up here; a weather closure
 * isn't known before it happens.
 */
export function nextPlanned(messages: RoadMessage[], at: Date, horizonMs = NEXT_CLOSURE_MS, effects = PLANNED_EFFECTS): Planned | undefined {
  let best: Planned | undefined;
  for (const m of messages) {
    if (!effects.has(m.effect) || activeAt(m, at)) continue;
    const from = nextChange(m, at, horizonMs);
    if (!from || (best && from >= best.from)) continue;
    const change = nextChange(m, from, 7 * 24 * 60 * 60_000);
    const last = m.end ? new Date(m.end) : undefined;
    // A message is still in force at its end time, so the first minute it isn't is one past it: name the end itself.
    const until = change && last && change > last && change.getTime() - last.getTime() <= 60_000 ? last : change ?? last;
    best = { message: m, from, ...(until && !Number.isNaN(until.getTime()) ? { until } : {}) };
  }
  return best;
}

/** The DATEX messages that name this tunnel on its road. Nearness alone doesn't count (see tunnelClosingMessage). */
export function messagesForTunnel(t: TunnelLike, messages: RoadMessage[]): RoadMessage[] {
  const road = normaliseRoad(t.road ?? undefined);
  const name = t.name.toLowerCase().trim();
  if (!road || name.length < 4) return [];
  return messages.filter((m) => m.roads.includes(road) && `${m.locationText ?? ""} ${m.text}`.toLowerCase().includes(name));
}

/**
 * The next DATEX closure of this tunnel that isn't in force yet but starts within the horizon
 * (12 hours unless asked), such as tonight's night closure asked about in the afternoon.
 */
export function tunnelNextClosure(t: TunnelLike, messages: RoadMessage[], at: Date, horizonMs = NEXT_CLOSURE_MS): Planned | undefined {
  return nextPlanned(messagesForTunnel(t, messages), at, horizonMs);
}

/** The next planned closure or convoy hours for this pass within the horizon, from the messages about it. */
export function passNextClosure(p: PassLike, messages: RoadMessage[], at: Date, horizonMs = NEXT_CLOSURE_MS): Planned | undefined {
  return nextPlanned(messagesForPassRow(p, messages), at, horizonMs);
}
