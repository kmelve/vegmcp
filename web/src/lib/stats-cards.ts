// Insight cards for the private stats page (pages/stats.astro): a few headlines from the usage
// counts, each drawn as a picture Knut can post (16:9 for X and LinkedIn, 1:1 for Instagram).
//
// Share-safe by design: a card only uses totals, never visitor counts, and leaves out any
// pass, road, tunnel, app or reason with fewer than SHARE_MIN calls, so nothing on a card can
// point to one person. Apps that gave no name (the "ua:" ones) never show.

import type { Stats } from "./stats";

export const SHARE_MIN = 5;
export type CardLang = "nb" | "en";
export type Format = "wide" | "square";
export const SIZE: Record<Format, [number, number]> = { wide: [1200, 675], square: [1080, 1080] };

export interface Card {
  id: string;
  kicker: string;
  big: string;
  line: string;
  rows?: { label: string; value: string }[];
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
    intent: "Hvorfor assistentene spør",
    intentLine: (pct: number) => `${pct} % av spørsmålene som oppga en grunn`,
    apps: (p: string) => `Hvor spørsmålene kommer fra ${p}`,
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
    intent: "Why assistants ask",
    intentLine: (pct: number) => `${pct}% of the questions that gave a reason`,
    apps: (p: string) => `Where the questions come from ${p}`,
    footer: "vegmcp.no · anonymous counts of AI assistant questions · road data: Statens vegvesen (NLOD)",
    intents: { trip_planning: "Trip planning", commute: "Commuting", heavy_vehicle: "Heavy vehicles", cabin_holiday: "Cabin and holiday", checking_conditions: "Checking conditions", other: "Other" } as Record<string, string>,
    num: "en-GB",
  },
};

export const footerText = (lang: CardLang) => T[lang].footer;

/** The headlines worth posting for this period, best first. Empty when there is too little. */
export function insightCards(stats: Stats, lang: CardLang): Card[] {
  const t = T[lang];
  const n = (v: number) => v.toLocaleString(t.num);
  const p = t.period(stats.days);
  const cards: Card[] = [];
  const items = stats.items.filter((r) => r.calls >= SHARE_MIN);
  const first = (kind: string) => items.find((r) => r.kind === kind);

  const pass = first("pass");
  if (pass) cards.push({ id: "top-pass", kicker: t.topPass, big: pass.name, line: t.calls(n(pass.calls), p) });

  const passes = items.filter((r) => r.kind === "pass").slice(0, 3);
  if (passes.length === 3) {
    cards.push({ id: "top-three", kicker: t.topThree(p), big: "", line: "", rows: passes.map((r) => ({ label: r.name, value: n(r.calls) })) });
  }

  const apps = stats.clients.filter((c) => c.calls >= SHARE_MIN && !c.client.startsWith("ua:"));
  if (stats.totals.calls >= SHARE_MIN) cards.push({ id: "total", kicker: t.total, big: n(stats.totals.calls), line: t.totalLine(p, apps.length) });

  // Biggest rise from yesterday to today, when both days have enough to compare.
  const today = new Map(stats.recent.filter((r) => r.day === "today").map((r) => [`${r.kind}|${r.name}`, r]));
  let riser: { name: string; ratio: number } | null = null;
  for (const y of stats.recent.filter((r) => r.day === "yesterday" && r.calls >= SHARE_MIN)) {
    const now = today.get(`${y.kind}|${y.name}`);
    if (!now || now.calls < SHARE_MIN) continue;
    const ratio = now.calls / y.calls;
    if (ratio >= 1.5 && (!riser || ratio > riser.ratio)) riser = { name: y.name, ratio };
  }
  if (riser) {
    const x = riser.ratio >= 10 ? `${Math.round(riser.ratio)}×` : `${riser.ratio.toLocaleString(t.num, { maximumFractionDigits: 1 })}×`;
    cards.push({ id: "riser", kicker: t.riser, big: x, line: t.riserLine(riser.name, x) });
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

  for (const [kind, kicker, id] of [["road", t.topRoad, "top-road"], ["tunnel", t.topTunnel, "top-tunnel"]] as const) {
    const r = first(kind);
    if (r) cards.push({ id, kicker, big: r.name, line: t.calls(n(r.calls), p) });
  }
  return cards;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Breaks text into lines of at most `max` characters, at spaces where it can. */
export function wrapText(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    for (let w = word; w; ) {
      const piece = w.length > max ? w.slice(0, max - 1) + "-" : w;
      w = w.length > max ? w.slice(max - 1) : "";
      if (!line) line = piece;
      else if (line.length + 1 + piece.length <= max) line += ` ${piece}`;
      else {
        lines.push(line);
        line = piece;
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

const FONT = "Overpass, 'Helvetica Neue', Helvetica, Arial, sans-serif";
// Average glyph width for the bold big text, as a share of the font size.
const GLYPH = 0.6;

/**
 * The card as an SVG picture: the blue of a Norwegian road sign, a ridge and a road along the
 * bottom, the headline large and the credit small. Fonts fall back to Helvetica or Arial, so the
 * downloaded picture looks the same on any computer.
 */
export function cardSvg(card: Card, format: Format, lang: CardLang): string {
  const [W, H] = SIZE[format];
  const pad = format === "wide" ? 72 : 80;
  const inner = W - 2 * pad;
  const footSize = format === "wide" ? 20 : 22;
  // The credit breaks between its parts, never inside a name.
  const footMax = Math.floor(inner / (footSize * 0.5));
  const footLines: string[] = [];
  for (const part of T[lang].footer.split(" · ")) {
    const last = footLines.length - 1;
    if (last >= 0 && footLines[last].length + 3 + part.length <= footMax) footLines[last] += ` · ${part}`;
    else footLines.push(part);
  }
  // The road runs along the bottom, above the credit; text stays clear of it.
  const base = H - 80 - (footLines.length - 1) * footSize * 1.3;
  const limit = base - 70;
  let out: string[] = [];
  let y = 0;
  // Draw at full size, then smaller until everything sits above the credit line.
  for (let scale = 1; scale >= 0.5; scale -= 0.05) {
    out = [];
    y = pad + 40 * scale;
    const text = (x: number, yy: number, size: number, weight: number, body: string, fill = "#ffffff", anchor = "start") =>
      out.push(`<text x="${x}" y="${Math.round(yy)}" font-family="${FONT}" font-size="${Math.round(size)}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${esc(body)}</text>`);
    const kickerSize = (format === "wide" ? 34 : 40) * Math.max(scale, 0.8);
    for (const l of wrapText(card.kicker, Math.floor(inner / (kickerSize * 0.62)))) {
      text(pad, y, kickerSize, 700, l, "#cfe2f5");
      y += kickerSize * 1.25;
    }
    y += 24 * scale;
    if (card.rows) {
      const rowSize = (format === "wide" ? 56 : 64) * scale;
      card.rows.forEach((r, i) => {
        const maxChars = Math.floor((inner - rowSize * 4) / (rowSize * GLYPH));
        const label = r.label.length > maxChars ? r.label.slice(0, maxChars - 1) + "…" : r.label;
        y += rowSize * 1.1;
        text(pad, y, rowSize * 0.7, 800, `${i + 1}`, "#9cc3ea");
        text(pad + rowSize, y, rowSize, 800, label);
        text(W - pad, y, rowSize * 0.8, 700, r.value, "#ffffff", "end");
        y += rowSize * 0.45;
      });
    } else {
      const bigMax = (format === "wide" ? 150 : 170) * scale;
      // The largest size that fits the headline on at most two lines.
      let size = bigMax;
      let lines = wrapText(card.big, Math.floor(inner / (size * GLYPH)));
      while (lines.length > 2 && size > 40) {
        size -= 4;
        lines = wrapText(card.big, Math.floor(inner / (size * GLYPH)));
      }
      if (lines.length > 2) lines = [lines[0], `${lines.slice(1).join(" ").slice(0, Math.floor(inner / (size * GLYPH)) - 1)}…`];
      size = Math.min(size, Math.floor(inner / (Math.max(...lines.map((l) => l.length)) * GLYPH)));
      for (const l of lines) {
        y += size * 0.95;
        text(pad, y, size, 800, l);
      }
      y += 30 * scale;
      const lineSize = (format === "wide" ? 36 : 42) * Math.max(scale, 0.75);
      for (const l of wrapText(card.line, Math.floor(inner / (lineSize * 0.52))).slice(0, 3)) {
        y += lineSize * 1.3;
        text(pad, y, lineSize, 500, l);
      }
    }
    if (y <= limit) break;
  }

  // The ridge and the road: a pass seen from the side, the road climbing over it.
  const ridge = `M0 ${base} L${W * 0.18} ${base - 70} L${W * 0.3} ${base - 40} L${W * 0.48} ${base - 120} L${W * 0.62} ${base - 60} L${W * 0.78} ${base - 95} L${W} ${base - 30} L${W} ${H} L0 ${H} Z`;
  const road = `M0 ${base + 22} C${W * 0.3} ${base + 8}, ${W * 0.45} ${base - 48}, ${W * 0.55} ${base - 40} S${W * 0.85} ${base + 16}, ${W} ${base + 8}`;
  const foot = footLines
    .map((l, i) => `<text x="${pad}" y="${H - 28 - (footLines.length - 1 - i) * footSize * 1.3}" font-family="${FONT}" font-size="${footSize}" font-weight="600" fill="#ffffff">${esc(l)}</text>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc([card.kicker, card.big, card.line, ...(card.rows ?? []).map((r) => `${r.label} ${r.value}`)].filter(Boolean).join(". "))}">` +
    `<rect width="${W}" height="${H}" fill="#0057a8"/>` +
    `<path d="${ridge}" fill="#004a8f"/>` +
    `<path d="${road}" fill="none" stroke="#e8eef4" stroke-width="10" stroke-linecap="round" opacity=".85"/>` +
    `<path d="${road}" fill="none" stroke="#0057a8" stroke-width="2" stroke-dasharray="22 18" opacity=".9"/>` +
    `<g transform="translate(0 ${Math.round(Math.max(0, limit - y) / 2)})">${out.join("")}</g>` + foot + `</svg>`;
}
