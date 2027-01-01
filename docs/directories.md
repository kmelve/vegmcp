# Listing vegmcp in MCP directories

What's ready in the repo for each MCP directory, the copy for each listing, and the steps only Knut can take. Nothing here has been published or submitted. The order to do them in is at the end, under [Steps left for Knut](#steps-left-for-knut).

Sources, read 11 and 14 December 2026:

- MCP Registry quickstart: https://modelcontextprotocol.io/registry/quickstart
- MCP Registry server.json schema: https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json
- Claude directory submission: https://claude.com/docs/connectors/building/submission
- OpenAI plugin guidelines: https://developers.openai.com/plugins/plugin-guidelines
- OpenAI submission: https://developers.openai.com/plugins/deploy/submission
- GitHub MCP Registry (publish to the MCP Registry first, then ask GitHub): https://github.blog/ai-and-ml/generative-ai/how-to-find-install-and-manage-mcp-servers-with-the-github-mcp-registry/
- Glama ownership files: https://glama.ai/mcp/schemas/server.json
- Docker MCP catalog: https://github.com/docker/mcp-registry/blob/main/CONTRIBUTING.md
- awesome-remote-mcp-servers: https://github.com/jaw9c/awesome-remote-mcp-servers
- awesome-mcp-servers (needs a Glama backlink): https://github.com/punkpeye/awesome-mcp-servers/blob/main/CONTRIBUTING.md
- Smithery's changes on 31 October 2026: https://smithery.ai/future
- LM Studio install links: https://lmstudio.ai/docs/app/mcp/deeplink

## What's done

| Requirement | Where | Status |
| --- | --- | --- |
| A human title on every tool | `TOOL_META` in agent/lib/schemas.ts, used by agent/lib/app-server.ts and bin/stdio.ts | Done, tested in test/apps.test.ts and test/stdio.test.ts |
| Tool annotations, all four set explicitly | Same place. The six road tools: `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`. `report_problem`: write, not destructive, not idempotent, not open world (agent/lib/monitoring.ts) | Done, tested |
| Server title and website in `initialize` | `serverInfo.title` and `serverInfo.websiteUrl` | Done, tested |
| server.json for the MCP Registry | server.json, remote only at https://vegmcp.no/mcp | Done, checked against the schema and in test/docs.test.ts |
| Privacy policy in Norwegian and English | https://vegmcp.no/personvern/ and https://vegmcp.no/en/privacy/ (web/src/content/privacy.ts), linked from every footer | Done |
| Data sources declared | The privacy page, the about page and the footer: Statens vegvesen under NLOD, MET Norway and Kartverket under CC BY 4.0 | Done |
| No sign-in | The endpoint needs no authentication | Already true |
| Icon | https://vegmcp.no/icon-512.png (512 × 512 PNG) and https://vegmcp.no/favicon.svg | Already there |
| Documentation | https://vegmcp.no/en/about/ and https://vegmcp.no/om/ | Already there |
| OpenAI domain check path | vercel.ts serves /.well-known/openai-apps-challenge as plain text | Ready for the token |
| Terms of service in Norwegian and English | https://vegmcp.no/vilkar/ and https://vegmcp.no/en/terms/ (web/src/content/terms.ts) | Live |
| One-click install links | The site's developer section: Cursor, VS Code, VS Code Insiders and LM Studio open the app and add the server. The README has buttons for Cursor, VS Code and VS Code Insiders (GitHub drops links that start with an app's own scheme, so the README uses the https redirects) | Done |
| Glama ownership file | glama.json at the repo root, with `kmelve` as maintainer | Done; Glama reads it when Knut claims the listing |
| Docker MCP catalog files | docs/listings/docker-mcp-registry/ (server.yaml, tools.json, readme.md) | Ready to copy into a pull request |

Why `openWorldHint` is false for the road tools: they only reach one fixed source, Norwegian road status from Statens vegvesen, never the open web or an address the caller picks. OpenAI's guidelines say connectivity alone doesn't make a tool open world. `report_problem` writes a short note to our own Sentry project and nowhere else.

## Decisions

Knut picked on 11 December 2026: Vegstatus in ChatGPT, `io.github.kmelve/vegmcp` in the registry, GitHub issues for support. The terms of service page is live.

### 1. The name (decided: Vegstatus in ChatGPT, vegmcp elsewhere)

OpenAI's guidelines say not to append "MCP", "MCP Server" or "Plugin" to a name, and to avoid generic dictionary words. "vegmcp" carries "mcp" inside the word, so a ChatGPT reviewer may read it as appended. The Claude directory and the MCP Registry have no such rule.

| Option | For | Against |
| --- | --- | --- |
| **vegmcp** everywhere | One name, matches the domain and the repo | ChatGPT review may ask for a change |
| **Vegstatus** in ChatGPT, vegmcp elsewhere | Norwegian for "road status", short, says what it does | Close to a dictionary word, which OpenAI asks to avoid; two names to keep track of |
| **Fjellvakt** ("mountain watch") in ChatGPT, vegmcp elsewhere | Distinctive, fits the mountain pass focus | Doesn't cover tunnels and road messages; needs a name check before use |

Knut chose **Vegstatus** for ChatGPT and **vegmcp** everywhere else. Whatever the name, it must not suggest that the service comes from Statens vegvesen, so no "vegvesen" in it.

### 2. The registry namespace (decided: `io.github.kmelve/vegmcp`)

The registry name is permanent once published.

- **`io.github.kmelve/vegmcp`** (in server.json now): Knut signs in with GitHub and publishes. Nothing else to set up.
- **`no.vegmcp/vegmcp`**: ties the listing to the domain Knut owns and doesn't depend on the GitHub username. It needs a DNS TXT record on vegmcp.no and a key pair for `mcp-publisher login dns`. To switch, change `name` in server.json and in web/public/mcp/server-card (a test keeps them equal), and the prefix in the server.json test in test/docs.test.ts.

Knut chose the GitHub name, since it needs no DNS change.

### 3. Terms of service for ChatGPT (done)

OpenAI's submission asks for four HTTPS links: website, support, privacy policy and terms of service. All four exist now. The terms are live at https://vegmcp.no/vilkar/ and https://vegmcp.no/en/terms/.

### 4. A support contact (decided: GitHub issues)

Both the Claude and ChatGPT forms ask for a support contact. Knut chose GitHub issues: https://github.com/kmelve/vegmcp/issues. If a directory insists on an email address, Knut picks which one; it isn't in the repo.

### 5. ChatGPT rule 3.5b

OpenAI's guidelines say: "We cannot approve plugins that primarily function as unofficial connectors to third-party services". vegmcp reads Statens vegvesen's open data (DATEX, published under NLOD for reuse), and in the pilot it also reads the public pages on vegvesen.no/trafikk. A reviewer could see it as an unofficial connector to Statens vegvesen. The case for approval: the data is open government data licensed for reuse, vegmcp adds a map, history and trip checks, and it credits the source and says it isn't affiliated. It may help to finish the move off the vegvesen.no pilot before submitting to ChatGPT, so every answer comes from the licensed DATEX service.

## Listing copy

### MCP Registry (English only)

- **Title:** vegmcp
- **Description (93 of 100 characters):** Live status of Norwegian mountain passes, tunnels and traffic messages from Statens vegvesen.

### Claude directory

**Name (up to 100 characters):** vegmcp

**One-liner (up to 200 characters)**

- English: Is the mountain pass open? Live status for Norwegian mountain passes, tunnels and traffic messages from Statens vegvesen, with a map in the conversation.
- Norsk: Er fjellovergangen åpen? Status nå for fjelloverganger, tunneler og trafikkmeldinger fra Statens vegvesen, med kart i samtalen.

**Description (up to 2,000 characters)**

English:

> vegmcp gives Claude the current status of Norwegian roads from Statens vegvesen, the Norwegian Public Roads Administration. Ask whether a mountain pass is open, whether there's convoy driving over Haukelifjell, or whether Oslofjordtunnelen is closed tonight, and Claude answers from the latest data with the source and the time it was read.
>
> - Mountain passes: about 90 passes with their status (open, convoy driving, closed for periods, closed or closed for the winter) and, for many, Statens vegvesen's outlook for the next six hours.
> - Trip check: give the roads and when you leave, and Claude checks the passes and tunnels on the way for that time.
> - Tunnels: about 40 tunnels, among them Oslofjordtunnelen.
> - Traffic messages: closures, road work, rockfalls and accidents by road number, type, time or area.
> - Changes: what changed since the last time Claude checked.
> - Crossing window: the best times to cross a pass over the next 48 hours, from MET Norway's forecast at points along the road and the risk of closure.
> - Pass profile: how high, steep and winding a pass is, from the national road database (NVDB).
> - Heavy vehicles: winter rules for vehicles over 3,500 kg in English, Norwegian, Polish or Lithuanian, each with its Statens vegvesen source.
>
> Answers about passes, tunnels and trips come with a map in the conversation, coloured by status. Messages are quoted in Norwegian exactly as Statens vegvesen publishes them.
>
> vegmcp only reads public data. It needs no account and stores nothing you ask. It is not affiliated with Statens vegvesen. Check vegvesen.no/trafikk or call 175 before you drive.

Norsk:

> vegmcp gir Claude status for vegene i Norge fra Statens vegvesen. Spør om en fjellovergang er åpen, om det er kolonnekjøring over Haukelifjell eller om Oslofjordtunnelen er stengt i kveld, så svarer Claude ut fra de siste dataene, med kilde og tidspunktet de ble lest.
>
> - Fjelloverganger: rundt 90 fjelloverganger med status (åpen, kolonnekjøring, stengt i perioder, stengt eller vinterstengt), og for mange Statens vegvesens varsel for de neste seks timene.
> - Tursjekk: oppgi vegene og når du kjører, så sjekker Claude fjelloverganger og tunneler på ruten for det tidsrommet.
> - Tunneler: rundt 40 tunneler, blant dem Oslofjordtunnelen.
> - Trafikkmeldinger: stenginger, vegarbeid, ras og ulykker etter vegnummer, type, tid eller område.
> - Endringer: hva som har endret seg siden sist Claude sjekket.
> - Kryssingsvindu: de beste tidene å krysse en fjellovergang de neste 48 timene, fra Meteorologisk institutts varsel langs vegen og faren for stenging.
> - Profil: hvor høy, bratt og svingete en fjellovergang er, fra Nasjonal vegdatabank (NVDB).
> - Tunge kjøretøy: vinterreglene for kjøretøy over 3500 kg på engelsk, norsk, polsk eller litauisk, hver med kilde hos Statens vegvesen.
>
> Svar om fjelloverganger, tunneler og turer kommer med et kart i samtalen, farget etter status. Meldingene gjengis på norsk, slik Statens vegvesen publiserer dem.
>
> vegmcp leser bare offentlige data. Den krever ingen konto og lagrer ikke hva du spør om. vegmcp er ikke tilknyttet Statens vegvesen. Sjekk vegvesen.no/trafikk eller ring 175 før du kjører.

**Other fields**

- Categories: pick the portal's closest to travel, maps or transport (one to five).
- Documentation URL: https://vegmcp.no/en/about/
- Privacy policy URL: https://vegmcp.no/en/privacy/
- Icon: web/public/icon-512.png
- Slug (permanent once published): `vegmcp`
- Authentication: none
- Data handling: reads a third-party API (Statens vegvesen). No user data is stored.

### ChatGPT app directory

OpenAI's limits: display name up to 30 characters, short description up to 30, long description up to 4,000.

- **Display name:** Vegstatus
- **Short description (30):** Norwegian road and pass status
- **Norsk kort beskrivelse (30):** Fjelloverganger og tunneler nå
- **Long description:** the Claude description above, with "Claude" replaced by "ChatGPT". OpenAI asks it to cover the tasks, who it's for and its limits; the last paragraph covers the limits.
- **Developer name:** Knut Melvær
- **Category:** the dashboard's closest to travel or navigation.
- **Website:** https://vegmcp.no/en/
- **Support:** https://github.com/kmelve/vegmcp/issues
- **Privacy policy:** https://vegmcp.no/en/privacy/ (Norwegian: https://vegmcp.no/personvern/)
- **Terms of service:** https://vegmcp.no/en/terms/ (Norwegian: https://vegmcp.no/vilkar/)
- **Authentication:** none.
- **No pricing, no comparisons with other products**, as OpenAI asks.

OpenAI's submission is a ZIP package with a plugin manifest and an MCP config pointing at https://vegmcp.no/mcp. It isn't built yet. With the terms page live it's a few small files, best made once Knut has verified his identity with OpenAI, since the form may ask for more.

OpenAI also checks the domain: it gives a token, and https://vegmcp.no/.well-known/openai-apps-challenge must return exactly that token as plain text. vercel.ts already serves that path as text/plain; the token goes in web/public/.well-known/openai-apps-challenge, with nothing else in the file.

### ChatGPT test cases

Answers depend on the live data, so the expected responses describe what a good answer holds, not the exact status.

**Should use vegmcp**

1. "Is Haukelifjell open right now?"
   Calls `mountain_pass_status` with `pass: "Haukelifjell"`. Says the status (for example open or convoy driving), quotes any message in Norwegian, names Statens vegvesen and the time the data was read, and shows the map.
2. "I'm driving Oslo to Bergen on Rv7 tomorrow at 8. Anything I should know?"
   Calls `trip_check` with `roads: ["Rv7"]` and tomorrow's departure time. Reports Hardangervidda and any tunnels or messages on Rv7 for that time, and shows the map. A question without a road, such as "Which way should I drive from Oslo to Bergen today?", calls it with `from: "Oslo"` and `to: "Bergen"` and gets the four ways ranked, with the pick and Statens vegvesen's risk for the next six hours.
3. "Is Oslofjordtunnelen closed tonight?"
   Calls `tunnel_status` for Oslofjordtunnelen. Says whether it's open or closed and any planned closure in the message, with source and time.
4. "Any road work or closures on E6 in Trøndelag?"
   Calls `road_messages` with `roads: ["E6"]` and the area. Lists the messages in Norwegian with road, place and time, or says there are none.
5. "Which mountain passes are closed for the winter?"
   Calls `mountain_pass_status` without a pass. Lists the passes with status winter closed, with source and time.

**Should not use vegmcp**

1. "What's the weather in Tromsø this weekend?" A weather question, not road status.
2. "Book me a ferry from Bodø to Moskenes." vegmcp can't book anything.
3. "Is Donner Pass on I-80 open?" A road outside Norway; vegmcp only covers Norwegian roads.

### Demo video script (about 75 seconds)

1. **0–8 s.** vegmcp.no front page on a phone. Voice: "Is the mountain pass open? vegmcp lets ChatGPT and Claude answer from Statens vegvesen's live road data."
2. **8–20 s.** In ChatGPT, add the app from the directory (or Settings, Apps). Voice: "No account, no sign-in."
3. **20–38 s.** Type "Is Haukelifjell open right now?" The answer appears with the status, the Norwegian message, the source and time, and the map. Voice: "It answers with the status, the message as Statens vegvesen wrote it, and when the data was read."
4. **38–58 s.** Type "I'm driving Oslo to Bergen on Rv7 tomorrow at 8. Anything I should know?" The trip check shows Hardangervidda and the six-hour outlook on the map. Voice: "Give it your road and when you leave, and it checks every pass and tunnel on the way."
5. **58–70 s.** Tap a pass on the map, which opens its page on vegvesen.no. Voice: "Every pass links to Statens vegvesen."
6. **70–75 s.** End card: vegmcp.no. "Not affiliated with Statens vegvesen. Check vegvesen.no/trafikk or call 175 before you drive."

### GitHub MCP Registry

GitHub's registry, which VS Code's MCP gallery shows, takes servers that are in the MCP Registry and asks the author to request inclusion. Publish to the MCP Registry first, then Knut sends this from his own mail:

> **To:** partnerships@github.com
> **Subject:** MCP server for the GitHub MCP Registry: io.github.kmelve/vegmcp
>
> Hi,
>
> I'd like vegmcp to be included in the GitHub MCP Registry. It's published in the MCP Registry as io.github.kmelve/vegmcp: a remote server at https://vegmcp.no/mcp with live status of Norwegian mountain passes, tunnels and traffic messages from Statens vegvesen. It needs no sign-in, every road tool is read-only, and the code is MIT licensed at https://github.com/kmelve/vegmcp.
>
> Knut

### Glama

Glama lists public GitHub repos on its own. glama.json at the repo root names `kmelve` as maintainer, so Knut can claim the listing when signed in to Glama with GitHub. A claimed listing is also what awesome-mcp-servers asks for (a backlink to the Glama page).

Glama also lists remote servers as connectors. Claiming that one needs a token from Glama's claim panel, served at https://vegmcp.no/.well-known/glama.json. Once Knut has the token, it's one small file in web/public/.well-known/.

### Docker MCP catalog

A pull request to https://github.com/docker/mcp-registry adding `servers/vegmcp/` with the three files in docs/listings/docker-mcp-registry/. Remote servers need no Dockerfile. Docker asks for a license that lets people use the server; vegmcp is MIT. Before opening it, run `task remote-wizard` in the fork to check the category and field names, then `task catalog -- vegmcp` to test.

### awesome-remote-mcp-servers

A pull request to https://github.com/jaw9c/awesome-remote-mcp-servers adding one table row. The list has no travel category; Transit is closest.

```
| vegmcp | Transit | `https://vegmcp.no/mcp` | Open | [Knut Melvær](https://github.com/kmelve) |
```

### awesome-mcp-servers

A pull request to https://github.com/punkpeye/awesome-mcp-servers. It's for servers you can run yourself, which vegmcp is through its stdio build (`npm run build:stdio`). The pull request must link the Glama listing, so claim that first. One line under the closest category (Travel & Transportation, if it's still there). Check the two markers against the list's legend: 📇 for TypeScript and ☁️ for a cloud service, as I remember it.

```
- [kmelve/vegmcp](https://github.com/kmelve/vegmcp) 📇 ☁️ - Live status of Norwegian mountain passes, tunnels and traffic messages from Statens vegvesen, with crossing windows, pass profiles and winter rules for heavy vehicles.
```

### mcp.so

Either the submit form on mcp.so or a pull request to https://github.com/chatmcp/mcpso adding one line:

```
- [vegmcp](https://github.com/kmelve/vegmcp) — Live status of Norwegian mountain passes, tunnels and traffic messages from Statens vegvesen.
```

### Smithery (skip for now)

Smithery shut down its proxy, accounts and API keys on 31 October 2026 and stays only as a public registry with a curated set of verified servers. It no longer documents a way to submit, so there's nothing to do there now.

### Cursor

The install button covers Cursor users. Cursor's documentation pages now redirect elsewhere, and I couldn't confirm a current way to get a remote server into a Cursor directory, so there's no listing step for Cursor.

## Claude carousel screenshots

The Claude directory shows 3 to 5 PNG screenshots, at least 1,000 px wide, cropped to the app's answer without the prompt, with the prompt text given separately. No video or GIF.

I couldn't make these here: it needs Claude with the vegmcp connector added, signed in to Knut's account, and the map rendered in the conversation. Suggested shots:

1. **"Is Haukelifjell open right now?"** The pass status card and map.
2. **"I'm driving Oslo to Bergen on Rv7 tomorrow at 8. Anything I should know?"** The trip check map with the route's passes.
3. **"Which mountain passes are closed right now?"** The map of Norway with closed passes marked.
4. **"Is Oslofjordtunnelen open?"** The tunnel on the map.
5. **"What changed on the mountain passes since this morning?"** The changes list.

Take them on a desktop browser window at least 1,200 px wide, crop to the answer, and keep the prompts in a text file next to them.

## Steps left for Knut

Nothing below has been done. Each one publishes, verifies, accepts terms or posts in Knut's name, so each needs Knut. In order, with the widest reach for the least work first:

1. **MCP Registry:** publish. About five minutes, and it's the source the GitHub registry and several other directories read from.
2. **Claude directory:** submit the form. Needs the screenshots.
3. **GitHub MCP Registry:** send the email above, after step 1.
4. **ChatGPT app directory:** the largest audience but the slowest: identity verification, the domain token, the package and a video. Rule 3.5b is a risk.
5. **Glama:** claim the listing.
6. **Docker MCP catalog:** open the pull request with the files in docs/listings/docker-mcp-registry/.
7. **awesome-remote-mcp-servers, awesome-mcp-servers and mcp.so:** one pull request or form each, with the lines above. awesome-mcp-servers needs step 5 first.

### MCP Registry

1. Install the publisher: `brew install mcp-publisher`.
2. From the repo root: `mcp-publisher login github`, then `mcp-publisher publish`.
3. Check the listing by searching the registry for vegmcp.
4. When the server changes, bump `version` in package.json and server.json together (a test checks they match) and publish again.

### Claude directory

1. Open claude.ai/directory/manage on a paid Claude plan and choose "MCP connector".
2. Fill in the fields from the listing copy above, upload the icon and the screenshots.
3. Answer the use cases, company, authentication (none) and data handling questions, run the portal's test, and accept the seven compliance acknowledgments.
4. Questions about the review go to mcp-review@anthropic.com.

### ChatGPT app directory

1. Verify identity (individual or business) in the OpenAI Platform organization settings. This is required before submitting. A project with EU data residency can't submit.
2. Ask for the plugin package, which takes a few small files now that the terms page is live.
3. Get the domain token from OpenAI, add it to web/public/.well-known/openai-apps-challenge and deploy, then run OpenAI's domain check.
4. Record the demo video from the script above and put it at a public URL.
5. At platform.openai.com/plugins: upload the package, fill in the listing, the test cases above and the video URL, and add the Norwegian localization.
6. Complete OpenAI's policy attestations and submit.
7. Before any announcement, OpenAI asks that press be coordinated with press@openai.com.
