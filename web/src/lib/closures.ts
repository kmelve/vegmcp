// The log behind "why it's closed" on pass pages (components/WhyClosed.astro): every status change
// of one pass, with the messages logged while it was closed or in convoy. The page's own event list
// stops at 60 rows and message edits fill it fast, so this reads the log itself. When that fails or
// is slow, the page's list is used, and the section says how far back it reaches.
import type { LogEvent } from "../../../agent/lib/closures";
import { db, type RoadEvent, type RoadItem } from "./roads";

export interface ClosureLog {
  events: LogEvent[];
  /** When the events begin. */
  since: string;
  /** True when they reach back to the first time our log saw the pass. */
  whole: boolean;
}

const LIMIT = 1000;
/** How many events getItem in lib/roads.ts reads. */
const PAGE_LIMIT = 60;
const TIMEOUT_MS = 2500;
const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL;

/** Null when there is nothing to read: the log failed, or has never seen the pass. */
export async function closureLog(item: RoadItem, pageEvents: RoadEvent[]): Promise<ClosureLog | null> {
  if (FIXTURES) return fixtureLog(item);
  return logOf(await readLog(item.itemId), LIMIT) ?? logOf(pageEvents, PAGE_LIMIT);
}

/** Events newest first, as both queries give them. */
function logOf(events: LogEvent[] | null, limit: number): ClosureLog | null {
  if (!events?.length) return null;
  return { events, since: events[events.length - 1].at, whole: events.length < limit };
}

async function readLog(itemId: string): Promise<LogEvent[] | null> {
  const s = db();
  if (!s) return null;
  try {
    const query = s.unsafe<{ at: Date; event: LogEvent["event"]; from_state: string | null; to_state: string; text: string | null }[]>(
      `select at, event, from_state, to_state, text from road_events
        where kind = 'pass' and item_id = $1
          and (event <> 'messages_changed' or to_state in ('closed', 'convoy', 'intermittent_closures'))
        order by at desc, id desc limit ${LIMIT}`,
      [itemId],
    );
    query.catch(() => {});
    const rows = await Promise.race([query, new Promise<null>((r) => setTimeout(() => r(null), TIMEOUT_MS))]);
    return rows && rows.map((r) => ({ at: new Date(r.at).toISOString(), event: r.event, fromState: r.from_state, toState: r.to_state, text: r.text }));
  } catch (err) {
    console.error("closures: couldn't read road_events", err instanceof Error ? err.message : err);
    return null;
  }
}

// Made-up logs for the layout check (VEGMCP_WEB_FIXTURES=1): Haukelifjell closed now with several
// causes and a long line about reopening, Hardangervidda open with seven closures, Valdresflye in
// convoy, and every other pass with no closure logged.
const FIXTURE_START = "2026-12-11T08:22:00Z";
const pair = (from: string, to: string, text: string): LogEvent[] => [
  { at: from, event: "status_changed", fromState: "open", toState: "closed", text },
  { at: to, event: "status_changed", fromState: "closed", toState: "open", text: "Åpen." },
];
const FIXTURE_CLOSURES: Record<string, LogEvent[]> = {
  "fx-2": pair("2026-12-21T02:37:00Z", "2026-12-21T04:52:00Z", "Stengt. Trafikkulykke, vegen er stengt. Vegarbeid.|Manuell dirigering."),
  "fx-9": [
    ...pair("2026-12-14T19:52:00Z", "2026-12-14T20:37:00Z", "Stengt. Berging av vogntog pågår. Trafikkulykke, vegen er stengt."),
    ...pair("2026-12-15T02:37:00Z", "2026-12-15T05:07:00Z", "Stengt. Stanset kjøretøy, vegen er stengt."),
    ...pair("2026-12-19T11:07:00Z", "2026-12-19T17:52:00Z", "Stengt. Berging av kjøretøy, vegen er stengt."),
    ...pair("2026-12-23T18:07:00Z", "2026-12-24T17:22:00Z", "Stengt."),
    ...pair("2026-12-28T05:22:00Z", "2026-12-29T09:22:00Z", "Stengt. Uvær.|Kolonnekjøring, gjelder for totalvekt større enn 7,5 tonn."),
    ...pair("2026-12-30T12:37:00Z", "2026-12-30T12:52:00Z", "Stengt. Berging av kjøretøy, vegen er stengt."),
  ],
};
const FIXTURE_NOW: Record<string, string> = {
  "fx-2": "Stengt. Uvær.|Fare for kolonne. Berging av kjøretøy, vegen er stengt. Vegarbeid.|Manuell dirigering. Testdata: ny vurdering av vinterdriftsberedskapsoppfølgingen kl. 14:00, se https://www.vegvesen.no/trafikkinformasjon/reiseinformasjon/trafikkmeldinger/testdata-for-layoutsjekken-med-lang-adresse",
  "fx-7": "Kolonnekjøring. Uvær.",
};

function fixtureLog(item: RoadItem): ClosureLog {
  const now: LogEvent[] = item.state === "open" ? [] : [{ at: item.since, event: "status_changed", fromState: "open", toState: item.state, text: FIXTURE_NOW[item.itemId] ?? null }];
  const events: LogEvent[] = [{ at: FIXTURE_START, event: "first_seen", fromState: null, toState: "open", text: null }, ...(FIXTURE_CLOSURES[item.itemId] ?? []), ...now];
  return { events: events.reverse(), since: FIXTURE_START, whole: true };
}
