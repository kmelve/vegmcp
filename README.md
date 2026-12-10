# vegmcp

MCP server for Norwegian road status and mountain passes, built on [eve](https://vercel.com/docs/frameworks/agents/eve) (Vercel's agent framework). Data: Statens vegvesen, DATEX II, under NLOD.

Status: prototype. Tested on hand-written sample data only. The DATEX parser follows the DATEX II v3 schema and still needs one run against a live snapshot (`npm run smoke`).

## Tools

| Tool | What it does |
| --- | --- |
| `mountain_pass_status` | Status for 16 curated passes: open, caution, convoy, closed for short periods, closed, winter closed |
| `trip_check` | Roads on a route + travel window → verdict, passes on the route, overlapping messages |
| `road_messages` | Traffic messages by road, effect, time or point and radius |
| `list_mountain_passes` | The tracked passes |
| `tunnel_status` | Status of the tunnels vegvesen.no lists (about 40, Oslofjordtunnelen included). Pilot source only for now |
| `pass_changes` | What changed for passes since a cursor from an earlier call |

## Layout

- `agent/` eve agent. `channels/mcp.ts` publishes the tools at `/mcp` with no auth, through `agent/lib/app-server.ts` (official MCP SDK, stateless). It publishes tools only, so the public endpoint can't start model runs. `channels/eve.ts` is `localDev()` only.
- `agent/lib/` shared logic: DATEX fetch and cache, parser, pass list, queries.
- `bin/stdio.ts` the same tools over stdio, bundled to `dist/stdio.mjs` for `npx vegmcp` (not published).
- `web/` Astro landing page, Norwegian at `/`, English at `/en/`. `noindex` until launch.
- `vercel.ts` one Vercel project: landing page at `/`, MCP at `/mcp`.
- Map view: `mountain_pass_status`, `trip_check` and `tunnel_status` carry an [MCP Apps](https://modelcontextprotocol.io/extensions/apps) view. Hosts with MCP Apps show a map (Kartverket topo tiles, CC BY 4.0) in the chat; other hosts get the JSON as before. This is why `/mcp` uses the official SDK: eve's `mcpChannel` can't attach UI yet.
- `ui/pass-map/` the map view source. `npm run build:ui` bundles it into `agent/lib/ui/pass-map-html.ts` (generated, committed). Open `dist/pass-map.html#demo` to see it with sample data.

## Run it

Needs Node 24+.

```bash
npm install && (cd web && npm install)
cp .env.example .env            # add DATEX_USERNAME and DATEX_PASSWORD
npm test                         # 9 tests on sample data
npm run smoke                    # live check against Vegvesen: record types, coverage, pass table
VEGMCP_DEMO=1 npx vercel dev --local   # whole site + /mcp on sample data
```

## Deploy (waits on Knut)

```bash
npx vercel link                  # pick or create the project on your account
npx vercel env add DATEX_USERNAME production
npx vercel env add DATEX_PASSWORD production
npx eve deploy
```

Then check `https://<domain>/mcp` with `claude mcp add --transport http vegmcp https://<domain>/mcp`.

## Data and terms

- DATEX II v3.1 GetSituation: `https://datex-server-get-v3-1.atlas.vegvesen.no/datexapi/GetSituation/pullsnapshotdata`, free account required, NLOD, credit Statens vegvesen as the source.
- DATEX terms (order page, read Dec 9): don't distort messages, don't translate Norwegian messages into other languages, keep the username and password confidential (never pass them to end users), always credit Statens vegvesen. vegmcp passes message text through in Norwegian and adds `messageLanguage` and a `terms` note to every result; English labels are only for its own fields (road, status, times).
- Order form: https://www.vegvesen.no/fag/teknologi/apne-data/et-utvalg-apne-data/hva-er-datex/bestille-tilgang-til-datex/ (asks for company or organisation and org number).
- Every tool result carries the source line. The site footer credits Statens vegvesen and says vegmcp is not affiliated.
- Pass coordinates in `agent/lib/passes.ts` are approximate; matching leans on road number + place names.

## Temporary pilot source (local testing only)

Until the DATEX account arrives, vegmcp can read mountain pass status from the public pass list on vegvesen.no/trafikk.

- **How:** a headless browser loads the page the way a visitor's browser does, and vegmcp reads what it shows. No app ID or borrowed header is sent, and Vegvesen's backend isn't called directly. robots.txt on www.vegvesen.no allows /trafikk (checked Dec 9, 2026).
- **Load:** one page load per refresh, cached 15 minutes (`VEGMCP_WEB_CACHE_SECONDS`, never under 600). The browser identifies itself as `vegmcp-pilot/0.1`.
- **Covers:** status for about 100 mountain passes (open, closed, winter closed, closed at times, convoy) plus the page's short notes such as "Stenger i dag kl. 21:00". Not other traffic messages.
- **Limits:** for local testing only. Vegvesen publishes no terms for reusing the website itself, so this is not for a public service, and it refuses to run on Vercel. Text stays in Norwegian and is credited to Statens vegvesen.
- **Run it:** `npm i -D playwright && npx playwright install chromium`, then `npm run smoke:web` for one read, or `npm run dev:web` to serve the tools.

Switch to DATEX by removing `VEGMCP_SOURCE=web` and setting `DATEX_USERNAME` and `DATEX_PASSWORD`.
