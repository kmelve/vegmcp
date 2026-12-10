# vegmcp

An MCP server for Norwegian road status: mountain passes, convoy driving, closures, tunnels and traffic messages from Statens vegvesen. Ask your AI assistant "can I drive over Haukelifjell tonight?" and it gets the answer from the official source, with a map where the app supports it.

- **Use it:** add `https://vegmcp.no/mcp` as a connector in Claude, ChatGPT, Cursor, VS Code or any MCP client. No sign-in, no API key.
- **Read about it:** [vegmcp.no](https://vegmcp.no) (Norwegian) and [vegmcp.no/en](https://vegmcp.no/en/) (English).

vegmcp is an independent project. It is not made by or affiliated with Statens vegvesen.

## Tools

| Tool | What it does |
| --- | --- |
| `mountain_pass_status` | Status for one pass or all of them: open, caution, convoy driving, closed at times, closed, closed for winter |
| `trip_check` | Roads on a route plus a travel window: a verdict, the passes on the route and the messages that overlap |
| `road_messages` | Traffic messages by road, effect, time, or point and radius |
| `list_mountain_passes` | The passes vegmcp tracks |
| `tunnel_status` | Status of the tunnels vegvesen.no lists (about 40, Oslofjordtunnelen included) |
| `pass_changes` | What changed for the passes since a cursor from an earlier call |

`mountain_pass_status`, `trip_check` and `tunnel_status` also carry an [MCP Apps](https://modelcontextprotocol.io/extensions/apps) view. Apps that support it show a map in the chat (Kartverket topo tiles, CC BY 4.0). Other apps get the same data as JSON.

Every result carries the source, the time the data was read and Statens vegvesen's terms. Message text stays in Norwegian, as published, because the terms don't allow translating it. The assistant can explain road, status and times in your language.

## Data sources

**DATEX II (the intended source).** Statens vegvesen publishes traffic situations through [DATEX II v3.1](https://www.vegvesen.no/fag/teknologi/apne-data/et-utvalg-apne-data/hva-er-datex/), free with an account, under the Norwegian Licence for Open Government Data (NLOD). Their terms: credit Statens vegvesen as the source, don't distort or translate messages, and keep the account's username and password confidential. vegmcp reads the feed on the server, caches it for two minutes and never passes the credentials on.

**Pilot (what vegmcp.no runs today).** Until DATEX is live on vegmcp.no, the site serves mountain pass and tunnel status read from the public traffic pages on vegvesen.no/trafikk:

- One always-on machine loads the two pages in a headless browser every 15 minutes, never more than once per 10 minutes, with an honest user agent (`vegmcp-pilot/0.1`). It sends no app ID or borrowed header and doesn't call Vegvesen's backend directly. robots.txt allows /trafikk.
- It uploads a snapshot to Vercel Blob. The public site only reads that snapshot, so visitor traffic never reaches vegvesen.no. The reader refuses to run on Vercel.
- This is a small pilot by the maintainer, not a pattern to copy at scale. If you run your own copy, please use DATEX.

## Run it yourself

Needs Node 22 or newer (Vercel builds with Node 26).

```bash
npm install && (cd web && npm install)
cp .env.example .env     # add DATEX_USERNAME and DATEX_PASSWORD, or set VEGMCP_DEMO=1
npm test                 # runs on bundled sample data, no account needed
npm run smoke            # one live read of DATEX: record types, coverage, pass table
npm run dev:demo         # the MCP server on sample data
```

Over stdio, for a local MCP client: `npm run build:stdio`, then point the client at `node dist/stdio.mjs` with `DATEX_USERNAME` and `DATEX_PASSWORD` in its environment.

### Source modes

| Setting | Source |
| --- | --- |
| `VEGMCP_DEMO=1` | Bundled sample data |
| `DATEX_USERNAME` and `DATEX_PASSWORD`, no Blob token | Live DATEX II for everything |
| DATEX account and `BLOB_READ_WRITE_TOKEN` | Hybrid: traffic messages from DATEX II, mountain pass and tunnel lists from the pilot snapshot (`VEGMCP_SOURCE=datex+pilot` forces it). This is what vegmcp.no runs. |
| `BLOB_READ_WRITE_TOKEN` and no DATEX account | Pilot snapshot from Vercel Blob (`VEGMCP_SOURCE=pilot` forces it) |
| `VEGMCP_SOURCE=web` | Reads vegvesen.no directly with Playwright (local testing only) |

### Deploy to Vercel

```bash
npx eve link --non-interactive --project <your-project>
npx vercel env add DATEX_USERNAME production
npx vercel env add DATEX_PASSWORD production
npx eve deploy --non-interactive --yes
```

Then add `https://<your-domain>/mcp` to an MCP client, for example `claude mcp add --transport http vegmcp https://<your-domain>/mcp`.

### Running the pilot reader

Only if you need it. `scripts/pilot-publish.ts` reads the pages once and uploads the snapshot. `ops/no.vegmcp.pilot.plist` is a launchd template that runs it every 15 minutes on macOS: replace the paths, copy it to `~/Library/LaunchAgents/` and load it with `launchctl`. It needs Playwright (`npm i -D playwright && npx playwright install chromium`) and `BLOB_READ_WRITE_TOKEN` in `.env.local`.

## Project layout

- `agent/` the [eve](https://vercel.com/docs/frameworks/agents/eve) agent. `channels/mcp.ts` serves the tools at `/mcp` through `agent/lib/app-server.ts` (the official MCP SDK, stateless, no auth). It publishes tools only, so the public endpoint can't start model runs.
- `agent/lib/` sources (DATEX, pilot, demo), the DATEX parser, the pass list and the queries.
- `agent/tools/` one file per tool.
- `bin/stdio.ts` the same tools over stdio.
- `ui/pass-map/` the map view. `npm run build:ui` bundles it into `agent/lib/ui/pass-map-html.ts` (generated, committed).
- `web/` the Astro site: Norwegian at `/`, English at `/en/`, an about page, WebMCP and MCP discovery files.
- `vercel.ts` one Vercel project: the site at `/`, MCP at `/mcp`.
- `test/` Node's test runner on sample data.

Pass coordinates in `agent/lib/passes.ts` are approximate. Matching leans on road numbers and place names.

## Contributing

Issues and pull requests are welcome. Please run `npm test` before you open one, and keep Statens vegvesen's terms in mind: Norwegian message text stays untranslated and every result credits the source.

## License

The code is [MIT](LICENSE). The data belongs to Statens vegvesen and comes under [NLOD](https://data.norge.no/nlod/en/2.0). Map tiles are © Kartverket, CC BY 4.0.
