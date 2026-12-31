# Design decisions

Each entry: the decision, where it applies, why, the evidence, exceptions, and a bad and a good example. "Source" is where the decision came from. When the reason wasn't written down, the entry says "no reason recorded".

## Mobile first

- **Decision:** design for 360 px wide first, then let wider screens add space. Write the phone rule first and put wider screens in `@media (min-width: …)`. Don't patch phones with `max-width` overrides.
- **Scope:** every page in `web/`.
- **Why:** most visitors read vegmcp.no on a phone, often in the car park before the pass.
- **Source:** Knut, Dec 11 2026: "Mobile is a really important surface for us".
- **Bad:** a desktop grid with `@media (max-width: 600px) { … }` to undo it on phones.
- **Good:** a one-column `.stack` that becomes two columns in `@media (min-width: 768px)`.

## Use the tokens

- **Decision:** use the tokens and primitives at the top of `web/src/styles/site.css`: spacing `--space-1` to `--space-7`, `--gutter` for the page edge, `--tap` for anything pressed, and `.stack`, `.cluster`, `.row` and `.container` for layout. Don't add new pixel values for spacing when a token fits.
- **Scope:** all CSS in `web/`.
- **Why:** no reason recorded beyond keeping spacing consistent.
- **Bad:** `margin-top: 18px`.
- **Good:** `margin-top: var(--space-4)`.

## Tap targets

- **Decision:** anything you can press is at least 44 px tall (`--tap`).
- **Scope:** links styled as buttons, buttons, header links, toggles.
- **Why:** no reason recorded; 44 px is the common minimum for a finger.
- **Evidence:** `scripts/check-layout.mjs` fails a header link under 44 px.

## One-line rows never wrap

- **Decision:** header, nav and other one-line rows never wrap: `.row` or `white-space: nowrap`, with a short label for phones where the full one won't fit (the about link shows "Om" / "About" under 480 px). The header lives in `web/src/components/SiteHeader.astro` only; every layout uses it.
- **Why:** no reason recorded.
- **Evidence:** `check:layout` fails if a header link or the pilot badge breaks onto a second line, or the header's two halves land on separate rows.

## Nothing past the side of the screen

- **Decision:** long names, road signs and message text wrap inside their box; wide tables and code blocks scroll inside their own box. Message text uses `overflow-wrap: anywhere` (break-word alone still lets a grid or flex item grow), grid and flex children keep `min-width: 0`, and addresses in messages show as short links (`messageParts` in `web/src/lib/board.ts`, used by `web/src/components/Message.astro`).
- **Why:** one long address in a Vegvesen message on Hemsedalsfjellet pushed the whole board past the side of phones.
- **Source:** Knut, Dec 11 2026: "Always check for overflow issues."
- **How to check:** with long real-world content, not tidy test strings. Vegvesen messages carry bare addresses and long compound words. When you add a page or a field that shows outside text, give the layout fixtures in `web/src/lib/roads.ts` a long unbroken example of it.
- **Evidence:** `check:layout` fails on anything wider than the screen at 360, 390 and 768 px.

## Text wraps well

- **Decision:** headings use `text-wrap-style: balance`; paragraphs, list items and messages use `text-wrap-style: pretty` (set at the top of `site.css`). Use the longhand, so `white-space: nowrap` on one-line rows still holds.
- **Source:** Knut, Dec 11 2026: "You should also use text wrap pretty where it makes sense".
- **Bad:** `text-wrap: pretty` on a nav row (the shorthand resets `white-space`).
- **Good:** `text-wrap-style: pretty` on `p`.

## No coloured side-border boxes

- **Decision:** a card, callout or quote never gets a thick or coloured border on one side (`border-left`, `border-inline-start`, an inset shadow or a pseudo-element bar doing the same). Show state with the status dot and coloured label the board uses (`.board .state`, `.lvl`), and set boxes apart with `--tint` and a 1px `--line` border all round.
- **Scope:** vegmcp and roadmcp.
- **Why:** it reads as generic AI-made design.
- **Source:** Knut, Dec 13 2026: "can we ban the left border box AI slop from both codebases".
- **Evidence:** `test/style.test.ts` fails on a side border wider than 1px or an inset bar.
- **Bad:** `.note { border-left: 4px solid var(--warn); }`
- **Good:** `.note { background: var(--tint); border: 1px solid var(--line); }` with a status dot in the label.

## All URLs are links

- **Decision:** kept in `AGENTS.md` (Rules: "All URLs are links"), where Knut asked for it. Read it there.
- **Source:** Knut, Dec 12 2026: "All urls should be links. Add that to agents.md too".

## Hero scenes

- **Full-bleed pictures** keep what matters in the middle of the drawing, or say with `preserveAspectRatio` which edge to keep, because a phone shows only a slice. Check the moving parts on a phone: cars, signs and barriers have to be on the visible part of the road. No reason recorded beyond that.
- **Wide screens:** the scenes are a strip three 1320-unit canvases wide, with the landscape mirrored either side (`web/src/lib/scene-wide.ts`), so a monitor up to 3960 px wide sees the whole range instead of a scaled-up slice with the peaks cut off. Anything that spans the scene (sky, clouds, fog, flashes, flakes) spans `SPAN`, not 0 to 1320. Check 1440, 1800, 2560 and 3440 px too. Evidence: `check:layout` fails if a scene cuts its peaks off.
- **Depth** follows `web/src/lib/scene-layers.ts`: far-side posts, the far lane, the near lane, the lay-by, near-side posts, then the ground in front. Draw anything new inside the `data-layer` group it belongs to, and mark every vehicle with `data-vehicle` and `data-lane`. Evidence: `check:layout` renders every kind of scene at `/dev/scenes` and fails if a vehicle sits in the wrong layer.
- **Sky behind the hills:** the far hills are see-through for haze, so the sky (sun, moon, stars, clouds) is clipped above their ridge. Why: otherwise the sun shines through the mountains. Source: Knut, Dec 14 2026. Evidence: `test/style.test.ts`.

## Desktop alignment

- **Decision:** at 1280, 1920 and 2560 px every heading starts on the header's left edge, so no section sits centred or indented on its own.
- **Why:** the questions on the front page and the text on the about pages used to be centred at 1920 px. No other reason recorded.
- **Evidence:** `check:layout` (desktop widths).

## The live board

- On load the board always shows the newest status we have: the live read, or the history log when the live read is slow. Never a "loading" message in place of rows we could show.
- While the browser checks for newer data, say so in the small line beside the heading ("ser etter oppdateringer …" / "checking for updates …") and swap rows in place when the answer comes. That line keeps its space when hidden.
- No layout shift: keep row order and row heights stable, and don't replace the board with an empty or loading state once it has rows.
- **Why:** no reason recorded beyond what the rules say. See `data-states.md` for the general pattern.

## Copy on the page

- Norwegian first, English with the same facts in the same order; Statens vegvesen's message text stays in Norwegian and unchanged; credit the source on every page. These live in `AGENTS.md` (Rules), because they cover more than design.
- Cite the source for chain and vehicle advice too. Source: Knut, Dec 13 2026: "Its fairly important that we cite sources also for chain stuff".
