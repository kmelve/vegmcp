import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

// The product-design skill holds the design rules that used to sit in AGENTS.md. Agents skip a
// skill they aren't pointed at, so AGENTS.md keeps a trigger, and every file the skill names exists.
const root = (p: string) => new URL(`../${p}`, import.meta.url);
const SKILL = ".claude/skills/product-design/SKILL.md";

test("AGENTS.md points to the product-design skill", () => {
  const agents = readFileSync(root("AGENTS.md"), "utf8");
  assert.ok(agents.includes(SKILL), "AGENTS.md names the skill's path");
  assert.ok(!agents.includes("## Mobile first"), "design rules live in the skill, not AGENTS.md");
});

test("the skill has its front matter and every reference it names", () => {
  const skill = readFileSync(root(SKILL), "utf8");
  assert.match(skill, /^---\nname: product-design\ndescription: .+\n---/);
  const refs = [...skill.matchAll(/`(references\/[\w-]+\.md)`/g)].map((m) => m[1]);
  assert.ok(refs.length >= 4, "the skill names its reference files");
  for (const ref of new Set(refs)) assert.ok(existsSync(root(`.claude/skills/product-design/${ref}`)), `${ref} exists`);
});

test("every design decision says where it came from or that no reason was recorded", () => {
  const decisions = readFileSync(root(".claude/skills/product-design/references/decisions.md"), "utf8");
  for (const entry of decisions.split(/\n## /).slice(1)) {
    const title = entry.split("\n")[0];
    assert.match(entry, /Source:|Why:|no reason recorded/i, `${title} gives a reason or says none was recorded`);
  }
});

test("borrowed rules keep their MIT notice and say whose they are", () => {
  const notice = readFileSync(root(".claude/skills/product-design/NOTICE.md"), "utf8");
  assert.match(notice, /Copyright \(c\) 2026 Emil Kowalski/);
  assert.match(notice, /Permission is hereby granted, free of charge/);
  for (const ref of ["mobile.md", "worst-case.md", "feedback-to-rules.md"]) {
    const text = readFileSync(root(`.claude/skills/product-design/references/${ref}`), "utf8");
    assert.match(text, /From Emil Kowalski/, `${ref} marks the borrowed rules as Emil Kowalski's`);
    assert.match(text, /NOTICE\.md/, `${ref} points to the licence`);
  }
});
