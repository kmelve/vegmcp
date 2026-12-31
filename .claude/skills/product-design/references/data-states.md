# Data states: fresh, stale, failed, empty, loading

Every page and every tool answer shows data that comes from someone else, on a schedule we don't control. Design all five states before you call a change done, not only the fresh one. A driver acts on what we show, so the rule under all of them is: **never let a missing answer read as a good answer.**

| State | What it means | What to show | What never to show |
| --- | --- | --- | --- |
| Fresh | The source answered within its normal window | The status, with when it was read | |
| Stale | We have an answer, but older than its window | The last answer, labelled with its age, and what still holds | The old answer as if it were current |
| Failed | The source didn't answer, or answered with an error | What we still know from other sources, and that the rest is unknown | An error for things we could still answer; a blank list |
| Empty | The source answered, with nothing in it | Say there is nothing, and what that covers | An empty box with no words |
| Loading | We are waiting for a newer answer | The newest answer we already have, with a small "checking for updates" line | A spinner or "loading" in place of rows we could show |

## Rules

- **Unknown is a state.** When we can't tell, say "unknown" ("Ukjent" on the site, `state: "unknown"` in tool answers). Never fall back to "open", and never drop the item from a list without a word. Missing from a list reads as "nothing to report".
- **Say how old it is.** Every answer that can go stale carries when it was read (`tunnelsFetchedAt`, "Sist sjekket …"). A stale answer says so in words and in a field a program can read.
- **Say what is covered.** When only part of the picture is known, say which part ("only closures Statens vegvesen publishes in its traffic messages").
- **Answer what you can.** One source failing is no reason to fail the whole answer. Use what the other sources still give, and mark the rest.
- **Machines read this too.** Tool answers are polled by apps that never read the text. Stale and unknown need fields (`stale`, `statusUnknown`, `coverage`), not only a sentence.
- **No layout shift.** Loading swaps rows in place; it never empties a board that already has rows (see "The live board" in `decisions.md`).
- **The time belongs to the data.** A "read at" or "Kl. 08:15" line gives when the data shown was read, never when the page was built. When a live read fails and a page falls back to the history log, the time is the log's and the line says so (`hubReadAt` in `web/src/lib/hub.ts`, `fromLog` in `web/src/lib/route.ts`). Bad: "Kl. 02:23 er 7 av 13 åpne" on states from last night. Good: the log's time and "dette er den siste statusen loggen vår så".
- **Old status where the status is.** When a status is old, the label at the top says so ("Sist kjent: åpen", grey, never the open green) and the note sits right under it, not further down the page. Bad: a green "Åpen" with "Vi har ikke fått nye data siden …" four paragraphs below.
- **A section that failed keeps its heading.** When a part of a page can't load (the weather window, chargers, truck facts), keep the heading and say it couldn't be loaded. Leaving the section out reads as "there is nothing here". Bad: no charger section. Good: "Hurtigladere nær fjellet" and "Vi fikk ikke hentet hurtigladerne … akkurat nå."
- **Point to the source.** Every degraded state ends with where to check: [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/) or 175.

## Where this already holds

- Pass and tunnel pages: a status older than 35 minutes opens with "Sist kjent status …, var åpen" (`answerText` and `ANSWER_STALE_MS` in `web/src/content/answer.ts`) and gets the `stale` line in `web/src/content/roads.ts`.
- A pass or tunnel page where a part is missing is never cached, so one slow answer isn't served to everyone (`failedParts` in `web/src/lib/road-page.ts`). With no earlier copy of a part, the page waits for it, up to 15 seconds. The last good crossing windows and road limits stand in, with when they were fetched, and windows only while the pass still has the status they were ranked with.
- A fresh function instance answers from a saved snapshot at most 20 minutes old, with the data's own times (`agent/lib/saved-snapshot.ts`).
- When the history log can't be read, road pages answer 503 with `web/src/pages/503.astro`, not 404 (#95).
- Live reads on pages have a timeout (`callTool` in `web/src/lib/live.ts`); the page does without them rather than wait.
- Route pages group passes as open, warning, trouble and unknown, and say which are unknown (`web/src/content/routes.ts`).
- Climb data (`agent/lib/profile.ts`): a stored copy is kept until a new measurement replaces it; a failed Blob read or an NVDB timeout answers `profileGap: "unavailable"` and is remembered for ten minutes, so a busy page doesn't wait on NVDB again on every view; a pass NVDB has no line for isn't measured live again until the weekly retry.

## Worked example: the tunnel outage, Dec 29 to 30, 2026

**What happened.** The Mac mini that reads vegvesen.no's tunnel list stopped at 17:42 UTC on Dec 29 and came back about 18:19 UTC on Dec 30. After 6 hours the tunnel list counted as too old and was dropped.

**What broke.**
- `tunnel_status` threw "Tunnel status isn't available right now". One app called it 1,204 times between 05:00 and 09:00 UTC on Dec 30, and every call failed (Sentry VEGMCP-12).
- `trip_check` left tunnels out of its answer without a word. A driver checking E16 would have seen passes and messages and no tunnels, which reads as "nothing in the tunnels".

**What was missing.** A stale and failed state. We still had a day-old list of names and Statens vegvesen's DATEX traffic messages, which name planned closures.

**The fix (#110).** When the list is more than 6 hours old:
- A tunnel that a DATEX message closes now shows as closed, with Statens vegvesen's Norwegian text unchanged.
- Every other tunnel shows as unknown, never open, with the last status we saw marked as old (`lastListed`).
- The answer says when the list was last read and what is covered (`staleNote`), and sets `stale`, `statusUnknown` and `coverage: "datex_closures_only"` for apps that poll.
- `trip_check` lists the tunnels as unknown, with `tunnelsStatusUnknown` and `tunnelsNote`.
- `test/tunnel-stale.test.ts` covers a fresh list, a 3-hour-old one and a 20-hour-old one.

**Still not covered.** With no tunnel list at all, or DATEX down too, `tunnel_status` still errors. Ask before you change that.

**The lesson for new work.** Before you ship anything that reads a source, write down what the page or answer shows when that source is an hour old, a day old, gone, and empty. Add a test for the day-old case.
