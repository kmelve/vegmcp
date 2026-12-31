# Worst-case data

From Emil Kowalski's `break-ui` skill and its catalogue (MIT, see `../NOTICE.md`), adapted to vegmcp's data. It builds on Knut's overflow decision in `decisions.md`: check with long real-world content, not tidy test strings.

Demo data is picked, usually without anyone noticing, to make a screen look good. Undo that one field at a time.

## Rules

- **Plausible, never random.** Every worst-case value is something Statens vegvesen, NVDB, MET or NOBIL could really send, or the longest value our own code allows. `"aaaa…"` proves nothing.
- **Change the data, not the component.** Worst cases go in through the same place the demo data does: the fixtures in `web/src/lib/roads.ts` and `web/src/lib/profile.ts` (`VEGMCP_WEB_FIXTURES=1`), or a test's mock answer. Never hand-edit markup to cause a break.
- **More than long text.** The breaks that ship are often the empty list, the count of exactly one, the missing field and the stale answer. Cover them too.
- **Report before fixing.** Some breaks are choices (wrap or truncate, what to show for a missing field). List them with a fix each, and fix only what Knut picks.
- **Keep the fixture.** A worst case that found a break stays in the fixtures, as the regression test.

## Values for vegmcp

| Field | Worst realistic value | What it tends to break |
| --- | --- | --- |
| Pass or stretch name | `Vintervollen - Grense Jakobselv`, `Nipetunnelen - Masfjordtunnelen`, `Skibotndalen - Finskegrensa` | One-line rows, the board's name column |
| Short name | `Øse`, `Hatter` | Rows that assumed a long name; a tiny tap target if the name is the link |
| Message text | A bare address such as `https://www.vegvesen.no/trafikkinformasjon/reiseinformasjon/kolonnetider/faste-kolonnetider-finnmark/` | Pushes the page past the screen (the Hemsedalsfjellet bug) |
| Compound words | `Kolonnekjøring`, `Vinterstengt`, `lysregulering`, and long words in the Polish and Lithuanian copy | Labels and badges with no break point |
| Several notes | `Fartsgrense 50 km/t, lysregulering, manuell dirigering.` with a validity period | Rows that grow, stacked notes |
| Road number | `Fv7862`, `Fv4224` | Road number signs and their width |
| Missing fields | No road number, no centre point, no points along the pass (no climb), no weather | Empty labels, a dash or a blank line where the field was |
| Counts | 0, exactly 1, about 90 passes, about 40 tunnels | "1 fjelloverganger", empty states, long lists |
| States | Every state in one list: open, caution, convoy, closed at times, closed, winter closed, unknown | Badge widths, colour, sort order |
| Times | A closure across midnight, a date in another year, a time near a clock change | Wrong day, "i morgen" after midnight |
| Data age | Fresh, 40 minutes old, a day old, missing | See `data-states.md` |
| Translations | Polish and Lithuanian copy, often a third longer than Norwegian | Buttons and headings sized to Norwegian |

## Widths and settings

Check at the real container width, then at 320 px and at the widest layout. Also at 200% browser zoom (text grows, boxes don't). `check:layout` covers 360, 390 and 768 px and several desktop widths; 320 px and zoom are manual.

## Wrap, truncate or clamp

Decide per field:
- **Wrap** what people need in full: pass and tunnel names, and Statens vegvesen's message text, which must never be cut (their terms say not to change it).
- **Truncate in the middle** only for long addresses, as `messageParts` already does with its short links.
- **Never truncate** road numbers, times, dates or statuses.

## Where the fixtures stand (Dec 31 2026)

The layout fixtures have a long bare address and long compound words, a pass with an unknown state and no place (Øse), and a pass with a long two-part name whose last read is two days old (Vintervollen - Grense Jakobselv). `VEGMCP_FIXTURE_LIST=empty` or `one` gives the lists with no rows or one row. `check:layout` runs the default list at 320, 360, 390 and 768 px; the empty and one-row lists are covered by unit tests and need a manual run to look at.
