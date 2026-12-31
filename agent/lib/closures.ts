// Why a pass closed and how long it took, read from Statens vegvesen's Norwegian message text and
// from our own log of status changes (agent/lib/history.ts, table road_events). Pure and without
// packages, so the tool (mountain_pass_status), the pass pages and the tests share it.
//
// How a cause is picked. A message can name several things at once: "Stengt. Uvær.|Fare for kolonne.
// Berging av kjøretøy, vegen er stengt. Vegarbeid.|Manuell dirigering." So:
// 1. The clause that says the road is closed ("X, vegen er stengt") wins: here vehicle recovery.
// 2. Without one, the first cause named wins, but a slippery road and roadworks come after the
//    others, since messages often carry them as side notes on an open road too.
// 3. Every other cause the message names is kept in `others`. We can't tell how much each of them
//    mattered, so a tie is a choice we make, not something Statens vegvesen has said.
// No cause in the text gives "unknown", never a guess.

export type Cause = "vehicle" | "accident" | "weather" | "slide" | "roadworks" | "planned" | "other" | "unknown";
/** Every cause, in the order lists show ties. */
export const CAUSES: Cause[] = ["vehicle", "accident", "weather", "slide", "roadworks", "planned", "other", "unknown"];

export interface CauseReading {
  cause: Cause;
  /** Other causes the same message names. */
  others: Cause[];
}

/** One row of the log, as road_events and the pass pages have it. */
export interface LogEvent {
  at: string;
  event: "first_seen" | "status_changed" | "messages_changed" | "gone";
  fromState: string | null;
  toState: string;
  text: string | null;
}

export interface Closure {
  from: string;
  /** When it changed out of closed; null while it is still closed in our log. */
  to: string | null;
  /** Length in whole minutes; null while it lasts, or when our log doesn't know its start or its end. */
  minutes: number | null;
  cause: Cause;
  others: Cause[];
  /** The message the cause was read from, else the first message of the closure. */
  text: string | null;
  /** False when the pass was already closed the first time our log saw it. */
  startKnown: boolean;
  /** True when it overlaps the time our log stood still, so its start or end may be hours off. */
  inLogGap: boolean;
}

/** Our log stood still here (the database was paused), so changes in between were never written down. */
export const LOG_GAP = { from: "2026-12-23T19:22:00Z", to: "2026-12-24T17:19:00Z" } as const;
/** The first run after the gap wrote down everything that had changed in it, with its own time. The log runs every 15 minutes. */
const GAP_CAUGHT_UP = Date.parse(LOG_GAP.to) + 15 * 60_000;

const NOT_LETTER_BEFORE = "(?<!\\p{L})";
const word = (s: string) => new RegExp(NOT_LETTER_BEFORE + "(?:" + s + ")", "iu");

/** What the words in a message point to. `side` marks what is often only a side note. */
const SIGNS: { cause: Cause; re: RegExp; side?: boolean }[] = [
  { cause: "vehicle", re: word("berging\\p{L}*|(?:stanse[dt]e?|havarerte?|fastkjørte?|stående)\\s+(?:kjøretøy|vogntog|lastebil|tungbil|trailer|buss|bil)|motorstopp|kjørt seg fast") },
  { cause: "accident", re: word("(?:trafikk)?ulykke\\p{L}*|kollisjon\\p{L}*|utforkjøring\\p{L}*|trafikkuhell\\p{L}*|velt(?:et|a)?(?!\\p{L})") },
  { cause: "slide", re: word("(?:jord|stein|snø|is|leir|flom|sørpe)?(?:ras|skred)(?:et|fare|faren)?(?!\\p{L})|steinsprang\\p{L}*") },
  { cause: "weather", re: word("uv[æê]r\\p{L}*|snøfokk\\p{L}*|fokkskavl\\p{L}*|snødrev\\p{L}*|snøskavl\\p{L}*|snøvær|snøfall|snøstorm|snørydding|brøyting|(?:sterk|kraftig)\\s+vind|vindkast|storm(?!\\p{L})|orkan|kuling|(?:dårlig|nedsatt|redusert|ingen)\\s+sikt|(?:dårlig|av)\\s+vær(?!\\p{L})|værforhold\\p{L}*") },
  { cause: "weather", re: word("glatte?(?!\\p{L})|værrelatert|vanskelige?\\s+(?:kjøre|føre)forhold"), side: true },
  { cause: "roadworks", re: word("ve[gi]arbeid\\p{L}*|asfalt\\p{L}*|vedlikehold\\p{L}*|sprengning\\p{L}*|anleggsarbeid\\p{L}*|gravearbeid\\p{L}*"), side: true },
];
/** A closure on a timetable, when the text names no other reason. */
const PLANNED = word("nattesteng\\p{L}*|nattsteng\\p{L}*|vinterstengt|planlagt\\p{L}*|åpningstid\\p{L}*|arrangement\\p{L}*|sykkelritt");
const ROAD_CLOSED = /(?<!\p{L})ve(?:g|i)en\s+er\s+steng[td]/iu;

/** The message in sentences, words untouched. A full stop before a digit or a small letter ("kl. 14:00") doesn't end one. */
const clauses = (text: string): string[] =>
  text
    .split("|")
    .flatMap((part) => part.split(/(?<=[.!?])\s+(?=\p{Lu})/u))
    .map((s) => s.trim())
    .filter(Boolean);

/** Every cause a text names, in the order it names them, side notes last. */
function named(text: string): Cause[] {
  const hits = SIGNS.flatMap(({ cause, re, side }) => {
    const m = re.exec(text);
    return m ? [{ cause, side: !!side, at: m.index }] : [];
  }).sort((a, b) => Number(a.side) - Number(b.side) || a.at - b.at);
  return [...new Set(hits.map((h) => h.cause))];
}

/** The cause a Norwegian message gives for a closure or convoy driving, and what else it names. */
export function causeOf(text: string | null | undefined): CauseReading {
  if (!text) return { cause: "unknown", others: [] };
  const all = named(text);
  const main = ((): Cause => {
    for (const clause of clauses(text)) {
      const closed = ROAD_CLOSED.exec(clause);
      if (!closed) continue;
      const inClause = named(clause)[0];
      if (inClause) return inClause;
      // A cause named elsewhere in the text wins over words here that may only be a place.
      if (all.length) return all[0];
      // "Brann i bil, vegen er stengt": a reason we have no group for, but a reason.
      const reason = clause.slice(0, closed.index).replace(/[\s,:–-]+$/u, "");
      if (/\p{L}{3}/u.test(reason) && !/^(?:stengt|veg|kolonne)|\d/iu.test(reason)) return "other";
    }
    return all[0] ?? (PLANNED.test(text) ? "planned" : "unknown");
  })();
  return { cause: main, others: all.filter((c) => c !== main) };
}

const REOPENS =
  /(?<!\p{L})(?:(?:gjen)?åpne[rs](?!\p{L})|gjenåpning\p{L}*|(?:forventet|antatt)\s+åpning|ny\s+vurdering|vurderes\s+(?:på\s+nytt|igjen)|kolonne\p{L}*\s[^|]*?(?:innføres|starter))/iu;

/**
 * Statens vegvesen's own words about when the road opens or is looked at next ("Åpnes for fri ferdsel
 * kl 18.00", "Ny vurdering kl. 14:00."), sentence by sentence and unchanged. Null when the text has none.
 */
export function reopening(text: string | null | undefined): string | null {
  const found = text ? clauses(text).filter((c) => REOPENS.test(c)) : [];
  return found.length ? found.join(" ") : null;
}

const ms = (iso: string) => Date.parse(iso);
const oldestFirst = (events: LogEvent[]) => [...events].sort((a, b) => ms(a.at) - ms(b.at));

/**
 * Every full closure in the log, oldest first: a change to "closed" and the change out of it.
 * Closures for the winter and passes closed at times aren't counted. Events may come in any order.
 */
export function closuresFrom(events: LogEvent[]): Closure[] {
  const out: Closure[] = [];
  let open: Closure | null = null;
  const end = (c: Closure, e: LogEvent) => {
    c.to = e.at;
    // Dropped off the list, unknown or closed for the winter next: we never saw it open again.
    const endKnown = e.event !== "gone" && e.toState !== "unknown" && e.toState !== "winter_closed";
    c.minutes = c.startKnown && endKnown ? Math.round((ms(e.at) - ms(c.from)) / 60_000) : null;
  };
  for (const e of oldestFirst(events)) {
    if (e.toState === "closed" && e.event !== "gone") {
      if (!open) {
        open = { from: e.at, to: null, minutes: null, ...causeOf(e.text), text: e.text, startKnown: e.event === "status_changed", inLogGap: false };
        out.push(open);
      } else if (e.text && (open.cause === "unknown" || !open.text)) {
        // A later message can name the cause the first one left out.
        const later = causeOf(e.text);
        if (later.cause !== "unknown" || !open.text) Object.assign(open, later, { text: e.text });
      }
    } else if (open) {
      end(open, e);
      open = null;
    }
  }
  for (const c of out) c.inLogGap = ms(c.from) <= GAP_CAUGHT_UP && (c.to === null || ms(c.to) > ms(LOG_GAP.from));
  return out;
}

export interface Lengths { n: number; min: number; median: number; max: number }
export interface ClosureRecord {
  total: number;
  /** Closures per cause, most first, with how long the ones with a known length took. */
  byCause: { cause: Cause; count: number; lengths: Lengths | null }[];
  /** All closures with a known length. */
  lengths: Lengths | null;
  /** How many of those ended within 1, 3 and 6 hours. */
  within: { h1: number; h3: number; h6: number };
}

function lengthsOf(closures: Closure[]): Lengths | null {
  const m = closures.flatMap((c) => (c.minutes === null || c.inLogGap ? [] : [c.minutes])).sort((a, b) => a - b);
  if (!m.length) return null;
  const mid = m.length >> 1;
  return { n: m.length, min: m[0], median: m.length % 2 ? m[mid] : Math.round((m[mid - 1] + m[mid]) / 2), max: m[m.length - 1] };
}

/** Counts and lengths, nothing about what comes next. Closures with an unknown length, or in the log gap, are counted but not measured. */
export function closureRecord(closures: Closure[]): ClosureRecord {
  const within = (h: number) => closures.filter((c) => c.minutes !== null && !c.inLogGap && c.minutes <= h * 60).length;
  return {
    total: closures.length,
    byCause: CAUSES.map((cause) => {
      const of = closures.filter((c) => c.cause === cause);
      return { cause, count: of.length, lengths: lengthsOf(of) };
    })
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count),
    lengths: lengthsOf(closures),
    within: { h1: within(1), h3: within(3), h6: within(6) },
  };
}

export interface NowReading extends CauseReading {
  /** False when our log's newest status isn't the status shown, so it can't say why or since when. */
  logged: boolean;
  /** When the status began in our log, and whether we saw it begin. */
  since: string | null;
  startKnown: boolean;
  /** Their line about reopening, and when we first logged the message it is in. */
  reopening: string | null;
  textAt: string | null;
}

/** Why a pass is closed or in convoy now, from the newest unbroken run of that status in our log. */
export function nowFrom(events: LogEvent[], state: string): NowReading {
  const newest = oldestFirst(events).reverse();
  const run: LogEvent[] = [];
  for (const e of newest) {
    if (e.toState !== state || e.event === "gone") break;
    run.push(e);
    if (e.event !== "messages_changed") break; // the change that began it
  }
  if (!run.length) return { logged: false, since: null, startKnown: false, cause: "unknown", others: [], reopening: null, textAt: null };
  const start = run[run.length - 1];
  const withText = run.filter((e) => e.text);
  // The newest message rules; an older one from the same closure only fills in a cause the newest left out.
  const reading = withText.map((e) => causeOf(e.text)).find((c) => c.cause !== "unknown") ?? { cause: "unknown" as const, others: [] };
  return {
    logged: true,
    since: start.at,
    startKnown: start.event === "status_changed",
    ...reading,
    reopening: reopening(withText[0]?.text),
    textAt: withText[0]?.at ?? null,
  };
}

/** Statuses an answer about one pass gives a cause for. */
const WITH_CAUSE = new Set(["closed", "convoy", "intermittent_closures"]);

/**
 * For an answer about one pass that is closed, in convoy or closed at times: the cause in the messages
 * behind that status ("unknown" when they give none), what else they name, and their line about reopening.
 */
export function causeFields(p: { state: string; messages: { text: string; effect?: string }[] }): { cause?: Cause; causeOthers?: Cause[]; reopening?: string } {
  if (!WITH_CAUSE.has(p.state)) return {};
  const same = p.messages.filter((m) => m.effect === p.state);
  const text = (same.length ? same : p.messages).map((m) => m.text).join("|");
  const { cause, others } = causeOf(text);
  const opens = reopening(text);
  return { cause, ...(others.length ? { causeOthers: others } : {}), ...(opens ? { reopening: opens } : {}) };
}
