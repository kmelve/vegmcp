import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// AGENTS.md: no coloured left-border boxes. A side border is allowed only as a 1px hairline.
const ROOT = new URL("../web/src/", import.meta.url).pathname;
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(css|astro|ts|tsx)$/.test(name) ? [path] : [];
  });

const SIDE = /border-(?:left|right|inline-start|inline-end)(?:-width)?\s*:\s*([^;"'}]+)/gi;
const INSET_BAR = /box-shadow\s*:[^;]*inset\s+-?\d+(?:\.\d+)?px\s+0(?:px)?\s+0/gi;

test("no thick side borders or inset accent bars in the site", () => {
  const found: string[] = [];
  for (const file of files(ROOT)) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(SIDE)) {
      const width = /(\d+(?:\.\d+)?)px/.exec(m[1]);
      if (!width || Number(width[1]) > 1 || /\b(thick|medium)\b/.test(m[1])) found.push(`${file.replace(ROOT, "")}: ${m[0]}`);
    }
    for (const m of text.matchAll(INSET_BAR)) found.push(`${file.replace(ROOT, "")}: ${m[0]}`);
  }
  assert.deepEqual(found, [], "Use a status dot and a full 1px border instead of a side bar (AGENTS.md)");
});
