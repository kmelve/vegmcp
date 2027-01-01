# vegmcp

An MCP server for Norwegian road status: mountain passes, convoy driving, closures, tunnels and traffic messages from Statens vegvesen. Ask your AI assistant "can I drive over Haukelifjell tonight?" and it gets the answer from the official source, with a map where the app supports it.

- **Use it:** add `https://vegmcp.no/mcp` as a connector in Claude, ChatGPT, Cursor, VS Code or any MCP client. No sign-in, no API key. In Claude Code: `claude mcp add --transport http vegmcp https://vegmcp.no/mcp`. [vegmcp.no](https://vegmcp.no/en/) has steps for more than a dozen apps.
- **Read about it:** [vegmcp.no](https://vegmcp.no) (Norwegian) and [vegmcp.no/en](https://vegmcp.no/en/) (English).

[![Install in Cursor](https://img.shields.io/badge/Cursor-Install_vegmcp-000000?logo=cursor&logoColor=white)](https://cursor.com/en/install-mcp?name=vegmcp&config=eyJ1cmwiOiJodHRwczovL3ZlZ21jcC5uby9tY3AifQ%3D%3D)
[![Install in VS Code](https://img.shields.io/badge/VS_Code-Install_vegmcp-0098FF?logo=visualstudiocode&logoColor=white)](https://insiders.vscode.dev/redirect/mcp/install?name=vegmcp&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fvegmcp.no%2Fmcp%22%7D)
[![Install in VS Code Insiders](https://img.shields.io/badge/VS_Code_Insiders-Install_vegmcp-24bfa5?logo=visualstudiocode&logoColor=white)](https://insiders.vscode.dev/redirect/mcp/install?name=vegmcp&config=%7B%22type%22%3A%22http%22%2C%22url%22%3A%22https%3A%2F%2Fvegmcp.no%2Fmcp%22%7D&quality=insiders)

vegmcp is an independent project. It is not made by or affiliated with Statens vegvesen.

## Tools

| Tool | What it does |
| --- | --- |
| `mountain_pass_status` | Status for one pass or all of them: open, caution, convoy driving, closed at times, closed, closed for winter. With the DATEX pass feed on, also a 6-hour forecast where Vegvesen gives one. For one pass that is closed, in convoy or closed at times: `cause` (and `causeOthers`) read from the message text, and `reopening`, Vegvesen's own line about opening or the next assessment, when there is one |
| `trip_check` | A trip by places (`from`, `to`), by roads, or both, plus a travel window: a verdict, the passes and tunnels, and the messages that overlap. Between Oslo and Bergen, Trondheim, Haugesund or Karmøy, and between Bergen and Sogndal, it also ranks every way over the mountains (`ways`) and names a pick when one stands out, by road status and Statens vegvesen's 6-hour risk, not driving time. Between other known towns it keeps what lies between them. With roads only it covers those road numbers in all of Norway |
| `road_messages` | Traffic messages by road, effect, time, or point and radius |
| `list_mountain_passes` | The passes vegmcp tracks |
| `tunnel_status` | Status of the tunnels vegvesen.no lists (about 40, Oslofjordtunnelen included) |
| `pass_changes` | What changed for the passes since a cursor from an earlier call |
| `crossing_window` | When to cross a pass: the best departure windows over the next 48 hours, times to avoid, an hourly strip and a 7-day outlook, from MET Norway's forecast at points along the road and Vegvesen's closure risk. Returns chat-ready text first, then the JSON |
| `pass_profile` | How steep and winding a pass is, from NVDB's road line with heights: highest point, the climb from each end with its average grade and steepest 500 m, hairpin bends, road length against the straight line, and a 64-point altitude profile. Names a gentler pass for the same trip where we know one. Returns chat-ready text first, then the JSON |
| `heavy_vehicles` | Winter rules for vehicles over 3,500 kg (chains, tread, winter tyres, chain fines, convoy driving, road lists, traffic phone) in English, Norwegian, Polish or Lithuanian, each with its Statens vegvesen source, plus the Trucker's guide in that language. With a pass: its heavy-vehicle status and, from NVDB, the weight class, longest vehicle and lowest height. Returns chat-ready text first, then the JSON |
| `report_problem` | Lets an agent report a tool that failed, was missing or was confusing. Only there when monitoring is on (see below) |

`mountain_pass_status`, `trip_check` and `tunnel_status` also carry an [MCP Apps](https://modelcontextprotocol.io/extensions/apps) view. Apps that support it show a map in the chat (Kartverket topo tiles, CC BY 4.0). `pass_profile` carries the climb and bends drawings from the pass pages: the altitude profile with the steepest 500 m from each side, the climb in words, and the road seen from above with its hairpins, in Norwegian, English, Polish or Lithuanian after the app's language. Other apps get the same data as JSON.

Every result carries the source, the time the data was read and Statens vegvesen's terms. Message text stays in Norwegian, as published, because the terms don't allow translating it. The assistant can explain road, status and times in your language.

## Data sources

vegmcp.no uses two road sources, and every answer says which one it came from and when it was read. `crossing_window` adds the weather.

**Traffic messages: DATEX II.** Closures, convoy driving, roadworks, slides, accidents and weather come from Statens vegvesen's [DATEX II v3.1](https://www.vegvesen.no/fag/teknologi/apne-data/et-utvalg-apne-data/hva-er-datex/) feed, free with an account, under the Norwegian Licence for Open Government Data (NLOD). Their terms: credit Statens vegvesen as the source, don't distort or translate messages, and keep the account's username and password confidential. vegmcp reads the feed on the server, caches it for two minutes and never passes the credentials on. Lane closures are reported as lane restrictions, not road closures, and duplicate records are merged.

**Mountain pass and tunnel lists: pilot read of vegvesen.no.** The status lists for about 80 passes and 40 tunnels come from the public traffic pages on [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/):

- One always-on machine loads the two pages in a headless browser every 15 minutes, never more than once per 10 minutes, with an honest user agent (`vegmcp-pilot/0.1`). The browser runs in Norwegian time (Europe/Oslo), because vegvesen.no writes times such as "Stenger i dag kl. 18:00" in the reading browser's own time zone. It sends no app ID or borrowed header and doesn't call Vegvesen's backend directly. robots.txt allows /trafikk.
- Each page is loaded once per round. A slow page gets up to 90 seconds, never a second load in the same round. The two lists are saved separately, so a failed pass read still sends a fresh tunnel list, and the other way round.
- It uploads a snapshot to Vercel Blob. The public site only reads that snapshot, so visitor traffic never reaches vegvesen.no. The reader refuses to run on Vercel.
- This is a small pilot by the maintainer, not a pattern to copy at scale. If you run your own copy, use DATEX on its own (see source modes below).

**Weather for `crossing_window`: MET Norway.** [Locationforecast 2.0](https://api.met.no/weatherapi/locationforecast/2.0/documentation) (complete) at up to three points along the pass's road (from the DATEX pass geometry or the pilot's stretch line, else the pass's centre): hourly for about 60 hours, then 6-hourly to about 10 days. vegmcp follows MET's [terms](https://api.met.no/doc/TermsOfService): an identifying User-Agent, coordinates rounded to 3 decimals, each answer kept until its Expires time and asked again with If-Modified-Since, and credit to MET Norway (CC BY 4.0). Departures are ranked by the worst hour on the high part: wind 8 and 15 m/s, gusts 15 and 20 m/s, snow 0.5 and 2 mm/h, drifting snow when snow comes with 8 or 12 m/s wind, Vegvesen's risk 20 and 50 %, and the dark (marginal and bad, in that order). The thresholds are starting points in `agent/lib/crossing.ts`, not research.

**Road data for `heavy_vehicles` and `pass_profile`: NVDB.** [NVDB API Les v4](https://nvdb-docs.atlas.vegvesen.no/nvdbapil/v4/introduksjon/Oversikt/), open, no sign-in, with the `X-Client` header it asks for. Object types 904 (Bruksklasse, normaltransport) and 591 (Høydebegrensning) on the pass's road inside a box around the pass's DATEX points, kept 24 hours. For `pass_profile`, the road network itself (`/vegnett/api/v4/veglenkesekvenser/segmentert`), whose lines carry a height for every point: we put the pass's segments in road order, cut the line at the ends of Statens vegvesen's stretch for the pass, and measure the climb (grades averaged over 500 m), the hairpins (150 degrees or more within 160 m) and the length. The ends of the stretch come from the DATEX pass geometry, or for passes the feed doesn't list from the stretch line in the map data that vegvesen.no's pass list page already loads in the pilot read. The 15-minute schedule measures four passes a run and keeps each in Blob for 30 days (`agent/lib/profile.ts`). A pass without a profile says why: no stretch ends in the data we read, no connected road line in NVDB (tried again weekly), or not measured yet. Contains data under the Norwegian licence for Open Government data (NLOD) made available by Statens vegvesen. The road lists ([veglister](https://www.vegvesen.no/kjoretoy/yrkestransport/veglister-og-dispensasjoner/riks-fylkes-og-kommunale-veger/)) are the regulation and come first; every answer links them. The chain, tyre and convoy rules in `agent/lib/heavy-rules.ts` are short versions of Statens vegvesen's own pages, each with its link; Polish and Lithuanian come first because [SSB](https://www.ssb.no/transport-og-reiseliv/landtransport/statistikk/godstransport-med-lastebil/artikler/mer-gods-transportert-av-utenlandske-lastebiler) counts those trucks as carrying the most foreign goods inside Norway.

**Mountain pass status from DATEX II 3.6 (testing).** Statens vegvesen added a mountain pass feed to DATEX II 3.6 in December 2026 and still calls it early testing. It gives each pass its status (open, closed, convoy driving), a separate status for heavy vehicles, and an hourly forecast with the chance of closure or convoy driving. When `VEGMCP_PASS_SOURCE=datex` is set, vegmcp reads pass status from that feed with the same DATEX account, links each pass to its DATEX 3.1 traffic messages for winter closures and message text, and reports the highest risk over the next 6 hours. Tunnels, and any pass the feed doesn't list, still come from the pilot snapshot. If the feed fails, vegmcp falls back to the pilot and says so. When the pilot's pass list is out of date, passes come from the feed alone. `tunnel_status` puts DATEX closures on top of the tunnel list on every answer, checked at the time of asking: a DATEX closure in force that names a tunnel on its road closes it (closed wins), with the DATEX text, the source and when it lifts, and an open tunnel gets `nextClosure` when such a closure starts within 12 hours. The same check runs for passes (`mountain_pass_status` gives `nextClosure`), `road_messages` lists planned messages starting within 12 hours under `upcoming`, and `trip_check` flags a planned closure that starts during the trip (`closesDuringTrip`). vegmcp.no's pass and tunnel pages show the next planned closure too. Only closures Statens vegvesen has planned and published can be named ahead; weather closures come at short notice, and `crossing_window` gives the forecast. When vegvesen.no's tunnel list names a closing time that differs from DATEX, `tunnel_status` says so in `timeCheck`. This catches closures Statens vegvesen publishes as a record of their own, such as Lærdalstunnelen's night closure for roadworks (18:00 to 06:00), which the tunnel list showed as open. A night closure (`nattestengt`, or DATEX `overnightClosures`) with its own hours counts as closed while those hours run, not as "closed at times". When the tunnel list is out of date but less than 6 hours old, `tunnel_status` still answers from it in the same way and says how old the list is.

**Fast chargers on pass and route pages: NOBIL.** [NOBIL](https://info.nobil.no/api), Enova's register of charging stations (CC BY 4.0, "NOBIL by Enova"), through its API v3 near search: public stations with at least one point of 50 kW or more within 40 km of each end of the pass's measured stretch (from its climb profile), or of the pass's point when no profile is measured, nearest first, kept six hours per point (`agent/lib/nobil.ts`). NOBIL's terms say the API must not be called straight from an app, so only the server calls it and pages get our own trimmed rows. The same section is on every pass page (`web/src/lib/chargers.ts`, copy in four languages in `web/src/content/chargers.ts`). It needs `NOBIL_API_KEY`; without it the pass and route pages leave the chargers out. Each charger's name, and the button under each pass and tunnel heading, opens the place in Google Maps through a plain [Google Maps URL](https://developers.google.com/maps/documentation/urls/get-started) built from the coordinates (`web/src/lib/maps.ts`): no API key, and nothing goes to Google unless the visitor taps.

**Weather on pass and tunnel pages: MET Norway.** The picture at the top of each pass and tunnel page shows the status (a barrier when closed, a convoy behind a plow, snow over the road for a winter closure) and the next hour's weather from MET Norway's [Locationforecast 2.0](https://api.met.no/weatherapi/locationforecast/2.0/documentation) (CC BY 4.0, credited in the footer). The page asks for the item's coordinates rounded to two decimals, with an identifying User-Agent, keeps each answer in memory until its `Expires`, sends `If-Modified-Since` after that, and waits at most 2.5 seconds; without an answer the picture shows the status alone. The weather is only used on the website, not by the MCP tools. Code: `web/src/lib/weather.ts`, `web/src/lib/scene.ts`, `web/src/components/RoadScene.astro`.

## History

With `DATABASE_URL` set (any Postgres; vegmcp.no uses Neon), the `road-history` schedule (`agent/schedules/road-history.ts`, at minutes 7, 22, 37 and 52) logs changes, not snapshots:

- `road_events`: one row when a pass or tunnel is first seen, changes status, gets new message text or drops off the list.
- `road_state`: the latest state of each item, to compare against.
- `forecast_samples`: the DATEX 6-hour forecast for each pass, once an hour, to check later how often it came true.

The same schedule also saves the whole live snapshot to the private Blob store (`agent/lib/saved-snapshot.ts`), and so does an instance that has read new data when the copy is over 5 minutes old. A fresh function instance answers from that copy at once and reads Statens vegvesen in the background, instead of waiting 3 to 10 seconds. The copy is used for at most 20 minutes from when its data was read, never when a source failed, and its times are the data's own. The history log, the spot checks and `pass_changes` never use it.

The site turns this into a page per pass and tunnel: `/fjell/<slug>/` and `/tunnel/<slug>/` in Norwegian, `/en/pass/<slug>/` and `/en/tunnel/<slug>/` in English, with list pages at `/fjell/`, `/tunnel/`, `/en/pass/` and `/en/tunnel/`. The pass list is the mountain pass hub (`web/src/lib/hub.ts`): every pass's status now from one `mountain_pass_status` call, Statens vegvesen's 6-hour risk on any pass where closure or convoy driving is 10% or more, a count at the top ("at 08:15, 45 of 55 passes are open"), and short "is it open now?" answers for the passes in the footer's site map, each with its nearest fast charger and an FAQPage block for search engines. Route pages (`/rute/<slug>` and `/en/route/<slug>`, Norwegian and English only; the ways are in `agent/lib/trip-routes.ts`, shared with `trip_check`, and the words in `web/src/content/routes.ts`) rank every way over the mountains between two places. The first sentence says which way looks best right now, or why none does (`agent/lib/rank-ways.ts`): open roads first, then roads with a warning, convoy driving and closures at times, unknown after those and closed last, and within each by Statens vegvesen's risk of a closure and then of convoy driving. A closed tunnel closes its way, a status only our log has counts as unknown, ways less than 5 percentage points apart are called about equal, and driving time isn't part of it. Each way shows its status, Statens vegvesen's 6-hour risk, the best crossing window, the highest point, closures and convoys since logging began, and fast chargers near each pass. There are four so far: Oslo to Bergen, Oslo to Trondheim, Oslo to Haugesund and Bergen to Sogndal. A way can also have no pass, only tunnels (Bergen to Sogndal's E16 through the Gudvanga, Flenja and Lærdal tunnels): it is as open as its worst tunnel, and its chargers are looked up around the tunnels. Each page opens with the answer in one or two sentences (`web/src/content/answer.ts`): open or not, Statens vegvesen's risk for the next hours, a planned closure and when it was checked; a status over 35 minutes old is told as the last known one. The page's data is loaded in `web/src/lib/road-page.ts`: a page where a part is missing is never cached, one with an older part or an older read for 20 seconds, a whole one for 5 minutes. When a part has no earlier copy to show, the page waits up to 15 seconds for it instead of leaving it out, so only the first reader after a new deployment meets a slow page, not a half-empty one. When the crossing windows or the road's limits for heavy vehicles can't be fetched, a pass page shows the last ones (`agent/lib/last-good.ts`: windows up to 6 hours old, with past hours taken out and only while the pass has the same status; limits up to 30 days) and says when they were fetched. The climb is kept the same way for 30 days. Each pass page has a closure odds section (`web/src/lib/odds.ts`): for the next 6 hours, Statens vegvesen's own chance of closure and convoy driving, and how often a pass actually closed within 6 hours when they gave a chance in the same band (counted over every pass, from the hourly `forecast_samples` against `state_periods`, given only with at least 24 logged hours in the band); further ahead, how much of the logged time the pass has been open, in convoy and closed. The page says the log began on 11 December 2026 and that the numbers are rough. Each pass page also says why the pass is closed or in convoy, since when, and what Statens vegvesen's message says about reopening, and lists the closures logged so far by cause with how long they took (`web/src/components/WhyClosed.astro`, read from `road_events` by `agent/lib/closures.ts`). The cause is read from the Norwegian text: the clause that says the road is closed ("Berging av kjøretøy, vegen er stengt") wins over anything else the message names, otherwise the first cause named, with slippery roads and roadworks last; no cause in the text counts as unknown. When a message names several, which one counts is our choice, and the page says so. Winter closures and passes closed at times aren't counted, and a closure over the gap in the log (23 to 24 December 2026) is counted without a length. A winter driving guide for visitors (`/en/winter-driving/`, with `/vinterkjoring/`, `/pl/jazda-zima/` and `/lt/vairavimas-ziema/`, in `web/src/content/winter.ts`) covers checking a pass before you leave, the tyre rules, chains, convoy driving and charging an EV in the cold, each part with the Statens vegvesen or NAF page it rests on, plus a glossary of the Norwegian status words. Every page's footer has a short site map (`web/src/components/SiteFooter.astro`): the most-searched passes and tunnels, the routes, the data sources and their licences, and the pages about the site, each road group ending with its full list. `/sitemap.xml` is built per request from the log (`web/src/lib/sitemap.ts`), so it lists every pass and tunnel page in all four languages, and is cached for an hour. Without `DATABASE_URL` the schedule does nothing and the pages say the history hasn't started. vegmcp.no started logging on 11 December 2026. Derived history is credited as containing NLOD data from Statens vegvesen.

## Events

The endpoint offers the [MCP Events extension](https://modelcontextprotocol.io/seps/3415-events-extension) (`io.modelcontextprotocol/events`, beta) when `DATABASE_URL` is set, and says so in the `initialize` result, both as `capabilities.extensions["io.modelcontextprotocol/events"]` and as the top-level `capabilities.events` that ChatGPT looks for.

- `events/list` lists `pass.status_changed` and `tunnel.status_changed`.
- `events/poll` takes `name`, `cursor` (`null` starts from now), optional `maxEvents` (default 50, at most 100) and `maxAgeMs`, and `arguments` with `passes` or `tunnels` (ids or names, at most 30) and `states` (such as `["closed", "convoy"]`). It answers with the status changes after the cursor and `nextPollMs` of five minutes.
- Webhook delivery (what ChatGPT uses): `events/subscribe` takes `name`, `arguments`, `delivery` (`mode: "webhook"`, an https `url` and a `whsec_` `secret`), `cursor` and `ttlMs`. Before storing the subscription, the server sends the callback a signed `{"type":"verification","challenge":…}` and needs the challenge echoed back (a failure answers `-32015` with `data.reason`). The grant is 24 hours by default, at least an hour and at most a week. The 15-minute history job then POSTs each new matching change, one event per request, signed with [Standard Webhooks](https://www.standardwebhooks.com/) (`webhook-id`, `webhook-timestamp`, `webhook-signature`, `X-MCP-Subscription-Id`). A failed send is tried three times in the run and again in the next runs; after an hour the event is skipped, after six hours the subscription is dropped, and `410` drops it at once. `events/unsubscribe` takes the same `name`, `arguments` and `delivery.url`. Code: `agent/lib/webhooks.ts`, tables `event_subscriptions` and `webhook_verifications`.
- Callbacks must be https on port 443 at a public address. The address is checked again when each request connects, and redirects are never followed.
- vegmcp has no sign-in, so every caller counts as the same principal. The spec asks for an authenticated principal for webhooks, so that nobody can end someone else's subscription by guessing its URL; ChatGPT's callback URLs are long and random, and the verification handshake stops anyone pointing our requests at an address that didn't ask for them.
- `events/stream` (push) answers `-32026` (Unsupported).
- Events come from `road_events` (see History), so they are up to 15 minutes late. Payloads hold the item, road, status before and after and the source credit, never message text.
- `server/discover` is not answered yet: SDK 1.32 doesn't speak protocol 2026-07-28, so the extension is advertised in `initialize` instead.

Try it with curl:

```sh
curl -s https://vegmcp.no/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -H 'mcp-method: events/poll' -H 'mcp-name: pass.status_changed' \
  -d '{"jsonrpc":"2.0","id":1,"method":"events/poll","params":{"name":"pass.status_changed","cursor":null}}'
```

Then send the `cursor` from the answer back in the next poll. `npm run events` does this in a loop and prints each change (`npm run events -- http://localhost:3000/mcp tunnel.status_changed closed` for another endpoint, event or states).

## Limits

The endpoint is public and read-only, so it keeps each call small:

- Identical calls within a minute share one answer (`VEGMCP_ANSWER_CACHE_SECONDS`, 0 turns it off).
- Request bodies over 32 KB get 413, and JSON-RPC batches over 10 messages get 400.
- A call takes at most 20 roads, 30 passes for `pass_changes` and 100 characters per pass or tunnel name.

## Monitoring

The MCP endpoint can send monitoring to [Sentry](https://sentry.io/). It's off unless `SENTRY_DSN` is set: without it, Sentry isn't loaded and nothing is sent.

With it on:

- Each tool call is traced with its tool name, client app, duration and whether it failed ([MCP monitoring](https://docs.sentry.io/platforms/javascript/guides/node/mcp-monitoring/)). Tool inputs and outputs, IP addresses, headers and cookies are not recorded.
- Failures on the server's side, such as DATEX or the pilot snapshot being unavailable, are reported as errors. A caller's mistake, such as an unknown pass or a road number that can't be read, is not, and neither is a request the MCP transport turns away, such as a browser opening /mcp.
- A `report_problem` tool ([agent feedback](https://docs.sentry.io/platforms/javascript/guides/node/mcp-monitoring/agent-feedback/), `@sentry/mcp`, beta) lets agents send a short report of what they tried and what went wrong. Server-side errors point the agent to it. Reports arrive in Sentry's User Feedback, tagged by kind, impact and tool.

- Spot checks run after each history round (every 15 minutes) and send a warning for each place where vegmcp disagrees with Statens vegvesen itself: a pass the DATEX feed calls open while vegvesen.no calls it closed, or the other way round, and a message whose closure hours vegmcp reads differently from the hours written in its own text ("gyldig mellom 14:30 og 16:00 …"), which is how a time zone mistake shows. One Sentry issue per pass and check, tagged `job: spot-check`. When a check is skipped because DATEX or vegvesen.no didn't answer, the run logs a warning line naming the missing source and counts the skip in Sentry (`spot_check.skipped`), but opens no Sentry issue: the missing source has its own alert (the pilot's cron monitor, the feed's read errors). A run that fails outright sends its error. How many passes and messages each run compared goes to Sentry as metrics (`spot_check.*`). They hold only Vegvesen's public data and counts. See `agent/lib/spot-check.ts`.
- The pilot reader checks in with a [Sentry Cron monitor](https://docs.sentry.io/product/crons/) (`vegmcp-pilot`) when `SENTRY_DSN` is in its `.env.local`. Sentry opens an issue when two runs in a row fail or don't happen, before the snapshot counts as out of date at 45 minutes. A failed run also sends its error.

`SENTRY_TRACES_SAMPLE_RATE` (0 to 1, default 1) traces a share of calls if the volume grows. The website uses Vercel Web Analytics for page views, without cookies. Everything collected and how long it is kept is on the [privacy page](https://vegmcp.no/en/privacy/).

## Run it yourself

Needs Node 22 or newer (Vercel builds with Node 26).

```bash
npm install && (cd web && npm install)
cp .env.example .env     # add your own DATEX_USERNAME and DATEX_PASSWORD, or set VEGMCP_DEMO=1
npm test                 # runs on bundled sample data, no account needed
npm run smoke            # one live read of DATEX: record types, coverage, pass table
npm run smoke:passes     # one live read of the DATEX 3.6 pass feed: which passes it covers
npm run dev:demo         # the MCP server on sample data
```

Over stdio, for a local MCP client: `npm run build:stdio`, then point the client at `node dist/stdio.mjs` with `DATEX_USERNAME` and `DATEX_PASSWORD` in its environment.

### Source modes

| Setting | Source |
| --- | --- |
| `VEGMCP_DEMO=1` | Bundled sample data |
| `DATEX_USERNAME` and `DATEX_PASSWORD`, no Blob token | Live DATEX II for everything |
| DATEX account and `BLOB_READ_WRITE_TOKEN` | Hybrid: traffic messages from DATEX II, mountain pass and tunnel lists from the pilot snapshot (`VEGMCP_SOURCE=datex+pilot` forces it). This is what vegmcp.no runs, with `VEGMCP_PASS_SOURCE=datex` on top. |
| `BLOB_READ_WRITE_TOKEN` and no DATEX account | Pilot snapshot from Vercel Blob (`VEGMCP_SOURCE=pilot` forces it) |
| `VEGMCP_SOURCE=web` | Reads vegvesen.no directly with Playwright (local testing only) |

`VEGMCP_PASS_SOURCE=datex` reads mountain pass status from DATEX II 3.6 on top of any mode with a DATEX account; `pilot` turns it off. Unset, it's on in Vercel preview deployments and off in production.

Other settings: `VEGMCP_CACHE_SECONDS` (how long a DATEX read is kept, default 120), `VEGMCP_ANSWER_CACHE_SECONDS` (default 60), `DATABASE_URL` for the history log (see below), `SENTRY_DSN` and `SENTRY_TRACES_SAMPLE_RATE` for monitoring, `MET_LOCATIONFORECAST_URL` (another Locationforecast complete endpoint, for testing), `NOBIL_API_KEY` for the chargers on route pages (and `NOBIL_API_URL` to point elsewhere for testing), and `VEGMCP_WEB_FIXTURES=1`, which gives the site made-up pass and tunnel rows and crossing windows when there is no `DATABASE_URL` (for the layout check).

Opening alerts ("one email when the pass opens", for closed and convoy passes) are off, on vegmcp.no too: no form, no tables, no emails, and `/varsel/` is a 404. They need all of `VEGMCP_ALERTS=on`, `VEGMCP_MAIL_KEY` (a [Resend](https://resend.com/) API key), `VEGMCP_MAIL_FROM` (the sender, such as `vegmcp <varsel@example.com>`) and `DATABASE_URL`. [docs/opening-alerts.md](docs/opening-alerts.md) has the steps to take first, among them the privacy page.

### Deploy to Vercel

```bash
npx eve link --non-interactive --project <your-project>
npx vercel env add DATEX_USERNAME production
npx vercel env add DATEX_PASSWORD production
npx vercel env add SENTRY_DSN production   # optional, turns on monitoring
npx eve deploy --non-interactive --yes
```

Then add `https://<your-domain>/mcp` to an MCP client, for example `claude mcp add --transport http vegmcp https://<your-domain>/mcp`.

### Running the pilot reader

Only if you need it. `scripts/pilot-publish.ts` reads the pages once and uploads the snapshot. `ops/no.vegmcp.pilot.plist` is a launchd template that runs it every 15 minutes on macOS: replace the paths, copy it to `~/Library/LaunchAgents/` and load it with `launchctl`. It needs Playwright (`npm i -D playwright && npx playwright install chromium`) and `BLOB_READ_WRITE_TOKEN` in `.env.local`. Add `SENTRY_DSN` there too to get an alert when runs stop.

## Project layout

- `agent/` the [eve](https://vercel.com/docs/frameworks/agents/eve) agent. `schedules/road-history.ts` writes the history log. `channels/mcp.ts` serves the tools at `/mcp` through `agent/lib/app-server.ts` (the official MCP SDK, stateless, no auth). It publishes tools only, so the public endpoint can't start model runs.
- `agent/lib/` sources (DATEX, pilot, demo, hybrid), the DATEX parser, the pass and tunnel queries, the answer cache, the request limits, the MCP Events extension (`events.ts`, `events-endpoint.ts`, `webhooks.ts`) and the optional Sentry monitoring (`monitoring.ts`).
- `agent/tools/` one file per tool.
- `bin/stdio.ts` the same tools over stdio.
- `ui/pass-map/` the map view and `ui/pass-profile/` the climb and bends view. `npm run build:ui` bundles them into `agent/lib/ui/pass-map-html.ts` and `agent/lib/ui/pass-profile-html.ts` (generated, committed). The profile view draws with `agent/lib/profile-draw.ts`, the same code as the pass pages.
- `web/` the Astro site: Norwegian at `/`, English at `/en/`, an about page (`/om/` and `/en/about/`), a privacy page (`/personvern/` and `/en/privacy/`), a page per pass and tunnel, install steps and one-click install links for more than a dozen apps (with the name, description and icon to copy for ChatGPT), WebMCP and MCP discovery files. The front page board is rendered on the server from `/mcp` and refreshed in the browser. Visitor-facing text lives in `web/src/content/`.
- `vercel.ts` one Vercel project: the site at `/`, MCP at `/mcp`.
- `server.json` the entry for the [MCP Registry](https://registry.modelcontextprotocol.io/) (remote only). `docs/directories.md` has the listing copy for the registry, Claude and ChatGPT, and what's left before submitting.
- `test/` Node's test runner on sample data.
- `scripts/check-layout.mjs` the layout check for phones and tablets (`npm run check:layout`, see the product-design skill in `.claude/skills/product-design/`). The site's design tokens and layout primitives are at the top of `web/src/styles/site.css`; the header on every page is `web/src/components/SiteHeader.astro`.

Pass coordinates in `agent/lib/passes.ts` are approximate. Matching leans on road numbers and place names.

## Contributing

Issues and pull requests are welcome. Please run `npm test` before you open one (and `npm run check:layout` for a change to the site), and keep Statens vegvesen's terms in mind: Norwegian message text stays untranslated and every result credits the source.

## Credits

Made by [Knut Melvær](https://x.com/kmelve). Road data from Statens vegvesen; weather for crossing times from MET Norway. Built on [eve](https://vercel.com/eve) and the official [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk); maps with [Leaflet](https://leafletjs.com/) and Kartverket tiles; site with [Astro](https://astro.build/).

## License

The code is [MIT](LICENSE). The data belongs to Statens vegvesen and comes under [NLOD](https://data.norge.no/nlod/en/2.0). Map tiles are © Kartverket, CC BY 4.0.
