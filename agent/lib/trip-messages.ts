// Which traffic messages count against a trip, for trip_check: the same notice published twice
// becomes one, and a closed off-ramp or an animal warning is listed but not counted as something
// that could stop the trip. Pure: no package imports.
import { effectRank, type RoadMessage } from "./situations";

/**
 * Statens vegvesen often publishes one notice as two records with different effects, such as
 * "closed" and "closed at times". Keeps one per road, place and text, under its worst effect.
 */
export function mergeNotices(ms: RoadMessage[]): RoadMessage[] {
  const out = new Map<string, RoadMessage>();
  ms.forEach((m, i) => {
    // With no text there is nothing to tell two notices apart by, so both stay.
    const key = m.text.trim() ? [[...m.roads].sort().join(","), m.locationText ?? "", m.text.trim()].join("\u0000") : `#${i}`;
    const kept = out.get(key);
    if (!kept || effectRank(m.effect) < effectRank(kept.effect)) out.set(key, m);
  });
  return [...out.values()];
}

/** The place says it is a ramp ("E16 (avkjøringsveg) Sønsterud"). The message text may only mention one, so it isn't read. */
export const isRamp = (m: RoadMessage) => /(av|på)kj(ø|oe?)(rings|rsels?)-?(ve[gi]|rampe)|\brampe/i.test(m.locationText ?? "");

const ANIMAL = /(^|[^a-zæøå])(dyr|villrein|reinsdyr|rein|reinflokk|elg|hjort|sau|sauer|storfe|kyr|hest|hester)(?![a-zæøå])/i;
/** A warning about animals on or by the road. A slide, flood or closed road that mentions animals isn't one. */
export const isAnimalWarning = (m: RoadMessage) =>
  m.effect === "obstruction" && (m.recordType === "AnimalPresenceObstruction" || (ANIMAL.test(m.text) && !/skred|flom|(^|[^a-zæøå])ras(?![a-zæøå])/i.test(m.text)));

const STOPS = new Set<RoadMessage["effect"]>(["closed", "winter_closed", "convoy", "intermittent_closures", "obstruction"]);
export const couldStop = (m: RoadMessage) => STOPS.has(m.effect) && !isRamp(m) && !isAnimalWarning(m);
/** Notices that would count by their effect, but are for a ramp or animals. */
export const listedOnly = (m: RoadMessage) => STOPS.has(m.effect) && !couldStop(m);
