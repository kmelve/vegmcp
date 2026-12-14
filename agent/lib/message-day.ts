// Vegvesen's messages often say "i dag" (today) or "i morgen" (tomorrow), and a
// message can stay up for days after it was written. Read on a later day, "Stengt i dag" no
// longer means today. These helpers tell when that happens, so the pages and the tools can say
// which day the message is from. Shared by the agent (tool results) and the site (web/).

/** Norwegian words that only make sense next to the day the message was written. */
const RELATIVE_DAY = /(?:^|[^\p{L}])(i\s?dag|i\s?morgen|i\s?overmorgen|i\s?kveld|i\s?natt|i\s?ettermiddag|i\s?formiddag|i\s?morges|i\s?går)(?![\p{L}])/iu;

/**
 * True when the text uses a word like "i dag" or "i morgen". Weekday names are left out on
 * purpose: they are mostly opening hours ("Mandag – fredag: 06:00-09:00"), which read right any day.
 */
export function hasRelativeDay(text: string | null | undefined): boolean {
  return !!text && RELATIVE_DAY.test(text);
}

const osloDayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Oslo", year: "numeric", month: "2-digit", day: "2-digit" });

/** The calendar day in Oslo, as YYYY-MM-DD. */
export function osloDay(at: string | Date): string {
  return osloDayFormat.format(typeof at === "string" ? new Date(at) : at);
}

/**
 * The time a message was written (or first seen), when its text has words like "i dag" and
 * that time falls on an earlier day in Oslo than `now`. Null when the words still read right,
 * or the time is unknown or not a date.
 */
export function earlierDayOf(text: string | null | undefined, writtenAt: string | null | undefined, now: Date = new Date()): string | null {
  if (!writtenAt || !hasRelativeDay(text)) return null;
  const t = Date.parse(writtenAt);
  if (!Number.isFinite(t)) return null;
  return osloDay(new Date(t)) < osloDay(now) ? new Date(t).toISOString() : null;
}

const englishDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", weekday: "long", day: "numeric", month: "long" });

/**
 * A line for the tool result, in English like the rest of it, when a message's "i dag" or
 * "i morgen" is from an earlier day. `seen` says the time is when we first logged it, not
 * Vegvesen's own time.
 */
export function dayNote(text: string | null | undefined, writtenAt: string | null | undefined, now: Date = new Date(), seen = false): string | undefined {
  const at = earlierDayOf(text, writtenAt, now);
  if (!at) return undefined;
  const day = englishDay.format(new Date(at));
  return `${seen ? "First seen" : "Written"} on ${day} (Oslo time): words like "i dag" (today) and "i morgen" (tomorrow) in it refer to that day, not to today.`;
}
