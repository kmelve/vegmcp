// The "Mountain passes now" board, read on the server so the page arrives with the status in it.
// It runs the same mountain_pass_status tool an assistant calls (lib/live.ts), so the page and
// the assistants always show the same answer.
import { LOCALE, type Lang } from "../content/langs";
import { callTool, callToolPatiently } from "./live";

export interface BoardPass {
  name: string;
  road: string;
  state: string;
  text?: string;
}

export interface Board {
  passes: BoardPass[];
  fetchedAt?: string;
}

const TIMEOUT_MS = 6000;

/** The board out of a mountain_pass_status answer. Null if it has no passes. */
export function boardFrom(data: unknown): Board | null {
  const d = data as { passes?: unknown; dataFetchedAt?: unknown } | null;
  if (!d || !Array.isArray(d.passes)) return null;
  return {
    passes: d.passes.map((p: { name: string; road: string; state: string; messages?: { text?: string }[] }) => ({
      name: String(p.name).replace(/ \(.*\)$/, ""),
      road: p.road,
      state: p.state,
      text: (p.messages ?? []).map((m) => m.text).filter(Boolean)[0],
    })),
    fetchedAt: typeof d.dataFetchedAt === "string" ? d.dataFetchedAt : undefined,
  };
}

/** The board for this request, or null when the tool doesn't answer in time; the page then loads it in the browser. */
export async function loadBoard(): Promise<Board | null> {
  return boardFrom(await callTool("mountain_pass_status", {}, TIMEOUT_MS));
}

/** Where a pass or tunnel is and its status, as the tools have it now. */
export interface LiveItem {
  state: string;
  /** When this status was read from Statens vegvesen, as the answer gives it: never when the page asked. */
  readAt?: string;
  lat?: number;
  lon?: number;
  /** A planned closure or convoy hours starting within 12 hours, from Statens vegvesen's DATEX traffic messages. */
  next?: { effect: string; from: string; until?: string };
  /** Statens vegvesen's highest chance of closure and convoy driving over the next hours, in percent. */
  risk?: { hours: number; closure?: number; convoy?: number };
  /** Statens vegvesen's messages behind a warning on an open road. */
  notices?: string[];
}

/**
 * When a tool answer's statuses were read: the pass feed's time, or the tunnel list's. A tunnel closed
 * by one of Statens vegvesen's traffic messages is as new as those messages, however old the list is.
 */
function statusReadAt(data: unknown, kind: "pass" | "tunnel", closedByMessage: boolean): string | undefined {
  const d = data as Record<string, unknown> | null;
  const times = kind === "pass" ? [d?.passesFetchedAt, d?.dataFetchedAt] : [closedByMessage ? d?.messagesFetchedAt : undefined, d?.tunnelsFetchedAt, d?.dataFetchedAt];
  return times.find((v): v is string => typeof v === "string" && Number.isFinite(Date.parse(v)));
}

/** One pass or tunnel out of a mountain_pass_status or tunnel_status answer, matched on name and road. Null if it isn't there. */
export function itemFrom(data: unknown, kind: "pass" | "tunnel", name: string, road: string): LiveItem | null {
  const d = data as { passes?: unknown; tunnels?: unknown } | null;
  const rows: { name?: string; road?: string; state?: string; readAt?: unknown; closedBy?: unknown; messages?: { text?: unknown }[]; lat?: number; lon?: number; nextClosure?: { effect?: unknown; from?: unknown; until?: unknown }; forecast?: { hours?: unknown; closureRiskPercent?: unknown; convoyRiskPercent?: unknown } }[] =
    ((kind === "pass" ? d?.passes : d?.tunnels) as never) ?? [];
  if (!Array.isArray(rows)) return null;
  const plain = (n: unknown) => String(n ?? "").replace(/ \(.*\)$/, "").toLowerCase();
  const hit = rows.find((r) => plain(r.name) === name.toLowerCase() && r.road === road) ?? rows.find((r) => plain(r.name) === name.toLowerCase());
  if (!hit || typeof hit.state !== "string") return null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
  const n = hit.nextClosure;
  const iso = (v: unknown) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : undefined);
  const from = iso(n?.from);
  const next = from && typeof n?.effect === "string" ? { effect: n.effect, from, until: iso(n.until) } : undefined;
  const f = hit.forecast;
  const closure = num(f?.closureRiskPercent);
  const convoy = num(f?.convoyRiskPercent);
  const risk = closure != null || convoy != null ? { hours: num(f?.hours) ?? 6, ...(closure != null ? { closure } : {}), ...(convoy != null ? { convoy } : {}) } : undefined;
  const notices = hit.state === "caution" && Array.isArray(hit.messages) ? hit.messages.flatMap((m) => (typeof m?.text === "string" ? [m.text] : [])) : [];
  const readAt = iso(hit.readAt) ?? statusReadAt(data, kind, hit.closedBy === "datex");
  return { state: hit.state, ...(readAt ? { readAt } : {}), lat: num(hit.lat), lon: num(hit.lon), ...(next ? { next } : {}), ...(risk ? { risk } : {}), ...(notices.length ? { notices } : {}) };
}

/** A pass or tunnel, from the same tool call an assistant makes. Null when it doesn't answer in time. */
export async function loadItem(kind: "pass" | "tunnel", name: string, road: string, timeoutMs = 3000): Promise<LiveItem | null> {
  const data = await callTool(kind === "pass" ? "mountain_pass_status" : "tunnel_status", kind === "pass" ? { pass: name } : { tunnel: name }, timeoutMs);
  return itemFrom(data, kind, name, road);
}

/**
 * loadItem for the item's own page. Its earlier copy is the saved snapshot, which the tool answers
 * from itself, so a call that is still running after the short wait has none.
 */
export async function loadItemPatiently(kind: "pass" | "tunnel", name: string, road: string, timeoutMs = 3000): Promise<LiveItem | null> {
  const data = await callToolPatiently(kind === "pass" ? "mountain_pass_status" : "tunnel_status", kind === "pass" ? { pass: name } : { tunnel: name }, timeoutMs, async () => false);
  return itemFrom(data, kind, name, road);
}

export function readTime(iso: string, lang: Lang): string {
  return new Date(iso).toLocaleTimeString(LOCALE[lang], { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Oslo" });
}

/**
 * Which road number sign a road gets: E-roads and riksveier have green signs with white
 * text, fylkesveier white signs with black text. Anything else is shown as plain text.
 * The page script in Page.astro repeats this rule for rows it builds in the browser.
 */
export function roadSign(road: string): "e" | "rv" | "fv" | null {
  if (/^E\s?\d/i.test(road)) return "e";
  if (/^Rv\s?\d/i.test(road)) return "rv";
  if (/^Fv\s?\d/i.test(road)) return "fv";
  return null;
}

/** CSS classes for a road number: the sign badge where the road has one. */
export function roadClass(base: string, road: string): string {
  const sign = roadSign(road);
  return sign ? `${base} sign sign-${sign}` : base;
}

/**
 * Vegvesen joins the parts of one message with "|". Show each part on its own line;
 * the words stay as Vegvesen wrote them. CSS on .msg keeps the line breaks.
 */
export function messageLines(text: string): string {
  return text.split("|").map((part) => part.trim()).filter(Boolean).join("\n");
}

/** A piece of one message line: plain text, or a link to a page on vegvesen.no. */
export type MessagePart = { text: string } | { href: string; label: string };

const URL_IN_TEXT = /https?:\/\/[^\s|<>"]+/g;
const LINK_LABEL_MAX = 32;

/**
 * The lines of a message, as messageLines splits them, with each web address turned into a short
 * link ("vegvesen.no/vegprosjekter/riksv…") that keeps the full address as its target. Every web
 * address visitors see is a link (AGENTS.md), and a long bare address would otherwise be the
 * widest thing on a phone. Addresses with a login or a port stay as text; every other word stays
 * as Vegvesen wrote it. The page script in Page.astro repeats this rule for rows it builds in the browser.
 */
export function messageParts(text: string): MessagePart[][] {
  return messageLines(text).split("\n").map((line) => {
    const parts: MessagePart[] = [];
    let last = 0;
    for (const m of line.matchAll(URL_IN_TEXT)) {
      const raw = m[0].replace(/[.,;:!?)\]]+$/, "");
      const start = m.index ?? 0;
      const link = shortLink(raw);
      if (!link) continue;
      if (start > last) parts.push({ text: line.slice(last, start) });
      parts.push(link);
      last = start + raw.length;
    }
    if (last < line.length) parts.push({ text: line.slice(last) });
    return parts;
  });
}

function shortLink(raw: string): { href: string; label: string } | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if ((u.protocol !== "https:" && u.protocol !== "http:") || u.username || u.password || u.port) return null;
  const full = (host.replace(/^www\./, "") + u.pathname).replace(/\/$/, "");
  return { href: u.href, label: full.length > LINK_LABEL_MAX ? `${full.slice(0, LINK_LABEL_MAX - 1)}…` : full };
}
