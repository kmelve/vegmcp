// One diagnostic read of the vegvesen.no pass list: what the extractor keeps, what it skips and why.
// Same single page load, user agent and scrolling as the pilot source.
import { EXTRACT, WEB_LIST_URL, WEB_USER_AGENT, settleList } from "../agent/lib/web-source";

const DIAG = `(() => {
  const clean = (t) => (t || '').replace(/\\s+/g, ' ').trim();
  const links = [...document.querySelectorAll('a[href*="/trafikk/fjelloverganger/"]')];
  const skipped = [];
  const ids = new Map();
  for (const a of links) {
    const href = a.getAttribute('href');
    const m = href.match(/fjelloverganger\\/(\\d+)/);
    const h = a.querySelector('h3');
    const ps = [...a.querySelectorAll('p')].map((p) => clean(p.textContent)).filter(Boolean);
    let why = null;
    if (!m) why = 'no numeric id in href';
    else if (!h) why = 'no h3';
    else if (ps.length < 2) why = 'fewer than 2 <p> (' + ps.length + ')';
    if (m) ids.set(m[1], (ids.get(m[1]) || 0) + 1);
    if (why) skipped.push({ why, href, text: clean(a.textContent).slice(0, 140), html: a.innerHTML.replace(/\\s+/g, ' ').slice(0, 300) });
  }
  const body = clean(document.body.innerText);
  const totals = [...body.matchAll(/(\\d{2,4})\\s+(fjelloverganger|fjellovergang|treff|resultater|hendelser)/gi)].map((x) => x[0]);
  const tabs = [...document.querySelectorAll('[role=tab], button[aria-pressed], [aria-selected]')].map((e) => clean(e.textContent) + (e.getAttribute('aria-selected') === 'true' || e.getAttribute('aria-pressed') === 'true' ? ' *' : '')).slice(0, 30);
  return {
    links: links.length, uniqueIds: ids.size, duplicateIds: [...ids].filter(([, n]) => n > 1).length,
    h3Total: document.querySelectorAll('h3').length, skipped, totals, tabs,
  };
})()`;

const pw: any = await import("playwright");
const browser = await pw.chromium.launch({ headless: true });
try {
  const page = await (await browser.newContext({ userAgent: WEB_USER_AGENT, locale: "nb-NO", timezoneId: "Europe/Oslo" })).newPage();
  await page.goto(WEB_LIST_URL, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.waitForSelector('a[href*="/trafikk/fjelloverganger/"] h3', { timeout: 45_000 });
  const settled = await settleList(page);
  const rows = await page.evaluate(EXTRACT);
  const d = await page.evaluate(DIAG);
  console.log(JSON.stringify({ settled, extracted: rows.length, uniqueExtracted: new Set(rows.map((r: any) => r.id)).size, ...d }, null, 2));
} finally {
  await browser.close();
}
