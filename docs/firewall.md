# Firewall rules

vegmcp's Vercel Firewall rules live in the Vercel dashboard (Project → Firewall → Configure),
not in the repo: rate limits can't be set in `vercel.ts` or `vercel.json`, which only take
`challenge` and `deny` routes with no counting. This page records each rule so it can be
checked and set up again. Knut changes the live rules; nothing in the repo changes them.

## Rate limit /mcp (live since Dec 20, 2026)

| Setting | Value |
| --- | --- |
| Name | Rate limit /mcp |
| If | Request Path equals `/mcp` |
| Then | Rate Limit, fixed window, 20 requests per 60 seconds, keyed by IP |
| When exceeded | Too Many Requests (429) |

Assistants in Claude, ChatGPT and Cursor stay well under this. On Dec 21 it had refused about
62,000 of 89,000 requests from a script on rotating AWS addresses, and no assistant's.

## Rate limit road pages (proposed Dec 24, 2026)

Scrapers fetched about 18,000 pass and tunnel pages on Dec 23 and 24. Until the pages ran the
tools in their own function, each of those became up to four `/mcp` calls. They now cost no
`/mcp` calls, and Vercel's edge serves repeat views, but a scraper that walks every page in
every language still starts a function for each one. This rule limits the road pages only.
It leaves `/mcp` to its own rule, and leaves the front page, the about pages and the assets alone.

| Setting | Value |
| --- | --- |
| Name | Rate limit road pages |
| If | Request Path matches expression `^/(fjell\|tunnel\|en/pass\|en/tunnel\|pl/przelecze\|pl/tunele\|lt/perejos\|lt/tuneliai)(/\|$)` |
| Then | Rate Limit, fixed window, 30 requests per 60 seconds, keyed by IP |
| When exceeded | Challenge, for 5 minutes |

Why these numbers: a person reading passes opens a few pages a minute, and the page's own
scripts, styles and pictures come from `/_astro/` and other paths the rule doesn't count. A
challenge, unlike a 429, lets a person who opens many tabs at once through after a short
browser check, while a script without a browser stays stuck.

Search engines can be caught by it too, if one crawls more than 30 road pages a minute from
one address. To see who it would catch first, set "When exceeded" to Log for a day and look
at the rule's traffic in the Firewall tab, then switch it to Challenge.

### Setting it up in the dashboard

1. Open the vegmcp project in Vercel, then Firewall, then Configure.
2. Add a new rule named "Rate limit road pages".
3. Under If, pick Request Path, then "Matches expression", and paste the expression from the table (without the backslashes before each `|`, which are only there for the table).
4. Under Then, pick Rate Limit: fixed window, 60 seconds, 30 requests, keyed by IP, and Challenge when exceeded, for 5 minutes.
5. Save, then Review Changes and Publish.

### Or with the Vercel CLI

```bash
vercel firewall rules add "Rate limit road pages" \
  --condition '{"type":"path","op":"re","value":"^/(fjell|tunnel|en/pass|en/tunnel|pl/przelecze|pl/tunele|lt/perejos|lt/tuneliai)(/|$)"}' \
  --action rate_limit \
  --rate-limit-window 60 \
  --rate-limit-requests 30 \
  --rate-limit-keys ip \
  --rate-limit-action challenge \
  --duration 5m \
  --description "Limit pass and tunnel pages to 30 per minute per IP; /mcp has its own rule"
```

Add `--no-enable` to create it switched off, and `vercel firewall rules enable "Rate limit road pages"` to switch it on.
