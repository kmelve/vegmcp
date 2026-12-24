# vegmcp: keep the docs in step

vegmcp is an MCP server for Norwegian road status (mountain passes, tunnels, traffic messages) from Statens vegvesen, with a website at vegmcp.no. The eve framework notes further down apply to `agent/`.

When a change adds, removes or changes a tool, a data source, a setting, a page, a limit, what we measure, or anything else a user or another developer would notice, update the docs in the same pull request. Then read the FAQ as a new visitor would and add the questions the change is likely to raise.

## What to check

| File | What has to match the code |
| --- | --- |
| `web/src/content/about.ts` | The tools list under "Ett endepunkt for alle assistenter" / "One endpoint for every assistant" names every tool the public endpoint exposes, `report_problem` included (it is there whenever `SENTRY_DSN` is set, as on vegmcp.no). The data sources, the history log and "Hva vi måler" / "What we measure". `test/docs.test.ts` checks the tools list. |
| `web/src/content/copy.ts` | The front page: `board.lead`, `knows`, `passesLead`, `faq`, `credit`, `measured`. |
| `web/src/content/roads.ts` | Copy for the pass and tunnel pages. |
| `README.md` | The tools table, data sources, source modes, settings (every environment variable the code reads), history, limits, monitoring and project layout. |
| `web/public/llms.txt` | Tools and pages, for agents that read the site. |
| `web/src/lib/sitemap.ts` | The sitemap (`/sitemap.xml`, built per request from the history log): every public page in every language it has. Add a new kind of page here. |
| `web/src/content/footer.ts` | The site map in every footer: the picked passes and tunnels (slugs the log has), the routes, the data sources with their licences. |
| `agent/tools/*.ts` descriptions | What the tool returns, in the words the docs use. |

## Rules

- Norwegian (`nb`) is the default and English (`en`) follows it. Every change to visitor-facing text lands in both, with the same facts in the same order. Write each language naturally; don't translate word for word.
- Say only what the code does today. No "coming soon", no features from an open pull request, no numbers you haven't checked. Round counts that drift ("about 90 passes", "about 40 tunnels") and check them against `list_mountain_passes` and `tunnel_status` on vegmcp.no.
- Credit the data every time: "Kilde: Statens vegvesen" / "Source: Statens vegvesen", under the Norwegian Licence for Open Government Data (NLOD). Pages built from our own history say "Inneholder data under NLOD tilgjengeliggjort av Statens vegvesen". Never imply that vegmcp is made or endorsed by Statens vegvesen.
- Statens vegvesen's message text stays in Norwegian and unchanged, also in examples. Road numbers, status and times may be explained in the reader's language.
- Label what is still a pilot or in testing: the vegvesen.no read for tunnels and some passes, and the DATEX mountain pass feed, which Vegvesen calls early testing.
- Keep the safety line: messages are what Statens vegvesen has published, closures can come at short notice, check [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or call 175.
- Privacy claims must match `agent/lib/monitoring.ts`: Sentry gets tool names, client app, timing and errors, never inputs, outputs, IP addresses or headers. The privacy page (`web/src/content/privacy.ts`, `/personvern/` and `/en/privacy/`) is what app directories review: change it in the same pull request as anything that changes what is collected, stored or sent (monitoring, webhooks, the answer cache, analytics, fonts, map tiles), and move its date.
- The spot checks (`agent/lib/spot-check.ts`) compare vegmcp with Vegvesen's own words every 15 minutes and warn in Sentry. When you change how a status or a closure's hours are read, run `test/spot-check.test.ts`, and look at `job: spot-check` in Sentry after the deploy (findings are tagged so; skipped checks are warning lines in the Vercel log and the `spot_check.skipped` count).
- One pass, one status: a lookup by name, the full list, the board and the history log read the same source (the DATEX pass feed, else the vegvesen.no read). Traffic messages decide a pass's status only when neither has it, or for a question about another time.
- A DATEX message is in force only inside its validity: `overallStartTime` to `overallEndTime`, narrowed by any `validPeriod` (hours, days, months) and minus any `exceptionPeriod`. Road works on passes often close at set hours, such as 09:00 to 11:00 on Hemsedalsfjellet; `activeAt` in `agent/lib/situations.ts` reads them. Times of day without a zone are Norwegian local time.
- Every tool needs an entry in `TOOL_META` (`agent/lib/schemas.ts`): a plain title without "MCP" and all four annotations set explicitly. App directories reject tools whose hints don't match what they do. See `docs/directories.md`.
- Never put credentials, tokens or connection strings in docs, examples or test fixtures.
- Visitor choices stay in the visitor's browser. The area to sort by and the starred passes and tunnels (`web/src/scripts/near.ts`, `web/src/lib/near.ts`) live in localStorage, distances are worked out on the device, and a shared location is rounded to one decimal before it is saved. Never send them to the server or to analytics. `/places.json` is the same for every visitor. If that changes, change the privacy page in the same pull request.
- All URLs are links. Every web address that visitors or assistants see is a link, never plain text. In page copy write `[vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/)` and render the string with `linkify` (`web/src/lib/links.ts`), which also turns a bare `https://` address into a link. Addresses inside Vegvesen's message text become short links (`messageParts` in `web/src/lib/board.ts`). Tool text that assistants show as it is (such as `crossing_window`) uses markdown links, and JSON fields give the full `https://` address so the client can link it. Addresses meant to be copied into a client's settings, such as `https://vegmcp.no/mcp` in the setup steps, stay in a code box with a Copy button.

## Before you open the pull request

Run `npm test` and `(cd web && npx astro build)`, and for a change to the site `npm run check:layout` against `astro dev` (see "Mobile first"). Read the changed FAQ entries in both languages, and check that every tool, page and setting the change touches appears where the table above says it should.

## The live board

- On load the board always shows the newest status we have: the live read, or the history log when the live read is slow. Never a "loading" message in place of rows we could show.
- While the browser checks for newer data, say so in the small line beside the heading ("ser etter oppdateringer …" / "checking for updates …") and swap rows in place when the answer comes. That line keeps its space when hidden.
- No layout shift: keep row order and row heights stable, and don't replace the board with an empty or loading state once it has rows.

## Mobile first

Most visitors read vegmcp.no on a phone, often in the car park before the pass. Design for 360 px wide first, then let wider screens add space.

- Use the tokens and primitives at the top of `web/src/styles/site.css`: spacing `--space-1` to `--space-7`, `--gutter` for the page edge, `--tap` for anything pressed, and `.stack`, `.cluster`, `.row` and `.container` for layout. Don't add new pixel values for spacing when a token fits.
- Write the phone rule first and put wider screens in `@media (min-width: …)`. Don't patch phones with `max-width` overrides.
- Anything you can press is at least 44 px tall (`--tap`).
- Header, nav and other one-line rows never wrap: `.row` or `white-space: nowrap`, with a short label for phones where the full one won't fit (the about link shows "Om" / "About" under 480 px). The header lives in `web/src/components/SiteHeader.astro` only; every layout uses it.
- Nothing may reach past the side of the screen. Long names, road signs and message text wrap inside their box; wide tables and code blocks scroll inside their own box.
- Always check overflow with long real-world content, not tidy test strings. Vegvesen messages carry bare addresses and long compound words; one long address on Hemsedalsfjellet pushed the whole board past the side of phones. Message text uses `overflow-wrap: anywhere` (break-word alone still lets a grid or flex item grow), grid and flex children keep `min-width: 0`, and addresses in messages show as short links (`messageParts` in `web/src/lib/board.ts`, used by `web/src/components/Message.astro`). When you add a page or a field that shows outside text, give the layout fixtures in `web/src/lib/roads.ts` a long unbroken example of it.
- Text wraps well by default: headings use `text-wrap-style: balance`, paragraphs, list items and messages `text-wrap-style: pretty` (set at the top of `site.css`). Use the longhand, so `white-space: nowrap` on one-line rows still holds.
- No coloured left-border boxes. A card, callout or quote never gets a thick or coloured border on one side (`border-left`, `border-inline-start`, an inset shadow or a pseudo-element bar doing the same). It reads as generic AI-made design. Show state with the status dot and coloured label the board uses (`.board .state`, `.lvl`), and set boxes apart with `--tint` and a 1px `--line` border all round. `test/style.test.ts` fails on a side border wider than 1px.
- Full-bleed pictures (the hero scenes) keep what matters in the middle of the drawing, or say with `preserveAspectRatio` which edge to keep, because a phone shows only a slice of it. Check the moving parts on a phone: cars, signs and barriers have to be on the visible part of the road.
- Wide screens matter too. The hero scenes are a strip three 1320-unit canvases wide, with the landscape mirrored either side (`web/src/lib/scene-wide.ts`), so a monitor up to 3960 px wide sees the whole range instead of a scaled-up slice with the peaks cut off. Anything that spans the scene (sky, clouds, fog, flashes, flakes) spans `SPAN`, not 0 to 1320. Check 1440, 1800, 2560 and 3440 px too; `check:layout` fails if a scene cuts its peaks off there.
- Depth in the hero scenes follows `web/src/lib/scene-layers.ts`: far-side posts, the far lane, the near lane, the lay-by, near-side posts, then the ground in front. Draw anything new inside the `data-layer` group it belongs to, and mark every vehicle with `data-vehicle` and `data-lane`. `npm run check:layout` renders every kind of scene at `/dev/scenes` (fixtures only) and fails if a vehicle sits in the wrong layer.
- `npm run check:layout` (`scripts/check-layout.mjs`) opens every kind of page in both languages at 360, 390 and 768 px and fails on any of the above. CI runs it on every pull request against `astro dev` with `VEGMCP_WEB_FIXTURES=1`, which gives the pass and tunnel pages made-up rows. When you add a page or a page type, add it to `PAGES` in that script.
- In the pull request, list the pages to check on a phone with the preview URL.

# eve Agent App

This project uses the eve framework: an agent is a directory of files under `agent/`, and eve compiles and runs it.

For a content-only change to the root agent's identity, purpose, tone, or response guidelines, edit its existing authored instructions. Fresh projects use `agent/instructions.md`; a project may instead use `agent/instructions.ts` or files under `agent/instructions/`. You do not need to read the framework docs for a content-only instructions change. A fresh project already has its selected model in `agent/agent.ts`; preserve that file unless the user asks to change the model.

## Read the docs before writing code

```sh
ls node_modules/eve/docs
```

Start with `docs/README.md`: it maps each task to the page that covers it. Read the relevant page before authoring tools, connections, channels, skills, subagents, schedules, or deployment; check `docs/API-INDEX.md` when you need an exact `eve/*` subpath or exported symbol instead of inspecting `node_modules/eve/dist/`. In a workspace or local package install, resolve the installed `eve` package location first. If the package docs are missing, use https://eve.dev/docs.

Use a bounded authoring loop:

1. Read the relevant page and inspect only files you will modify or need to imitate.
2. Stop discovery once the file location, imports, and definition shape are clear. Implement the smallest complete behavior the user requested.
3. Run one narrow verification. Expand investigation only when it fails or the request needs project-specific details.

Follow links or inspect public types only when the routed page leaves the task unanswered. Do not recursively glob `node_modules`, enumerate the entire docs tree, or read unrelated scaffold files when the direct path is known. Package-manager links can hide files from recursive glob tools even though direct reads work.

Keep the bundle small: import SDK clients inside the functions that use them, and keep one version of each dependency. See `docs/guides/deployment/index.md#keep-the-bundle-small`.

## Prefer an existing integration

When a task names an external product or service, search the registry before implementing its integration. For a generic capability, author a tool instead.

```sh
eve registry search <query> --json
eve registry view <item>
```

Prefer items whose `implementation` is `native`; use Chat SDK adapters when no native channel fits. `registry view` links the item's documentation.

Install without driving interactive prompts:

```sh
eve add <item> --non-interactive
```

Exit code 0 means setup completed, 1 failed, and 2 needs an answer or a prerequisite. On exit 2, run the `next.command` from the final NDJSON event. For a non-secret question, replace its `<JSON value>` answer placeholder with the answer you collected; string values need JSON quotes. Never pass a secret in `--answer`. See `docs/install-integrations.mdx` for setup prerequisites.

## Use eve for Vercel operations

Use eve to link and deploy Vercel projects:

```sh
eve link --non-interactive --project <name-or-id> [--team <team-id-or-slug>]
eve deploy --non-interactive --yes [--project <name-or-id>]
```

A setup may report `eve link` as a prerequisite; run it, then retry the continuation. When a completed setup event has `deploymentRequired: true`, run the `next` command it reports.

## Validate the change

Run the validation the task requests. When it does not establish the behavior you changed, run the narrowest relevant check.
