# Checks

## What to run

| Change | Run |
| --- | --- |
| Any code | `npm test` |
| The site | `(cd web && npx astro build)` |
| Layout, CSS, a page, a scene | `npm run check:layout` against `astro dev` with `VEGMCP_WEB_FIXTURES=1` |
| A new page or page type | Add it to `PAGES` in `scripts/check-layout.mjs` first |
| A field that shows outside text | Add a long unbroken example to the fixtures in `web/src/lib/roads.ts` |
| A tool answer's states | A test with a fresh, a stale and a missing source, like `test/tunnel-stale.test.ts` |

To run the layout check locally:

```sh
(cd web && VEGMCP_WEB_FIXTURES=1 npx astro dev --port 4321) &
BASE_URL=http://localhost:4321 npm run check:layout
```

It needs Playwright's Chromium and Firefox: `npx playwright install chromium firefox`.

## What each check covers

- `test/style.test.ts`: no side borders over 1px or inset bars; the sky clipped behind the far hills.
- `scripts/check-layout.mjs`: every kind of page in Norwegian and English at 360, 390 and 768 px; nothing past the screen; header links on one line and at least 44 px; headings aligned at 1280, 1920 and 2560 px; hero scenes from 360 to 3440 px keep their peaks and reach both sides; vehicles in the right depth layer; road number signs centred.
- CI (`.github/workflows/test.yml`) runs `npm test` and the layout check on every pull request.

## What no check covers

Taste, wording, whether a scene reads right, colour contrast on real screens. Those need a person looking at the preview on a phone. Say so in the PR rather than claim it.

## In the pull request

- List what really ran and what didn't. If CI never started, say so.
- List the pages to check on a phone, with the Vercel preview URL.
