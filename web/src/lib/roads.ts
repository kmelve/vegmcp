// Pages for each pass and tunnel: the status we logged last and the history of its messages,
// read from the change log that agent/lib/history.ts writes to Postgres every 15 minutes.
// Without DATABASE_URL (local dev, or before the log has run) every lookup comes back empty.

import postgres from "postgres";
import { sharedRead } from "./log-read";
import { LANGS, LOCALE, PAGE_PATH, type Lang } from "../content/langs";

export type Kind = "pass" | "tunnel";

export interface RoadItem {
  kind: Kind;
  itemId: string;
  slug: string;
  name: string;
  road: string;
  state: string;
  since: string;
  seenAt: string;
  /** Where the item is, from the last check that had a location. Null before the log has stored one. */
  lat: number | null;
  lon: number | null;
}

export interface RoadEvent {
  at: string;
  event: "first_seen" | "status_changed" | "messages_changed" | "gone";
  fromState: string | null;
  toState: string;
  text: string | null;
}

// Test fixtures for the layout check (scripts/check-layout.mjs), used only when
// VEGMCP_WEB_FIXTURES=1 and there is no DATABASE_URL. They are made up (places near the real ones), cover each kind of
// status and include a long name, so the check sees the pages as they look with real data.
const FIXTURES = process.env.VEGMCP_WEB_FIXTURES === "1" && !process.env.DATABASE_URL;
const fixtureItems: Omit<RoadItem, "slug" | "since" | "seenAt">[] = [
  { kind: "pass", itemId: "fx-1", name: "Kvalsund bru - Hammerfest", road: "Rv94", state: "caution", lat: 70.52, lon: 23.98 },
  { kind: "pass", itemId: "fx-2", name: "Haukelifjell", road: "E134", state: "closed", lat: 59.82, lon: 7.2 },
  { kind: "pass", itemId: "fx-3", name: "Hemsedalsfjellet", road: "Rv52", state: "intermittent_closures", lat: 61.04, lon: 8.3 },
  { kind: "pass", itemId: "fx-7", name: "Valdresflye", road: "Fv51", state: "convoy", lat: 61.38, lon: 8.83 },
  { kind: "pass", itemId: "fx-8", name: "Filefjell", road: "E16", state: "open", lat: 61.17, lon: 8.22 },
  { kind: "pass", itemId: "fx-9", name: "Hardangervidda", road: "Rv7", state: "open", lat: 60.42, lon: 7.6 },
  { kind: "pass", itemId: "fx-10", name: "Dovrefjell", road: "E6", state: "open", lat: 62.25, lon: 9.55 },
  { kind: "pass", itemId: "fx-11", name: "Kvikne", road: "Rv3", state: "convoy", lat: 62.55, lon: 10.3 },
  { kind: "pass", itemId: "fx-12", name: "Vikafjellet", road: "Rv13", state: "open", lat: 60.94, lon: 6.45 },
  { kind: "pass", itemId: "fx-4", name: "Sognefjellet", road: "Fv55", state: "winter_closed", lat: 61.55, lon: 7.99 },
  { kind: "tunnel", itemId: "fx-5", name: "Oslofjordtunnelen", road: "Rv23", state: "closed", lat: 59.66, lon: 10.6 },
  { kind: "tunnel", itemId: "fx-6", name: "Lærdalstunnelen", road: "E16", state: "open", lat: 61.07, lon: 7.45 },
  { kind: "tunnel", itemId: "fx-13", name: "Gudvangatunnelen", road: "E16", state: "caution", lat: 60.89, lon: 6.95 },
  { kind: "tunnel", itemId: "fx-14", name: "Flenjatunnelen", road: "E16", state: "open", lat: 60.89, lon: 7.09 },
  // The worst cases (product-design skill, references/worst-case.md): a state we don't know, a pass with no
  // place in our log, and a long two-part name whose last read is two days old (fixtureList marks it stale).
  { kind: "pass", itemId: "fx-15", name: "Øse", road: "E6", state: "unknown", lat: null, lon: null },
  { kind: "pass", itemId: "fx-16", name: "Vintervollen - Grense Jakobselv", road: "Fv8860", state: "open", lat: 69.68, lon: 30.62 },
];
/** fx-16's last read is this old, past the 35 minutes after which a page calls a status old. */
const FIXTURE_STALE_MS = 50 * 3600_000;
/**
 * VEGMCP_FIXTURE_LIST=empty or one gives the lists with no rows or a single row, so the empty and
 * one-item states can be looked at too (`one` keeps Hardangervidda and Lærdalstunnelen).
 */
const fixtureRows = () => {
  const v = process.env.VEGMCP_FIXTURE_LIST;
  if (v === "empty") return [];
  if (v === "one") return fixtureItems.filter((i) => i.itemId === "fx-9" || i.itemId === "fx-6");
  return fixtureItems;
};
const FIXTURE_TEXT = "Testdata for layoutsjekken. En lang melding som må brytes over flere linjer på en smal skjerm uten å skyve siden til siden.";
// Real messages hold long unbroken strings: a bare address on vegvesen.no (Hemsedalsfjellet's
// opening hours did on 11 December 2026 and pushed the board past the side of phones), an
// address elsewhere, and long compound words. The layout check needs them to catch that.
const FIXTURE_TEXTS: Record<string, string> = {
  "fx-1": "Testdata for layoutsjekken.|Vinterdriftsberedskapsoppfølgingsrapporteringssystemetsoversikt gjelder hele strekningen.",
  "fx-2": "Testdata for layoutsjekken.|Mer informasjon: https://example.com/testdata/en/veldig/lang/adresse/uten/mellomrom/for/layoutsjekken",
  "fx-3": "Testdata for layoutsjekken. Åpningstider|Mandag – fredag: 06:00-09:00, 11:00-14:30, 16:00-20:00|Mer info:|https://www.vegvesen.no/vegprosjekter/riksveg/rv52hemsedalsfjelletstengingerforlayoutsjekken/nyhetsarkiv/testdata-for-layoutsjekken",
  "fx-16": "Testdata for layoutsjekken. Åpen. Vegarbeid, gyldig mellom 07:00 og 15:00 mandag, tirsdag, onsdag og torsdag fra 02.12.2026 til 03.05.2027.|Fartsgrense 50 km/t, lysregulering, manuell dirigering.|Kolonnetider: https://www.vegvesen.no/trafikkinformasjon/reiseinformasjon/kolonnetider/faste-kolonnetider-for-layoutsjekken/",
  "fx-5": "Testdata for layoutsjekken. Stengt i dag fra kl. 20:00.|Tunnelventilasjonsvedlikeholdsarbeidsplanleggingsmøtet er flyttet.|https://www.vegvesen.no/trafikkinformasjon/reiseinformasjon/trafikkmeldinger/testdata-for-layoutsjekken-med-lang-adresse",
};
const fixtureText = (itemId: string) => FIXTURE_TEXTS[itemId] ?? FIXTURE_TEXT;
function fixtureList(kind: Kind): RoadItem[] {
  const at = new Date(Date.now() - 3 * 3600_000).toISOString();
  // Read 5 minutes ago, as the 15-minute history job leaves a live row; fx-16's read is two days old.
  const seen = new Date(Date.now() - 5 * 60_000).toISOString();
  const old = new Date(Date.now() - FIXTURE_STALE_MS).toISOString();
  return withSlugs(fixtureRows().filter((i) => i.kind === kind)).map((i) => ({ ...i, since: at, seenAt: i.itemId === "fx-16" ? old : seen }));
}

let sql: ReturnType<typeof postgres> | null | undefined;
/** The pages' reads of the log go through sharedRead (log-read.ts), so a crowd of readers can't fill these few connections. */
export function db() {
  if (sql === undefined) {
    const url = process.env.DATABASE_URL;
    sql = url ? postgres(url, { max: 4, prepare: false, idle_timeout: 5, connect_timeout: 5 }) : null;
  }
  return sql;
}

import { slugify } from "./slug";
export { slugify };

/** Give each item a slug from its name, adding the road where two items share a name. */
export function withSlugs<T extends { name: string; road: string }>(rows: T[]): (T & { slug: string })[] {
  const count = new Map<string, number>();
  for (const r of rows) count.set(slugify(r.name), (count.get(slugify(r.name)) ?? 0) + 1);
  return rows.map((r) => {
    const base = slugify(r.name);
    return { ...r, slug: (count.get(base) ?? 0) > 1 ? `${base}-${slugify(r.road)}` : base };
  });
}

type Row = { kind: Kind; item_id: string; name: string; road: string; state: string; since: Date; seen_at: Date; lat?: number | null; lon?: number | null };

/**
 * The history log couldn't be read: the database is down, paused or over its quota. A road page
 * answers 503 for it (pages/503.astro), not 404, so a search engine waits instead of dropping
 * the page and Vercel's edge doesn't keep a "not found" for a pass that exists.
 */
export class RoadLogDown extends Error {}

/** Every pass or tunnel we have logged, by name. Empty when there is no log yet or it can't be read. */
export async function listItems(kind: Kind): Promise<RoadItem[]> {
  try {
    return await readItems(kind);
  } catch (err) {
    if (err instanceof RoadLogDown) return [];
    throw err;
  }
}

/** How long a page waits for the list it can't do without, before it answers 503, and for its events, which it can. */
const ITEMS_WAIT_MS = 8000;
const EVENTS_WAIT_MS = 4000;

/** Like listItems, but throws RoadLogDown when road_state can't be read. */
async function readItems(kind: Kind): Promise<RoadItem[]> {
  if (FIXTURES) return fixtureList(kind);
  const s = db();
  if (!s) return [];
  try {
    // select * so the page still works before the history job has added the lat and lon columns.
    const rows = await sharedRead(`items ${kind}`, async () => [...(await s.unsafe<Row[]>("select * from road_state where kind = $1 order by name", [kind]))], ITEMS_WAIT_MS);
    return withSlugs(rows).map((r) => ({
      kind: r.kind,
      itemId: r.item_id,
      slug: r.slug,
      name: r.name,
      road: r.road,
      state: r.state,
      since: new Date(r.since).toISOString(),
      seenAt: new Date(r.seen_at).toISOString(),
      lat: r.lat == null ? null : Number(r.lat),
      lon: r.lon == null ? null : Number(r.lon),
    }));
  } catch (err) {
    console.error("road pages: couldn't read road_state", err instanceof Error ? err.message : err);
    throw new RoadLogDown(err instanceof Error ? err.message : String(err));
  }
}

/** One item and its newest events, or null when the slug isn't one we have logged. Throws RoadLogDown when the log can't be read. */
export async function getItem(kind: Kind, slug: string): Promise<{ item: RoadItem; events: RoadEvent[] } | null> {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  const item = (await readItems(kind)).find((i) => i.slug === slug);
  if (FIXTURES) {
    if (!item) return null;
    // fx-5's message says "i dag" and was logged two days ago, so the page shows its note on the day.
    const old = item.itemId === "fx-5";
    const at = new Date(Date.now() - (old ? 50 : 1) * 3600_000).toISOString();
    return { item, events: [
      { at, event: "status_changed", fromState: "open", toState: item.state, text: fixtureText(item.itemId) },
      { at: old ? new Date(Date.now() - 72 * 3600_000).toISOString() : item.since, event: "first_seen", fromState: null, toState: "open", text: null },
    ] };
  }
  const s = db();
  if (!item || !s) return null;
  try {
    const rows = await sharedRead(`events ${kind} ${item.itemId}`, async () => [...(await s.unsafe<{ at: Date; event: RoadEvent["event"]; from_state: string | null; to_state: string; text: string | null }[]>(
      "select at, event, from_state, to_state, text from road_events where kind = $1 and item_id = $2 order by at desc, id desc limit 60",
      [kind, item.itemId],
    ))], EVENTS_WAIT_MS);
    return { item, events: rows.map((r) => ({ at: new Date(r.at).toISOString(), event: r.event, fromState: r.from_state, toState: r.to_state, text: r.text })) };
  } catch (err) {
    console.error("road pages: couldn't read road_events", err instanceof Error ? err.message : err);
    return { item, events: [] };
  }
}

/** The newest message text we logged for the item, if any. */
export function latestText(events: RoadEvent[]): string | null {
  return events.find((e) => e.text)?.text ?? null;
}

/**
 * The newest message text and when we first logged it: the oldest event in the newest unbroken
 * run of that same text (events come newest first). It is our time, not Vegvesen's own, so the
 * page says "first logged". `fromStart` is true when the run reaches back to the start of our log,
 * so the message may be older still.
 */
export function latestMessage(events: RoadEvent[]): { text: string; since: string; fromStart: boolean } | null {
  const i = events.findIndex((e) => e.text);
  if (i < 0) return null;
  const text = events[i].text as string;
  let j = i;
  while (j + 1 < events.length && events[j + 1].text === text) j++;
  return { text, since: events[j].at, fromStart: events[j].event === "first_seen" };
}

/** True when the item's current state started before our log did, so its start time is unknown. */
export function startUnknown(events: RoadEvent[]): boolean {
  const lastStatus = events.find((e) => e.event === "status_changed" || e.event === "first_seen");
  return !lastStatus || lastStatus.event === "first_seen";
}

/** Date and time in Oslo, like "11.12.2026 09:22" or "11 Dec 2026, 09:22". */
export function osloTime(iso: string, lang: Lang): string {
  return new Intl.DateTimeFormat(LOCALE[lang], {
    timeZone: "Europe/Oslo",
    day: lang === "en" ? "numeric" : "2-digit",
    month: lang === "en" ? "short" : "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export const ROAD_PATH: Record<Lang, Record<Kind, string>> = Object.fromEntries(
  LANGS.map((l) => [l, { pass: PAGE_PATH[l].pass, tunnel: PAGE_PATH[l].tunnel }]),
) as Record<Lang, Record<Kind, string>>;

/**
 * The front-page board from the history log: each pass's newest status and message as of the
 * last 15-minute run. Used when the live read doesn't answer in time, so the page always opens
 * with the newest status we have. Passes not seen in the last two hours are left out.
 */
export async function boardFromHistory(): Promise<{ passes: { name: string; road: string; state: string; text?: string }[]; fetchedAt?: string } | null> {
  if (FIXTURES) return { passes: fixtureList("pass").map((p) => ({ name: p.name, road: p.road, state: p.state, text: p.state === "open" ? undefined : fixtureText(p.itemId) })), fetchedAt: new Date().toISOString() };
  const s = db();
  if (!s) return null;
  try {
    const rows = await s.unsafe<{ name: string; road: string; state: string; seen_at: Date | string; text: string | null }[]>(
      `select s.name, s.road, s.state, s.seen_at,
              (select e.text from road_events e
                where e.kind = s.kind and e.item_id = s.item_id and e.text is not null
                order by e.id desc limit 1) as text
         from road_state s
        where s.kind = 'pass' and s.seen_at > now() - interval '2 hours'
        order by (s.state = 'open'), s.name`,
    );
    if (!rows.length) return null;
    const newest = rows.reduce((m, r) => Math.max(m, new Date(r.seen_at).getTime()), 0);
    return {
      passes: rows.map((r) => ({ name: r.name, road: r.road, state: r.state, text: r.text ?? undefined })),
      fetchedAt: new Date(newest).toISOString(),
    };
  } catch (err) {
    console.error("front page: couldn't read road_state", err instanceof Error ? err.message : err);
    return null;
  }
}

/** What a pass has been through since our log began: closures and convoys that started while we logged, and the longest closure. */
export interface WinterSummary {
  /** Closures (closed or closed at times) that started while we were logging. */
  closures: number;
  /** Convoy periods that started while we were logging. */
  convoys: number;
  /** The longest full closure, in hours, one decimal; a closure still going counts up to now. Null if none. */
  longestClosedH: number | null;
  /** When our log first saw the pass. */
  since: string;
}

/**
 * Each pass's summary, by item id, from the state_periods view (agent/lib/history.ts). Passes we
 * have no rows for are left out; so is everything when the log can't be read. A gap in our log
 * (the database was paused on Dec 23 to 24, 2026) can make a closure that spans it look longer.
 */
export async function winterSummaries(kind: Kind, itemIds: string[]): Promise<Map<string, WinterSummary>> {
  const out = new Map<string, WinterSummary>();
  if (!itemIds.length) return out;
  if (FIXTURES) {
    const at = new Date(Date.now() - 14 * 86_400_000).toISOString();
    itemIds.forEach((id, i) => out.set(id, { closures: i * 2, convoys: i === 1 ? 0 : i + 3, longestClosedH: i ? 3.5 * i : null, since: at }));
    return out;
  }
  const s = db();
  if (!s) return out;
  try {
    const rows = await s.unsafe<{ item_id: string; closures: string | number; convoys: string | number; longest_s: string | number | null; since: Date }[]>(
      `select item_id,
              count(*) filter (where start_known and state in ('closed', 'intermittent_closures')) as closures,
              count(*) filter (where start_known and state = 'convoy') as convoys,
              max(extract(epoch from coalesce(duration, now() - started_at))) filter (where start_known and state = 'closed') as longest_s,
              min(started_at) as since
         from state_periods
        where kind = $1 and item_id = any($2)
        group by item_id`,
      [kind, itemIds],
    );
    for (const r of rows) {
      const longest = r.longest_s == null ? null : Math.round((Number(r.longest_s) / 3600) * 10) / 10;
      out.set(r.item_id, { closures: Number(r.closures), convoys: Number(r.convoys), longestClosedH: longest, since: new Date(r.since).toISOString() });
    }
  } catch (err) {
    console.error("route pages: couldn't read state_periods", err instanceof Error ? err.message : err);
  }
  return out;
}
