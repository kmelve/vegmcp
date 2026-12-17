// The "Mountain passes now" board, read on the server so the page arrives with the status in it.
// It makes the same mountain_pass_status call an assistant makes, against this deployment's
// own /mcp, so the page and the assistants always show the same answer from the same cache.
import { LOCALE, type Lang } from "../content/langs";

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

/** Pull the passes out of an MCP tools/call answer (JSON or a one-event stream). Null if it isn't one. */
export function parseBoard(body: string): Board | null {
  try {
    const line = body.split("\n").find((l) => l.startsWith("data:"));
    const msg = JSON.parse(line ? line.slice(5) : body);
    const res = msg?.result;
    if (!res || res.isError) return null;
    const data = res.structuredContent ?? JSON.parse(res.content?.[0]?.text ?? "{}");
    if (!Array.isArray(data.passes)) return null;
    return {
      passes: data.passes.map((p: { name: string; road: string; state: string; messages?: { text?: string }[] }) => ({
        name: String(p.name).replace(/ \(.*\)$/, ""),
        road: p.road,
        state: p.state,
        text: (p.messages ?? []).map((m) => m.text).filter(Boolean)[0],
      })),
      fetchedAt: typeof data.dataFetchedAt === "string" ? data.dataFetchedAt : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * The public address this request came in on. On Vercel the page function can see its own
 * deployment address (a *.vercel.app host behind deployment protection), so a call to that
 * address gets a sign-in wall instead of /mcp. The proxy's forwarded host is the one the
 * visitor used, such as vegmcp.no.
 */
export function publicOrigin(url: URL, headers: Headers): URL {
  const host = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const proto = headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (!host || !/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return url;
  return new URL(`${proto === "http" ? "http" : "https"}://${host}/`);
}

/** The board for this request, or null when /mcp doesn't answer in time; the page then loads it in the browser. */
export async function loadBoard(origin: URL): Promise<Board | null> {
  try {
    const r = await fetch(new URL("/mcp", origin), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "user-agent": "vegmcp-web (front page board)",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "mountain_pass_status", arguments: {} } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!r.ok) return null;
    return parseBoard(await r.text());
  } catch {
    return null;
  }
}

/** Where a pass or tunnel is and its status, as /mcp has it now. */
export interface LiveItem {
  state: string;
  lat?: number;
  lon?: number;
  /** A planned closure or convoy hours starting within 12 hours, from Statens vegvesen's DATEX traffic messages. */
  next?: { effect: string; from: string; until?: string };
}

/** One pass or tunnel out of a tools/call answer, matched on name and road. Null if it isn't there. */
export function parseItem(body: string, kind: "pass" | "tunnel", name: string, road: string): LiveItem | null {
  try {
    const line = body.split("\n").find((l) => l.startsWith("data:"));
    const msg = JSON.parse(line ? line.slice(5) : body);
    const res = msg?.result;
    if (!res || res.isError) return null;
    const data = res.structuredContent ?? JSON.parse(res.content?.[0]?.text ?? "{}");
    const rows: { name?: string; road?: string; state?: string; lat?: number; lon?: number; nextClosure?: { effect?: unknown; from?: unknown; until?: unknown } }[] = (kind === "pass" ? data.passes : data.tunnels) ?? [];
    const plain = (n: unknown) => String(n ?? "").replace(/ \(.*\)$/, "").toLowerCase();
    const hit = rows.find((r) => plain(r.name) === name.toLowerCase() && r.road === road) ?? rows.find((r) => plain(r.name) === name.toLowerCase());
    if (!hit || typeof hit.state !== "string") return null;
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
    const n = hit.nextClosure;
    const iso = (v: unknown) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : undefined);
    const from = iso(n?.from);
    const next = from && typeof n?.effect === "string" ? { effect: n.effect, from, until: iso(n.until) } : undefined;
    return { state: hit.state, lat: num(hit.lat), lon: num(hit.lon), ...(next ? { next } : {}) };
  } catch {
    return null;
  }
}

/** A pass or tunnel from this deployment's own /mcp, the same call an assistant makes. Null when it doesn't answer in time. */
export async function loadItem(origin: URL, kind: "pass" | "tunnel", name: string, road: string, timeoutMs = 3000): Promise<LiveItem | null> {
  try {
    const r = await fetch(new URL("/mcp", origin), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "user-agent": "vegmcp-web (road page)",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: kind === "pass" ? { name: "mountain_pass_status", arguments: { pass: name } } : { name: "tunnel_status", arguments: { tunnel: name } },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return null;
    return parseItem(await r.text(), kind, name, road);
  } catch {
    return null;
  }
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
