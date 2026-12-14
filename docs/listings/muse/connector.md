# vegmcp for Meta Muse

What Meta's Muse Connector Platform asks for, filled in for vegmcp. It follows the sections of Meta's [Connector Guidelines](https://platform.muse.ai/docs), read 14 December 2026. The form itself sits behind a sign-in at [platform.muse.ai](https://platform.muse.ai/), so fields the guidelines don't name may also come up there.

Nothing here has been submitted. Submitting, business verification, the data processing questionnaire and accepting Meta's terms are Knut's steps.

## Connector overview (5.1)

- **Name:** vegmcp
- **What it does:** live status of Norwegian mountain passes, tunnels and traffic messages from Statens vegvesen, the Norwegian Public Roads Administration, with the source and the time each answer was read.
- **Intended users:** people driving in Norway: trip planners crossing the mountains, holiday and cabin drivers, and lorry drivers.
- **Supported tasks:** is a pass open now or at a given time; check a planned trip on given roads and times; is a tunnel open; which closures or road work are on a road; what changed since the last check; the best time to cross a pass over the next 48 hours; how steep and winding a pass is; winter rules for vehicles over 3,500 kg.
- **How it improves on the browser:** the status lives on several pages of vegvesen.no, and the outlook, forecast and road profile sit in other services again (Statens vegvesen's DATEX feed, MET Norway, NVDB). vegmcp joins them in one answer for a route and a time, keeps a history so it can say what changed, and ranks crossing times. The information is the outcome, which the guidelines accept for a read-only connector.
- **Restrictions to disclose:** covers Norwegian roads only. Traffic messages are in Norwegian, as Statens vegvesen publishes them, and are not translated. No account, no plan, no age limit. Not affiliated with Statens vegvesen.
- **Endpoint:** `https://vegmcp.no/mcp` (MCP over Streamable HTTP). Production only; there is no separate test environment.
- **Authentication:** none. The endpoint is public and needs no sign-in, so there's no OAuth client, API key or scope to hand over, and no read-only option to offer (every road tool is read-only already).
- **Test account (5.5):** none needed. Reviewers can call every tool without signing in, with no SMS or email codes.
- **Documentation:** https://vegmcp.no/en/about/ and this file.
- **Privacy policy:** https://vegmcp.no/en/privacy/
- **Terms:** https://vegmcp.no/en/terms/
- **Support:** https://github.com/kmelve/vegmcp/issues
- **Icon:** web/public/icon-512.png (512 × 512 PNG)
- **Payments:** none.

## Example prompts

1. Is Haukelifjell open right now?
2. I'm driving Oslo to Bergen on Rv7 tomorrow at 8. Anything I should know?
3. Is Oslofjordtunnelen closed tonight?
4. When is the best time to drive over Filefjell in the next two days?
5. How steep is Strynefjellet compared with the other way over?

## Tools and their classes (3.2, 5.4)

Meta classes each tool as Read, Write or Sensitive write. Until the portal has fields for it, the guidelines ask for the classes in the tool documentation. Every road tool only reads Statens vegvesen's public data and changes nothing.

| Tool | Class | Inputs | Output | Side effects |
| --- | --- | --- | --- | --- |
| `list_mountain_passes` | Read | none | The passes vegmcp tracks, with ids and roads | None |
| `mountain_pass_status` | Read | `pass` (optional name or id), `at` (optional ISO 8601 time) | Status per pass, the six-hour outlook where Statens vegvesen gives one, messages in Norwegian, source and time read | None |
| `trip_check` | Read | `roads` (road numbers), `departure`, `arrival` (optional ISO 8601 times) | A verdict, the passes on those roads and the messages that overlap the window | None |
| `road_messages` | Read | `roads`, `effects`, `at`, `near` (point and radius), `limit`, all optional | Traffic messages in Norwegian with road, place and time | None |
| `tunnel_status` | Read | `tunnel` (optional name), `roads` (optional) | Status per tunnel, closures first | None |
| `pass_changes` | Read | `since` (cursor from the last call), `passes` (optional) | What changed since the cursor, and a new cursor | None. The cursor is opaque text that the caller keeps; vegmcp stores nothing per caller |
| `crossing_window` | Read | `pass`, optional `minutes_to_pass`, `minutes_over`, `daylight`, `since` | The best times to leave over the next 48 hours, times to avoid, an hourly strip and a 7-day outlook, from MET Norway's forecast and Statens vegvesen's closure risk | None |
| `pass_profile` | Read | `pass` | Highest point, the climb from each end, steepest 500 m, hairpin bends and an altitude profile, from NVDB | None |
| `heavy_vehicles` | Read | optional `pass`, `language` (en, nb, pl or lt) | Winter rules for vehicles over 3,500 kg with their Statens vegvesen sources | None |
| `report_problem` | Write, not sensitive | What the agent tried and what went wrong, a kind and an impact | A thank-you | Sends a short report to vegmcp's own error tracking (Sentry). No user data, nothing sent to anyone else |

None of the tools is a sensitive write: nothing sends mail, posts, pays or changes an account.

Each answer carries the source, the time the data was read and Statens vegvesen's terms. `mountain_pass_status`, `trip_check` and `tunnel_status` also carry an MCP Apps map view; `pass_profile` carries drawings of the climb and bends. A client without MCP Apps gets the same data as JSON and text.

## Status handling, errors and rate limits (5.4)

- **Status:** every answer is read-only and immediate; there's nothing pending or queued.
- **Unknown pass, tunnel or road:** a tool error that names what wasn't found and suggests `list_mountain_passes`.
- **A source not answering (DATEX, MET Norway, NVDB):** a tool error that says which source failed, and points the agent to `report_problem`. Nothing is retried blindly.
- **Limits:** identical calls within a minute share one answer; request bodies over 32 KB get 413; JSON-RPC batches over 10 messages get 400; a call takes at most 20 roads, 30 passes for `pass_changes` and 100 characters per name.

## Data processing questionnaire (5.3)

The answers have to match the privacy page, https://vegmcp.no/en/privacy/. In short:

- **What it accesses:** only the tool inputs (pass, tunnel and road names, times, a map point), to answer the call. No account data, no contacts, no messages.
- **What it keeps:** not what a caller asks. An answer is held in the server's memory for up to 60 seconds so identical calls can share it, and isn't written down. Vercel's request logs (address, time, status code, User-Agent) can be read for one hour. Monitoring in Sentry (EU) records the tool name, the client app, how long a call took and whether it failed, not the inputs or outputs; errors are kept for 30 days. A client that subscribes to status changes (the MCP Events extension) leaves its callback address and signing secret, kept until the subscription ends, 24 hours by default and a week at most.
- **Who it's shared with:** nobody beyond those processors. Calls to Statens vegvesen, MET Norway and NVDB carry only the road, pass or points along it, nothing about the person asking.
- **How it's protected:** HTTPS only, hosted on Vercel, no user data stored.
- **Deletion:** there is no user data to delete; logs and monitoring data expire on the periods above.

Knut should read the questionnaire against the privacy page before he submits it, since it's his statement to Meta.
