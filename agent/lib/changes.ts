// "What changed since" for mountain passes, without server-side state.
//
// The cursor carries a compact fingerprint of every pass the caller saw last
// time, so the server stays stateless (fits eve's stateless MCP endpoint and
// Vercel functions). The caller keeps the cursor and sends it back. This is
// the same change detector a later MCP Events extension endpoint
// (io.modelcontextprotocol/events, poll delivery) would sit on.

import { InputError } from "./errors";

export type Fingerprint = { state: string; hash: string };

export interface PassView {
  page?: string;
  id: string;
  name: string;
  road: string;
  state: string;
  summary: string;
  messages: { text: string; effect?: string; place?: string; updated?: string; dayNote?: string }[];
  lat?: number;
  lon?: number;
  heavyVehicles?: string;
  forecast?: { hours: number; closureRiskPercent?: number; convoyRiskPercent?: number; possibly?: "closed" | "convoy" };
  /** A planned closure or convoy hours from DATEX that start within 12 hours (agent/lib/queries.ts). */
  nextClosure?: NextClosureOut;
  /** When this pass's status was read, when it comes from vegvesen.no's list rather than the DATEX pass feed. */
  readAt?: string;
}

export interface NextClosureOut {
  effect: string;
  from: string;
  until?: string;
  line: string;
  text: string;
  source: string;
}

const STATES = ["open", "caution", "intermittent_closures", "convoy", "closed", "winter_closed"] as const;
const CURSOR_VERSION = 1;
const MAX_CURSOR_CHARS = 16_000;

/** Short FNV-1a hash of the pass's message texts, so a changed message counts as a change. */
export function hashMessages(texts: string[]): string {
  let h = 0x811c9dc5;
  for (const ch of [...texts].sort().join("␞")) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

export function fingerprint(p: PassView): Fingerprint {
  return { state: p.state, hash: hashMessages(p.messages.map((m) => m.text)) };
}

export function encodeCursor(at: Date, passes: PassView[]): string {
  const p: Record<string, string> = {};
  for (const pass of passes) {
    const f = fingerprint(pass);
    const code = STATES.indexOf(f.state as (typeof STATES)[number]);
    p[pass.id] = `${code < 0 ? f.state : code}.${f.hash}`;
  }
  return Buffer.from(JSON.stringify({ v: CURSOR_VERSION, t: at.toISOString(), p }), "utf8").toString("base64url");
}

export function decodeCursor(cursor: string): { at: string; passes: Map<string, Fingerprint> } {
  const fail = () => new InputError("That cursor isn't one this server gave out. Call pass_changes without `since` to start again.");
  if (cursor.length > MAX_CURSOR_CHARS) throw fail();
  let raw: unknown;
  try {
    raw = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw fail();
  }
  const o = raw as { v?: unknown; t?: unknown; p?: unknown };
  if (o?.v !== CURSOR_VERSION || typeof o.t !== "string" || Number.isNaN(Date.parse(o.t)) || typeof o.p !== "object" || o.p === null) throw fail();
  const passes = new Map<string, Fingerprint>();
  for (const [id, v] of Object.entries(o.p as Record<string, unknown>)) {
    if (typeof v !== "string") throw fail();
    const [code, hash = ""] = v.split(".");
    const state = /^\d+$/.test(code) ? STATES[Number(code)] : code;
    if (!state) throw fail();
    passes.set(id, { state, hash });
  }
  return { at: o.t, passes };
}

export interface Change extends PassView {
  /** State at the cursor, or null if the pass wasn't seen then. */
  previousState: string | null;
  kind: "status_changed" | "messages_changed" | "new_pass" | "no_longer_listed";
}

export function diffPasses(before: Map<string, Fingerprint>, now: PassView[]): Change[] {
  const changes: Change[] = [];
  const seen = new Set<string>();
  for (const p of now) {
    seen.add(p.id);
    const old = before.get(p.id);
    const f = fingerprint(p);
    if (!old) changes.push({ ...p, previousState: null, kind: "new_pass" });
    else if (old.state !== f.state) changes.push({ ...p, previousState: old.state, kind: "status_changed" });
    else if (old.hash !== f.hash) changes.push({ ...p, previousState: old.state, kind: "messages_changed" });
  }
  for (const [id, old] of before) {
    if (!seen.has(id)) changes.push({ id, name: id, road: "", state: "unknown", summary: "No longer in the source's list.", messages: [], previousState: old.state, kind: "no_longer_listed" });
  }
  const rank = (c: Change) => (c.kind === "status_changed" ? 0 : c.kind === "messages_changed" ? 1 : 2);
  return changes.sort((a, b) => rank(a) - rank(b));
}
