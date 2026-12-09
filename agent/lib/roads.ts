// Normalise Norwegian road references: "E 16", "Rv7", "RV 7", "riksveg 7",
// "Fv55", "fylkesvei 55" -> "E16", "Rv7", "Fv55".
const PATTERNS: Array<[RegExp, string]> = [
  [/^e\s*-?\s*(\d+)$/i, "E"],
  [/^(?:rv|riksve[gi]|r)\s*-?\s*(\d+)$/i, "Rv"],
  [/^(?:fv|fylkesve[gi]|f)\s*-?\s*(\d+)$/i, "Fv"],
  [/^(?:kv|kommunal\s*ve[gi]|k)\s*-?\s*(\d+)$/i, "Kv"],
];

export function normaliseRoad(input: string | undefined | null): string | null {
  if (!input) return null;
  const s = String(input).trim().replace(/\./g, "");
  for (const [re, prefix] of PATTERNS) {
    const m = s.match(re);
    if (m) return `${prefix}${Number(m[1])}`;
  }
  return null;
}

/** Pull every road reference out of free text, e.g. a Norwegian comment. */
export function roadsInText(text: string): string[] {
  const out = new Set<string>();
  const re = /\b(E|Rv|RV|rv|Fv|FV|fv)\s?-?\s?(\d{1,4})\b/g;
  for (const m of text.matchAll(re)) {
    const n = normaliseRoad(`${m[1]}${m[2]}`);
    if (n) out.add(n);
  }
  return [...out];
}
