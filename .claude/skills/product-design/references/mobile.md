# Touch and phone behaviour

From Emil Kowalski's `mobile-native` skill (MIT, see `../NOTICE.md`), cut down to what fits vegmcp.no: a website people scroll and read on a phone, often in a car park. Knut's own mobile decisions are in `decisions.md` ("Mobile first" and the rules under it) and win where they differ.

Use capability queries, never user-agent sniffing or screen width, to tell touch from mouse. Touch and mouse can be on the same device (an iPad with a trackpad), so write for both at once.

## Rules

- **Hover only where the device hovers.** Put every `:hover` rule inside `@media (hover: hover) and (pointer: fine)`. Why: a phone fakes hover on the first tap and leaves it on until the next tap elsewhere, so a tapped link stays highlighted. `:focus-visible` stays outside the query, so keyboard focus still shows.
- **A pressed state for anything pressed.** Buttons and links that act like buttons (Kopier, the favourite star, the language menu) get an `:active` style, so a finger sees the press at once. Only where an element has its own `:active` may it set `-webkit-tap-highlight-color: transparent`; without one, the browser's grey flash is the only feedback. Don't set it on `html` as a side effect of fixing one control.
- **No double-tap delay on controls.** `touch-action: manipulation` on buttons and button-like links, so a tap fires at once.
- **Labels on controls aren't selectable; content is.** `user-select: none` (with `-webkit-user-select`) on buttons and chips, so a long press doesn't select the label. Never on `body` or on message text: people copy road numbers, times and Statens vegvesen's messages.
- **No `100vh`.** Use `100svh` for a first screen and `100dvh` for anything that must track the visible area. Why: on a phone `100vh` is the height with the address bar hidden, so it overflows on load.
- **Inputs at 16px or more.** Inputs, selects and textareas use at least 16px text. Why: iOS zooms into a smaller input and doesn't zoom back out. Never fix that with `maximum-scale=1` or `user-scalable=no`: blocking zoom is an accessibility failure.
- **Leave pull-to-refresh on.** vegmcp.no is a document people scroll, and refreshing a pass page is a real use. Use `overscroll-behavior: contain` only on an inner scroller (as `.strip-wrap` does), never `none` on `html` or `body`.
- **Safe areas only for fixed bars.** If a fixed header, bottom bar or toast is added, it needs `viewport-fit=cover` in the viewport tag and `env(safe-area-inset-*, 0px)` padding. Normal page content needs neither.
- **One `theme-color` per colour scheme.** The site has one scheme today, so one value is right. If a dark mode is added, give each scheme its own `theme-color`, matching the colour at the top of the page.
- **Check on a real phone.** Sticky hover, the tap flash, the address bar and input zoom don't show in desktop emulation or in `check:layout`. Say which rules you checked in code and which need a phone.

## Where the site stands (checked Dec 31 2026, at 565dbc5)

Holds today: no `vh` units; the area select and the stats password input are 16px or more; no zoom blocking; no fixed bars; pull-to-refresh is on and `.strip-wrap` contains its own scroll; one scheme with one `theme-color`.

Fixed Dec 31 2026: every `:hover` rule in `web/src/styles/site.css` is inside `@media (hover: hover) and (pointer: fine)`, with `:focus-visible` outside it; `.btn`, Kopier, the favourite star and the language menu have an `:active` pressed state; and those controls have `touch-action: manipulation` and `user-select: none`. Still to check on a real phone: the tap flash, sticky hover and the pressed state's feel.