---
name: product-design
description: How vegmcp.no and the tool answers should look and behave. Load it before you change anything a visitor or an assistant sees (a page, a component, CSS, a hero scene, visitor copy, a tool's answer fields or text), and before you review such a change.
---

# Product design for vegmcp

vegmcp has one designer, Knut, and he gives the same feedback once. This skill holds what he has decided so you don't repeat a mistake he has already fixed. It covers the website in `web/` and how the MCP tools in `agent/` present data. Content, privacy, data and docs rules stay in `AGENTS.md`.

## 1. Pick a mode

Say which mode you are in before you start, then load only the files listed for it.

| Mode | When | Load |
| --- | --- | --- |
| shape | Deciding what a new page, section or answer should show and how | `references/decisions.md`, `references/data-states.md` |
| implement | Building or changing UI, CSS, a scene or a tool's answer | `references/decisions.md`, `references/checks.md`, plus `references/mobile.md` for CSS or anything pressed, and `references/data-states.md` if the change shows data that can be late, missing or wrong |
| review | Reading someone else's UI change, or your own before the PR | `references/decisions.md`, `references/checks.md`, `references/mobile.md` |
| copy | Visitor-facing text only | `AGENTS.md` (Rules) and the copy entries in `references/decisions.md` |
| harden | Making a page or answer hold up when data is stale, failed, empty, loading or simply long | `references/data-states.md`, `references/worst-case.md`, `references/checks.md` |

When Knut gives design feedback, also read `references/feedback-to-rules.md` and record it before you finish.

## 2. How to use the decisions

- A decision in `references/decisions.md` wins over what the code happens to do. Shipped code is evidence of what was built, not proof that it is right.
- Each entry says where its reason came from. Where no reason was recorded, the entry says so. Don't invent one.
- If a change has to break a decision, say so in the PR and ask Knut. Don't quietly add an exception.
- `mobile.md`, `worst-case.md` and parts of `feedback-to-rules.md` adapt Emil Kowalski's skills (MIT, `NOTICE.md`). They are his rules, not Knut's; Knut's decisions win where they differ.

## 3. Be honest about what you checked

- Never say a page looks right from reading code. A visual claim needs `npm run check:layout`, a screenshot, or a person looking at the preview.
- In the PR, list what really ran (tests, layout check, which widths) and what didn't. If CI didn't run, say so.
- List the pages to check on a phone, with the Vercel preview URL.
