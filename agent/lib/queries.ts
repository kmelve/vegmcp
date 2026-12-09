import { ATTRIBUTION, getMessages, TERMS_NOTE, type Snapshot } from "./datex";
import { minDistanceKm, type LatLon } from "./geo";
import { findPass, PASSES, type MountainPass } from "./passes";
import { normaliseRoad } from "./roads";
import { activeAt, activeDuring, effectRank, type Effect, type RoadMessage } from "./situations";
import { WEB_ATTRIBUTION, WEB_PILOT_NOTE, type WebPass } from "./web-source";

export type PassState = "open" | "caution" | "intermittent_closures" | "convoy" | "closed" | "winter_closed";

export interface MessageOut {
  roads: string[];
  effect: Effect;
  place?: string;
  text: string;
  from?: string;
  until?: string;
  updated?: string;
}

const out = (m: RoadMessage): MessageOut => ({
  roads: m.roads,
  effect: m.effect,
  place: m.locationText,
  text: m.text,
  from: m.start,
  until: m.end,
  updated: m.updated,
});

const meta = (snap: Snapshot) => ({
  dataFetchedAt: new Date(snap.fetchedAt).toISOString(),
  ...(snap.demo ? { demo: "Sample data, not live traffic." } : {}),
  ...(snap.web ? { pilot: WEB_PILOT_NOTE } : {}),
  source: snap.web ? WEB_ATTRIBUTION : ATTRIBUTION,
  messageLanguage: "nb",
  terms: TERMS_NOTE,
});

function parseTime(v: string | undefined, fallback: Date): Date {
  if (!v) return fallback;
  const t = Date.parse(v);
  if (Number.isNaN(t)) throw new Error(`Could not read the time "${v}". Use ISO 8601, e.g. 2026-12-24T08:00:00+01:00.`);
  return new Date(t);
}

export function messagesForPass(pass: MountainPass, messages: RoadMessage[]): RoadMessage[] {
  return messages.filter((m) => {
    if (!m.roads.includes(pass.road)) return false;
    const hay = `${m.locationText ?? ""} ${m.text}`.toLowerCase();
    if (pass.keywords.some((k) => hay.includes(k))) return true;
    return m.points.length > 0 && minDistanceKm(pass.point, m.points) <= pass.radiusKm;
  });
}

function stateFrom(messages: RoadMessage[]): PassState {
  const effects = messages.map((m) => m.effect).sort((a, b) => effectRank(a) - effectRank(b));
  const worst = effects[0];
  switch (worst) {
    case undefined:
      return "open";
    case "closed":
    case "winter_closed":
    case "convoy":
    case "intermittent_closures":
      return worst;
    default:
      return "caution";
  }
}

const STATE_TEXT: Record<PassState, string> = {
  open: "No active messages. Treat as open, but check conditions before you drive.",
  caution: "Open, with messages that may slow you down.",
  intermittent_closures: "Closed for short periods.",
  convoy: "Convoy driving (kolonnekjøring). You wait and follow a convoy at set times.",
  closed: "Closed.",
  winter_closed: "Closed for the winter season.",
};

export async function listPasses() {
  return {
    passes: PASSES.map((p) => ({ id: p.id, name: p.name, road: p.road, region: p.region, seasonalWinterClosure: !!p.winterClosedSeasonally })),
  };
}

function stateFromWeb(p: WebPass): PassState {
  switch (p.effect) {
    case null:
      return "open";
    case "closed":
    case "winter_closed":
    case "convoy":
    case "intermittent_closures":
      return p.effect;
    default:
      return "caution";
  }
}

/** Pilot source only: the page lists about 100 passes, more than the curated list. */
function findWebPass(snap: Snapshot, query: string): WebPass | undefined {
  const q = query.trim().toLowerCase();
  const passes = snap.web?.passes ?? [];
  return passes.find((p) => p.name.toLowerCase() === q) ?? passes.find((p) => p.name.toLowerCase().includes(q));
}

export async function passStatus(input: { pass?: string; at?: string }, signal?: AbortSignal) {
  const snap = await getMessages(signal);
  const at = parseTime(input.at, new Date());
  let passes = PASSES;
  if (input.pass) {
    const p = findPass(input.pass);
    if (!p) {
      const w = findWebPass(snap, input.pass);
      if (w) {
        const state = stateFromWeb(w);
        const text = [w.status, ...w.notes].join(". ");
        return {
          at: at.toISOString(),
          passes: [{ id: `vegvesen-${w.id}`, name: w.name, road: w.roadId ?? w.road, state, summary: STATE_TEXT[state], messages: [{ roads: w.roadId ? [w.roadId] : [], effect: w.effect ?? "other", place: w.name, text }], page: w.url }],
          ...meta(snap),
        };
      }
      throw new Error(`Unknown pass "${input.pass}". Call list_mountain_passes to see the names.`);
    }
    passes = [p];
  }
  const active = snap.messages.filter((m) => activeAt(m, at));
  const result = passes.map((p) => {
    const ms = messagesForPass(p, active).sort((a, b) => effectRank(a.effect) - effectRank(b.effect));
    const state = stateFrom(ms);
    return { id: p.id, name: p.name, road: p.road, state, summary: STATE_TEXT[state], messages: ms.slice(0, 5).map(out) };
  });
  // Show problems first when listing every pass.
  if (!input.pass) result.sort((a, b) => Number(a.state === "open") - Number(b.state === "open"));
  return { at: at.toISOString(), passes: result, ...meta(snap) };
}

export async function roadMessages(
  input: { roads?: string[]; effects?: Effect[]; at?: string; near?: LatLon & { radiusKm?: number }; limit?: number },
  signal?: AbortSignal,
) {
  const snap = await getMessages(signal);
  const at = parseTime(input.at, new Date());
  const roads = (input.roads ?? []).map((r) => {
    const n = normaliseRoad(r);
    if (!n) throw new Error(`Could not read the road "${r}". Use forms like E16, Rv7 or Fv55.`);
    return n;
  });
  let ms = snap.messages.filter((m) => activeAt(m, at));
  if (roads.length) ms = ms.filter((m) => m.roads.some((r) => roads.includes(r)));
  if (input.effects?.length) ms = ms.filter((m) => input.effects!.includes(m.effect));
  if (input.near) {
    const radius = input.near.radiusKm ?? 25;
    ms = ms.filter((m) => m.points.length > 0 && minDistanceKm(input.near!, m.points) <= radius);
  }
  ms.sort((a, b) => effectRank(a.effect) - effectRank(b.effect));
  const limit = Math.min(input.limit ?? 25, 100);
  return { at: at.toISOString(), total: ms.length, messages: ms.slice(0, limit).map(out), ...meta(snap) };
}

export async function tripCheck(input: { roads: string[]; departure?: string; arrival?: string }, signal?: AbortSignal) {
  const snap = await getMessages(signal);
  const from = parseTime(input.departure, new Date());
  const to = parseTime(input.arrival, new Date(from.getTime() + 8 * 3600_000));
  if (to < from) throw new Error("Arrival is before departure.");
  const roads = input.roads.map((r) => {
    const n = normaliseRoad(r);
    if (!n) throw new Error(`Could not read the road "${r}". Use forms like E16, Rv7 or Fv55.`);
    return n;
  });
  const window = snap.messages.filter((m) => activeDuring(m, from, to));
  const onRoute = window.filter((m) => m.roads.some((r) => roads.includes(r)));
  const passes = PASSES.filter((p) => roads.includes(p.road)).map((p) => {
    const ms = messagesForPass(p, onRoute);
    const state = stateFrom(ms);
    return { name: p.name, road: p.road, state, summary: STATE_TEXT[state] };
  });
  const blocking = onRoute.filter((m) => ["closed", "winter_closed", "convoy", "intermittent_closures", "obstruction"].includes(m.effect));
  return {
    window: { from: from.toISOString(), to: to.toISOString() },
    roads,
    verdict: blocking.length
      ? `${blocking.length} message(s) could stop or delay the trip. Check them before you leave.`
      : "No closures or convoy driving reported on these roads for this window.",
    passes,
    messages: onRoute.sort((a, b) => effectRank(a.effect) - effectRank(b.effect)).slice(0, 40).map(out),
    note: "Messages describe reported conditions, not forecasts. Closures and convoys can start at short notice.",
    ...meta(snap),
  };
}
