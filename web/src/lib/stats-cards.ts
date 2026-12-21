// Insight cards for the private stats page (pages/stats.astro): a few headlines from the usage
// counts, each drawn as a picture Knut can post (16:9 for X and LinkedIn, 1:1 for Instagram).
//
// Share-safe by design: a card only uses totals, never visitor counts, and leaves out any
// pass, road, tunnel, app or reason with fewer than SHARE_MIN calls, so nothing on a card can
// point to one person. Apps that gave no name (the "ua:" ones) never show by name; the
// conversations card adds them, with the small apps, into one "Others" row.

import type { Stats } from "./stats";
import { roadSign } from "./board";

export const SHARE_MIN = 5;
export type CardLang = "nb" | "en";
export type Format = "wide" | "square";
export const SIZE: Record<Format, [number, number]> = { wide: [1200, 675], square: [1080, 1080] };

export interface Card {
  id: string;
  kicker: string;
  big: string;
  line: string;
  rows?: { label: string; value: string; road?: string }[];
  /** The road number sign beside the kicker, e.g. "Rv7", where the card is about one road's pass or tunnel. */
  road?: string;
  /** The headline is a road number, drawn as its sign rather than as text. */
  bigSign?: boolean;
  /** The line along the bottom: the pass's real height profile, or the calls per day. Without it, a plain ridge. */
  graph?: Graph;
}

export type Graph =
  | { kind: "profile"; elevation: number[]; lowestM: number; highestM: number }
  | { kind: "daily"; values: number[] };

/** What the counts alone don't hold: each item's road number and each pass's height profile. */
export interface CardContext {
  roadOf?: (kind: string, name: string) => string | undefined;
  profileOf?: (name: string) => { elevation: number[]; lowestM: number; highestM: number; road?: string } | undefined;
}

const APP_NAME: Record<string, string> = {
  "claude-ai": "Claude",
  "openai-mcp": "ChatGPT",
  "chatgpt": "ChatGPT",
  "cursor-vscode": "Cursor",
  "Visual Studio Code": "VS Code",
};
export const appName = (client: string) => APP_NAME[client] ?? client;

const T = {
  nb: {
    period: (d: number) => (d === 1 ? "i dag" : `siste ${d} dager`),
    topPass: "Mest spurte fjellovergang",
    topRoad: "Mest spurte veg",
    topTunnel: "Mest spurte tunnel",
    calls: (n: string, p: string) => `${n} spørsmål fra KI-assistenter ${p}`,
    topThree: (p: string) => `Topp 3 fjelloverganger ${p}`,
    total: "Spørsmål fra KI-assistenter",
    totalLine: (p: string, apps: number) => `${p}, fra ${apps} ${apps === 1 ? "app" : "apper"}`,
    riser: "Mer enn i går",
    riserLine: (name: string, x: string) => `${name} fikk ${x} så mange spørsmål i dag som i går`,
    height: (m: string) => `${m} moh.`,
    perDay: "Spørsmål per dag",
    intent: "Hvorfor assistentene spør",
    intentLine: (pct: number) => `${pct} % av spørsmålene som oppga en grunn`,
    apps: (p: string) => `Hvor spørsmålene kommer fra ${p}`,
    convos: "Samtaler der KI-assistenter hentet vegdata",
    convoApps: (p: string) => `Samtaler som hentet vegdata, ${p}`,
    others: "Andre",
    convosLine: (p: string) => `${p[0].toUpperCase()}${p.slice(1)}`,
    footer: "vegmcp.no · anonyme tellinger av spørsmål fra KI-assistenter · vegdata: Statens vegvesen (NLOD)",
    intents: { trip_planning: "Planlegger tur", commute: "Pendling", heavy_vehicle: "Tungtransport", cabin_holiday: "Hytte og ferie", checking_conditions: "Sjekker forholdene", other: "Annet" } as Record<string, string>,
    num: "nb-NO",
  },
  en: {
    period: (d: number) => (d === 1 ? "today" : `in the last ${d} days`),
    topPass: "Most asked-about mountain pass",
    topRoad: "Most asked-about road",
    topTunnel: "Most asked-about tunnel",
    calls: (n: string, p: string) => `${n} questions from AI assistants ${p}`,
    topThree: (p: string) => `Top 3 mountain passes ${p}`,
    total: "Questions from AI assistants",
    totalLine: (p: string, apps: number) => `${p[0].toUpperCase()}${p.slice(1)}, from ${apps} ${apps === 1 ? "app" : "apps"}`,
    riser: "More than yesterday",
    riserLine: (name: string, x: string) => `${name} got ${x} as many questions today as yesterday`,
    height: (m: string) => `${m} m above sea level`,
    perDay: "Questions per day",
    intent: "Why assistants ask",
    intentLine: (pct: number) => `${pct}% of the questions that gave a reason`,
    apps: (p: string) => `Where the questions come from ${p}`,
    convos: "Conversations where AI assistants fetched road data",
    convoApps: (p: string) => `Conversations that fetched road data, ${p}`,
    others: "Others",
    convosLine: (p: string) => `${p[0].toUpperCase()}${p.slice(1)}`,
    footer: "vegmcp.no · anonymous counts of AI assistant questions · road data: Statens vegvesen (NLOD)",
    intents: { trip_planning: "Trip planning", commute: "Commuting", heavy_vehicle: "Heavy vehicles", cabin_holiday: "Cabin and holiday", checking_conditions: "Checking conditions", other: "Other" } as Record<string, string>,
    num: "en-GB",
  },
};

export const footerText = (lang: CardLang) => T[lang].footer;

/** The headlines worth posting for this period, best first. Empty when there is too little. */
export function insightCards(stats: Stats, lang: CardLang, ctx: CardContext = {}): Card[] {
  const t = T[lang];
  const n = (v: number) => v.toLocaleString(t.num);
  const p = t.period(stats.days);
  const cards: Card[] = [];
  const items = stats.items.filter((r) => r.calls >= SHARE_MIN);
  const first = (kind: string) => items.find((r) => r.kind === kind);
  const profile = (name: string) => ctx.profileOf?.(name);
  const road = (kind: string, name: string) => ctx.roadOf?.(kind, name) ?? (kind === "pass" ? profile(name)?.road : undefined);
  const extras = (kind: string, name: string): Pick<Card, "road" | "graph"> => {
    const r = road(kind, name);
    const pr = kind === "pass" ? profile(name) : undefined;
    return {
      ...(r && roadSign(r) ? { road: r } : {}),
      ...(pr && pr.elevation.length >= 2 ? { graph: { kind: "profile", elevation: pr.elevation, lowestM: pr.lowestM, highestM: pr.highestM } } : {}),
    };
  };

  const pass = first("pass");
  if (pass) cards.push({ id: "top-pass", kicker: t.topPass, big: pass.name, line: t.calls(n(pass.calls), p), ...extras("pass", pass.name) });

  const passes = items.filter((r) => r.kind === "pass").slice(0, 3);
  if (passes.length === 3) {
    cards.push({ id: "top-three", kicker: t.topThree(p), big: "", line: "", rows: passes.map((r) => {
      const rd = road("pass", r.name);
      return { label: r.name, value: n(r.calls), ...(rd && roadSign(rd) ? { road: rd } : {}) };
    }) });
  }

  const apps = stats.clients.filter((c) => c.calls >= SHARE_MIN && !c.client.startsWith("ua:"));
  if (stats.totals.calls >= SHARE_MIN) {
    // perDay comes newest first; the graph reads left to right, oldest first.
    const values = [...stats.perDay].reverse().map((d) => d.calls);
    cards.push({ id: "total", kicker: t.total, big: n(stats.totals.calls), line: t.totalLine(p, apps.length), ...(values.length >= 2 ? { graph: { kind: "daily", values } } : {}) });
  }

  const riser = biggestRise(stats);
  if (riser) {
    const x = riser.ratio >= 10 ? `${Math.round(riser.ratio)}×` : `${riser.ratio.toLocaleString(t.num, { maximumFractionDigits: 1 })}×`;
    cards.push({ id: "riser", kicker: t.riser, big: x, line: t.riserLine(riser.name, x), ...extras(riser.kind, riser.name) });
  }

  const given = stats.intents.filter((r) => r.intent !== "(none)");
  const givenTotal = given.reduce((s, r) => s + r.calls, 0);
  const topIntent = given[0];
  if (topIntent && topIntent.calls >= SHARE_MIN && givenTotal >= 2 * SHARE_MIN) {
    cards.push({ id: "intent", kicker: t.intent, big: t.intents[topIntent.intent] ?? topIntent.intent, line: t.intentLine(Math.round((topIntent.calls / givenTotal) * 100)) });
  }

  const named = apps.reduce((s, c) => s + c.calls, 0);
  if (apps.length >= 2 && named > 0) {
    cards.push({ id: "apps", kicker: t.apps(p), big: "", line: "", rows: apps.slice(0, 3).map((c) => ({ label: appName(c.client), value: `${Math.round((c.calls / named) * 100)} %`.replace(" %", lang === "en" ? "%" : " %") })) });
  }

  // Conversations that called at least one tool. Named apps with enough of them get a row;
  // unnamed apps and small ones are added up as "Others", shown only when that sum is big enough too.
  const withTools = stats.conversations.reduce((s, c) => s + c.withTools, 0);
  if (withTools >= SHARE_MIN) {
    const shown = stats.conversations.filter((c) => c.withTools >= SHARE_MIN && !c.client.startsWith("ua:")).sort((a, b) => b.withTools - a.withTools).slice(0, 3);
    cards.push({ id: "conversations", kicker: t.convos, big: n(withTools), line: t.convosLine(p) });
    const rest = withTools - shown.reduce((s, c) => s + c.withTools, 0);
    const rows = shown.map((c) => ({ label: appName(c.client), value: n(c.withTools) }));
    if (rest >= SHARE_MIN) rows.push({ label: t.others, value: n(rest) });
    if (rows.length >= 2) cards.push({ id: "conversation-apps", kicker: t.convoApps(p), big: "", line: "", rows });
  }

  for (const [kind, kicker, id] of [["road", t.topRoad, "top-road"], ["tunnel", t.topTunnel, "top-tunnel"]] as const) {
    const r = first(kind);
    if (!r) continue;
    if (kind === "road") cards.push({ id, kicker, big: r.name, line: t.calls(n(r.calls), p), ...(roadSign(r.name) ? { bigSign: true } : {}) });
    else cards.push({ id, kicker, big: r.name, line: t.calls(n(r.calls), p), ...extras(kind, r.name) });
  }
  return cards;
}

/** Biggest rise from yesterday to today, when both days have enough to compare. */
export function biggestRise(stats: Stats): { kind: string; name: string; ratio: number } | null {
  const today = new Map(stats.recent.filter((r) => r.day === "today").map((r) => [`${r.kind}|${r.name}`, r]));
  let riser: { kind: string; name: string; ratio: number } | null = null;
  for (const y of stats.recent.filter((r) => r.day === "yesterday" && r.calls >= SHARE_MIN)) {
    const now = today.get(`${y.kind}|${y.name}`);
    if (!now || now.calls < SHARE_MIN) continue;
    const ratio = now.calls / y.calls;
    if (ratio >= 1.5 && (!riser || ratio > riser.ratio)) riser = { kind: y.kind, name: y.name, ratio };
  }
  return riser;
}

/** The passes whose height profile a card will draw: the most asked-about pass and the biggest riser. */
export function profileNames(stats: Stats): string[] {
  const names = new Set<string>();
  const top = stats.items.find((r) => r.kind === "pass" && r.calls >= SHARE_MIN);
  if (top) names.add(top.name);
  const riser = biggestRise(stats);
  if (riser?.kind === "pass") names.add(riser.name);
  return [...names];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// The picture uses Helvetica, or Arial where Helvetica is missing: the same fonts in the browser
// and in the downloaded PNG (an SVG drawn as an image can't load the page's web fonts). These are
// their advance widths in thousandths of the font size, so text is measured, not guessed, and a
// name can be sized to fit instead of being cut. Helvetica Neue runs a little wider, hence SLACK.
const BOLD_W: Record<string, number> = {
  " ": 278, a: 556, b: 611, c: 556, d: 611, e: 556, f: 333, g: 611, h: 611, i: 278, j: 278, k: 556, l: 278, m: 889, n: 611, o: 611, p: 611, q: 611, r: 389, s: 556, t: 333, u: 611, v: 556, w: 778, x: 556, y: 556, z: 500,
  A: 722, B: 722, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 556, K: 722, L: 611, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  æ: 889, ø: 611, å: 556, Æ: 1000, Ø: 778, Å: 722, é: 556, ö: 611, ä: 556, ü: 611, á: 556, Á: 722,
  ".": 278, ",": 278, "-": 333, "–": 556, "(": 333, ")": 333, ":": 333, "·": 278, "%": 889, "×": 584, "'": 238, "/": 278, "&": 722, "…": 1000,
};
const REG_W: Record<string, number> = {
  " ": 278, a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500, l: 222, m: 833, n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  æ: 889, ø: 611, å: 556, Æ: 1000, Ø: 778, Å: 667, é: 556, ö: 556, ä: 556, ü: 556, á: 556, Á: 667,
  ".": 278, ",": 278, "-": 333, "–": 556, "(": 333, ")": 333, ":": 278, "·": 278, "%": 889, "×": 584, "'": 191, "/": 278, "&": 667, "…": 1000,
};
const SLACK = 1.06;

/** How wide `text` draws at `size` px: bold from weight 600 up, regular below. */
export function textWidth(text: string, size: number, weight = 700): number {
  const table = weight >= 600 ? BOLD_W : REG_W;
  let w = 0;
  for (const ch of text) w += table[ch] ?? (/\d/.test(ch) ? 556 : weight >= 600 ? 611 : 556);
  return (w / 1000) * size * SLACK;
}

/**
 * Breaks text into lines no wider than `maxWidth`, only at spaces and after a dash between
 * words, never inside a word: a name keeps every letter on one line. A word wider than the
 * line gets a line of its own; callers shrink the text until it fits (see fit below).
 */
export function wrapText(text: string, maxWidth: number, size: number, weight = 700): string[] {
  const words = text.split(/\s+/).filter(Boolean).flatMap((w) => w.split(/(?<=[a-zæøå]–)(?=[A-ZÆØÅa-zæøå])/));
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const joined = !line ? word : line.endsWith("–") ? line + word : `${line} ${word}`;
    if (!line || textWidth(joined, size, weight) <= maxWidth) line = joined;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** The largest size from `max` down to `min` at which the text fits in `maxLines` lines of `maxWidth`. */
function fit(text: string, maxWidth: number, max: number, min: number, maxLines: number, weight = 800): { size: number; lines: string[] } {
  for (let size = max; size > min; size -= 2) {
    const lines = wrapText(text, maxWidth, size, weight);
    if (lines.length <= maxLines && lines.every((l) => textWidth(l, size, weight) <= maxWidth)) return { size, lines };
  }
  // Too long even at the smallest size: keep whole words and end with "…".
  const lines = wrapText(text, maxWidth, min, weight);
  if (lines.length > maxLines) {
    const words = lines.slice(maxLines - 1).join(" ").split(" ");
    while (words.length > 1 && textWidth(`${words.join(" ")}…`, min, weight) > maxWidth) words.pop();
    lines.splice(maxLines - 1, lines.length, `${words.join(" ")}…`);
  }
  return { size: min, lines };
}

/** How wide a road number sign `height` px tall is. */
export function signWidth(road: string, height: number): number {
  return textWidth(road, height * 0.62, 800) + height * 0.6;
}

/**
 * A road number sign as Norwegian roads have them: E-roads and riksveier green with white text,
 * fylkesveier white with black text, each with a band inside a thin rim. The same rule and
 * colours as the .sign badges on the site (lib/board.ts and site.css). Drawn by us, no sign image.
 */
export function signSvg(road: string, x: number, top: number, height: number): string {
  const kind = roadSign(road);
  if (!kind) return "";
  const green = kind !== "fv";
  const [rim, band, field, ink] = green ? ["#00784a", "#ffffff", "#00784a", "#ffffff"] : ["#ffffff", "#1a1a1a", "#ffffff", "#1a1a1a"];
  const w = signWidth(road, height);
  const r = height * 0.22;
  const a = Math.max(1, height * 0.05);
  const b = Math.max(1.5, height * 0.08);
  const size = height * 0.62;
  const rect = (inset: number, fill: string) =>
    `<rect x="${(x + inset).toFixed(1)}" y="${(top + inset).toFixed(1)}" width="${(w - 2 * inset).toFixed(1)}" height="${(height - 2 * inset).toFixed(1)}" rx="${Math.max(0, r - inset).toFixed(1)}" fill="${fill}"/>`;
  // Capitals are about 0.72 of the font size tall; the baseline sits so they are centred.
  const baseline = top + height / 2 + size * 0.36;
  return `<g data-sign="${kind}">${rect(0, rim)}${rect(a, band)}${rect(a + b, field)}` +
    `<text x="${(x + w / 2).toFixed(1)}" y="${baseline.toFixed(1)}" font-family="${FONT}" font-size="${Math.round(size)}" font-weight="800" fill="${ink}" text-anchor="middle">${esc(road)}</text></g>`;
}

const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

/** Points for a line through `values`, spread across the full width, between `top` and `bottom`. */
function linePoints(values: number[], W: number, top: number, bottom: number, lo: number, hi: number): [number, number][] {
  const span = hi - lo || 1;
  return values.map((v, i) => [(i / (values.length - 1)) * W, bottom - ((v - lo) / span) * (bottom - top)]);
}

/**
 * The card as an SVG picture: the blue of a Norwegian road sign, a graph along the bottom drawn as
 * a road over a ridge (the pass's real height profile, or the calls per day), the headline large
 * and the credit small. Every name keeps its letters together: text shrinks to fit, it never splits.
 */
export function cardSvg(card: Card, format: Format, lang: CardLang): string {
  const t = T[lang];
  const [W, H] = SIZE[format];
  const pad = format === "wide" ? 72 : 80;
  const inner = W - 2 * pad;
  const footSize = format === "wide" ? 20 : 22;
  // The credit breaks between its parts, never inside a name.
  const footLines: string[] = [];
  for (const part of t.footer.split(" · ")) {
    const last = footLines.length - 1;
    if (last >= 0 && textWidth(`${footLines[last]} · ${part}`, footSize, 600) <= inner) footLines[last] += ` · ${part}`;
    else footLines.push(part);
  }
  // The road runs along the bottom, above the credit; text stays clear of it and its label.
  const base = H - 80 - (footLines.length - 1) * footSize * 1.3;
  const graph = card.graph;
  const gTop = base - (format === "wide" ? 120 : 150);
  const gBottom = base + 14;
  const labelSize = format === "wide" ? 22 : 26;
  const limit = graph ? gTop - labelSize - 30 : base - 70;

  let out: string[] = [];
  let y = 0;
  const text = (x: number, yy: number, size: number, weight: number, body: string, fill = "#ffffff", anchor = "start") =>
    out.push(`<text x="${Math.round(x)}" y="${Math.round(yy)}" font-family="${FONT}" font-size="${Math.round(size)}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(body)}</text>`);
  // Draw at full size, then smaller until everything sits above the graph.
  for (let scale = 1; scale >= 0.5; scale -= 0.05) {
    out = [];
    const kickerSize = Math.round((format === "wide" ? 34 : 40) * Math.max(scale, 0.8));
    y = pad + kickerSize * 1.15;
    // The road's sign leads the kicker, centred on its capitals, like a sign before a place name.
    const signH = kickerSize * 1.35;
    const signW = card.road ? signWidth(card.road, signH) : 0;
    const kx = pad + (signW ? signW + kickerSize * 0.45 : 0);
    if (card.road) out.push(signSvg(card.road, pad, y - kickerSize * 0.36 - signH / 2, signH));
    for (const l of wrapText(card.kicker, W - pad - kx, kickerSize, 700)) {
      text(kx, y, kickerSize, 700, l, "#cfe2f5");
      y += kickerSize * 1.25;
    }
    y += 24 * scale;
    if (card.rows) {
      // One size for all rows: the largest at which every name fits whole beside its number.
      const rowMax = (format === "wide" ? 56 : 64) * scale;
      let rowSize = rowMax;
      const need = (r: { label: string; value: string; road?: string }, size: number) =>
        size + (r.road ? signWidth(r.road, size * 0.8) + size * 0.3 : 0) + textWidth(r.label, size, 800) + size * 0.5 + textWidth(r.value, size * 0.8, 700);
      while (rowSize > 24 && card.rows.some((r) => need(r, rowSize) > inner)) rowSize -= 2;
      card.rows.forEach((r, i) => {
        y += rowSize * 1.1;
        text(pad, y, rowSize * 0.7, 800, `${i + 1}`, "#9cc3ea");
        let x = pad + rowSize;
        if (r.road) {
          const h = rowSize * 0.8;
          out.push(signSvg(r.road, x, y - rowSize * 0.36 - h / 2, h));
          x += signWidth(r.road, h) + rowSize * 0.3;
        }
        const room = W - pad - textWidth(r.value, rowSize * 0.8, 700) - rowSize * 0.5 - x;
        const label = fit(r.label, room, rowSize, rowSize, 1).lines[0]!;
        text(x, y, rowSize, 800, label);
        text(W - pad, y, rowSize * 0.8, 700, r.value, "#ffffff", "end");
        y += rowSize * 0.45;
      });
    } else {
      const bigMax = (format === "wide" ? 150 : 170) * scale;
      if (card.bigSign) {
        const h = bigMax * 0.95;
        out.push(signSvg(card.big, pad, y, h));
        y += h;
      } else {
        const { size, lines } = fit(card.big, inner, bigMax, 40, 2);
        for (const l of lines) {
          y += size * 0.95;
          text(pad, y, size, 800, l);
        }
      }
      y += 30 * scale;
      const lineSize = (format === "wide" ? 36 : 42) * Math.max(scale, 0.75);
      for (const l of wrapText(card.line, inner, lineSize, 500).slice(0, 3)) {
        y += lineSize * 1.3;
        text(pad, y, lineSize, 500, l);
      }
    }
    if (y <= limit) break;
  }

  let scene: string;
  if (graph) {
    // The graph is the road: its line climbs and falls with the real numbers, over a ridge filled below it.
    const values = graph.kind === "profile" ? graph.elevation : graph.values;
    const lo = graph.kind === "profile" ? graph.lowestM : 0;
    const hi = graph.kind === "profile" ? graph.highestM : Math.max(...values);
    const pts = linePoints(values, W, gTop, gBottom, Math.min(lo, ...values), Math.max(hi, ...values));
    const d = pts.map(([x, yy], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${yy.toFixed(1)}`).join(" ");
    const fill = `${d} L${W} ${H} L0 ${H} Z`;
    // The label sits over the highest point, kept inside the frame.
    const peak = values.indexOf(Math.max(...values));
    const [px, py] = pts[peak]!;
    const label = graph.kind === "profile" ? t.height(Math.round(graph.highestM).toLocaleString(t.num)) : t.perDay;
    const lw = textWidth(label, labelSize, 700);
    const lx = graph.kind === "profile" ? Math.min(Math.max(px - lw / 2, pad), W - pad - lw) : W - pad - lw;
    const ly = graph.kind === "profile" ? py - 20 : gTop - 20;
    scene = `<path d="${fill}" fill="#004a8f"/>` +
      `<path d="${d}" fill="none" stroke="#e8eef4" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>` +
      `<path d="${d}" fill="none" stroke="#0057a8" stroke-width="2" stroke-dasharray="22 18" stroke-linejoin="round" opacity=".9"/>` +
      (graph.kind === "profile"
        ? `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="7" fill="#ffffff"/>`
        // One dot a day, so a few days read as days rather than as a smooth trend.
        : values.length <= 31 ? pts.map(([x, yy]) => `<circle cx="${Math.min(Math.max(x, 8), W - 8).toFixed(1)}" cy="${yy.toFixed(1)}" r="6" fill="#ffffff"/>`).join("") : "") +
      `<text x="${Math.round(lx)}" y="${Math.round(ly)}" font-family="${FONT}" font-size="${labelSize}" font-weight="700" fill="#cfe2f5" data-graph="${graph.kind}">${esc(label)}</text>`;
  } else {
    // No numbers to draw: a plain ridge, with no road line pretending to be a graph.
    const ridge = `M0 ${base} L${W * 0.18} ${base - 70} L${W * 0.3} ${base - 40} L${W * 0.48} ${base - 120} L${W * 0.62} ${base - 60} L${W * 0.78} ${base - 95} L${W} ${base - 30} L${W} ${H} L0 ${H} Z`;
    scene = `<path d="${ridge}" fill="#004a8f"/>`;
  }
  const foot = footLines
    .map((l, i) => `<text x="${pad}" y="${Math.round(H - 28 - (footLines.length - 1 - i) * footSize * 1.3)}" font-family="${FONT}" font-size="${footSize}" font-weight="600" fill="#ffffff">${esc(l)}</text>`)
    .join("");
  const alt = [card.kicker, card.road, card.big, card.line, ...(card.rows ?? []).map((r) => `${r.label} ${r.value}`)].filter(Boolean).join(". ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(alt)}">` +
    `<rect width="${W}" height="${H}" fill="#0057a8"/>` + scene +
    `<g transform="translate(0 ${Math.round(Math.max(0, limit - y) / 2)})">${out.join("")}</g>` + foot + `</svg>`;
}
