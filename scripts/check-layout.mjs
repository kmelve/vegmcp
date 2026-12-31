// Layout check for phones and tablets: opens each kind of page at 360, 390 and 768 px wide
// and fails if anything, or any text, pokes out past the side of the screen, if a header link or the pilot
// badge breaks onto a second line, if the header's two halves land on separate rows, or if a
// header link is shorter than a 44 px tap target. Then it opens the pages with a hero scene from a
// phone up to 3440 px wide and fails if the scene cuts the far peaks off or the landscape stops
// short of either side. Last it checks the depth order of every kind of road scene (the dev page
// /dev/scenes and the pages with a scene): the layers come in the order web/src/lib/scene-layers.ts
// gives, and every vehicle sits in the layer of its lane, so the far lane never covers the near one
// and no car drives in front of the near posts, the snow bank or the barrier. Last of all it
// measures the road number signs: the number in the middle, the band the same on every side.
//
//   BASE_URL=http://localhost:4321 node scripts/check-layout.mjs
//
// In CI it runs against `astro dev` with VEGMCP_WEB_FIXTURES=1, so the pass and tunnel pages
// have made-up rows to show (web/src/lib/roads.ts). Their messages include a long bare address
// and long compound words, as real Vegvesen messages do, so the front page board and the pass
// and tunnel pages are checked with them. Needs Playwright's Chromium, and Firefox for the signs:
// `npx playwright install chromium firefox`.
import { chromium, firefox } from "playwright";

const BASE = (process.env.BASE_URL ?? "http://localhost:4321").replace(/\/$/, "");
const WIDTHS = process.env.REVIEW_WIDTHS ? process.env.REVIEW_WIDTHS.split(",").map(Number) : [360, 390, 768]; // REVIEW BRANCH ONLY: env override
const PAGES = [
  "/", "/en/",
  "/om/", "/en/about/",
  "/personvern/", "/en/privacy/",
  "/vilkar/", "/en/terms/",
  "/fjell/", "/en/pass/",
  "/fjell/kvalsund-bru-hammerfest", "/en/pass/kvalsund-bru-hammerfest",
  "/fjell/hemsedalsfjellet", "/en/pass/hemsedalsfjellet", "/en/pass/sognefjellet", "/fjell/haukelifjell", "/fjell/valdresflye",
  // Route pages (layouts/Route.astro), Norwegian and English only.
  "/rute/oslo-bergen", "/en/route/oslo-bergen", "/rute/oslo-trondheim", "/en/route/oslo-haugesund", "/rute/bergen-sogndal", "/en/route/bergen-sogndal",
  "/tunnel/", "/en/tunnel/",
  "/tunnel/oslofjordtunnelen", "/en/tunnel/laerdalstunnelen",
  "/lastebil/", "/en/trucks/", "/pl/ciezarowki/", "/lt/sunkvezimiai/",
  // The winter driving guide (layouts/Winter.astro).
  "/vinterkjoring/", "/en/winter-driving/", "/pl/jazda-zima/", "/lt/vairavimas-ziema/",
  "/pl/", "/lt/", "/pl/o-projekcie/", "/lt/apie/", "/pl/prywatnosc/", "/lt/privatumas/", "/pl/warunki/", "/lt/salygos/",
  "/pl/przelecze/", "/lt/perejos/", "/pl/przelecze/haukelifjell", "/lt/perejos/haukelifjell",
  "/pl/tunele/", "/lt/tuneliai/oslofjordtunnelen",
  "/dev/stats",
  // The 404 page (web/src/pages/404.astro), in Norwegian and in English, and for a pass that doesn't exist.
  "/finnes-ikke/", "/en/nowhere/", "/fjell/finnes-ikke",
  // The 503 page (web/src/pages/503.astro) that a pass or tunnel page shows when the history log can't be read.
  "/503",
];
// Pages that must answer 404 (and still lay out like any other page).
const NOT_FOUND = new Set(["/finnes-ikke/", "/en/nowhere/", "/fjell/finnes-ikke"]);
const expected = (path) => (NOT_FOUND.has(path) ? 404 : path === "/503" ? 503 : 200);
const TAP = 44;
// Desktop widths: every page still fits, and every heading starts on the header's left edge, so no
// section sits centred or indented on its own while the rest of the page lines up (it used to:
// the questions on the front page and the text on the about pages were centred at 1920 px).
const DESK = process.env.REVIEW_DESK ? process.env.REVIEW_DESK.split(",").map(Number) : [1280, 1920, 2560];
// With SCENE_SHOTS set, a picture of each of these whole pages is saved at every DESK width too.
const DESK_SHOTS = ["/", "/om/", "/fjell/", "/fjell/haukelifjell", "/tunnel/oslofjordtunnelen", "/lastebil/", "/pl/"];
// Wide screens: the hero scene must show the whole far range, peaks included, and the landscape
// and the road must reach both sides of the screen (web/src/lib/scene-wide.ts, scene-road.ts). Above 1320 px it used to scale
// up and cut the peaks off, so only the valleys showed.
const WIDE = [360, 1440, 1800, 2560, 3440];
const SCENE_PAGES = ["/", "/fjell/haukelifjell", "/en/pass/sognefjellet", "/tunnel/oslofjordtunnelen"];
const PEAK_Y = 60; // the highest far peak, in the scene's own units
const LAND = [-2640, 2640]; // how far the mirrored landscape reaches
// The depth order, back to front, as web/src/lib/scene-layers.ts has it (test/scene-layers.test.ts
// keeps the two lists the same).
const LAYERS = ["far-side", "lane-far", "lane-near", "verge", "near-side", "foreground"];
const LAYER_OF = { far: "lane-far", near: "lane-near", verge: "verge" };
// How many wheels each kind of vehicle shows (web/src/lib/vehicles.ts; test/scene-layers.test.ts
// keeps the two the same). A lorry drawn whole shows its tractor's and its trailer's.
const WHEELS = {"car":2,"plow":2,"lorry":3,"road-train":3,"semi-trailer":3,"road-train-rear":5};
const LAYER_PAGES = ["/dev/scenes", ...SCENE_PAGES, "/finnes-ikke/"];
// With SCENE_SHOTS set to a folder, the check also saves a picture of the hero scene on these pages
// at every WIDE width (the workflow keeps them for a week), so a change to the scenes can be seen
// at 360 px and at 3440 px without a browser of one's own. Each is held at 9 s, as reduced motion has it.
const SHOTS = process.env.SCENE_SHOTS;
const SHOT_PAGES = [...SCENE_PAGES, ...["pass flowing drive", "tunnel flowing drive", "pass periodic none", "tunnel convoy drive", "pass stopped queue"].map((n) => `/dev/scenes?only=${encodeURIComponent(n)}`)];

// Road number signs (.sign): the number must sit in the middle of the sign and the white band (the
// black one on a fylkesveg sign) must be the same on all four sides. They used to sit a little high,
// with a thicker band at the bottom. Checked on these pages, on a phone and a desktop, at twice the
// pixels so half a pixel shows, in Chromium and in Firefox, so the @supports fallback for a browser
// without text-box is measured as a real browser draws it, not as Chromium imitates it.
const SIGN_PAGES = ["/", "/fjell/", "/tunnel/", "/fjell/haukelifjell", "/en/pass/sognefjellet", "/pl/przelecze/haukelifjell", "/lt/tuneliai/oslofjordtunnelen"];
const SIGN_WIDTHS = [390, 1920];
// Allowed difference between the space above and below the number, in device pixels: one for the
// baseline, which the browser puts on a whole pixel, half a pixel at each antialiased edge of the
// number, and the overshoot of round figures like 3, 5 and 6 below the baseline (about 1.2% of the
// font size, so 3% covers it twice over at any size).
const signSlack = (fontPx, dpr) => 2 + 0.03 * fontPx * dpr;

// Runs in the page with a picture of the viewport (a data URL at the page's device pixel ratio),
// the sign's field and number colours, and where its border box's top and bottom and its content
// box's sides fall in that picture (device pixels, from the layout). Finds how thick the band is
// drawn at the top and the bottom, then the first and last rows with the number in them, and returns
// those in device pixels.
async function measureSign([url, { field, ink, outerTop, outerBottom, band, left, right }]) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const w = img.width, h = img.height;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, w, h).data;
  const d = (i, k) => (px[i] - k[0]) ** 2 + (px[i + 1] - k[1]) ** 2 + (px[i + 2] - k[2]) ** 2;
  const isInk = (x, y) => { const i = (y * w + x) * 4; return d(i, ink) < d(i, field); };
  const x0 = Math.ceil(left), x1 = Math.floor(right);
  const inkIn = (y) => { let n = 0; for (let x = x0; x < x1; x++) if (isInk(x, y)) n++; return n; };
  // The band has the number's colour and runs right across the content box, so a row that is
  // (nearly) all number colour is band, or page background outside the rim. Group those rows into
  // runs and take, at each end, the run nearest to where the layout puts the band: the rim keeps
  // the page background at least a pixel away, and a browser may draw the box a pixel or two off
  // its layout position.
  const full = (y) => y >= 0 && y < h && inkIn(y) >= 0.9 * (x1 - x0);
  const runs = [];
  for (let y = Math.floor(outerTop) - 8; y <= Math.ceil(outerBottom) + 8; y++) {
    if (!full(y)) continue;
    const last = runs[runs.length - 1];
    if (last && last.end === y) last.end = y + 1; else runs.push({ start: y, end: y + 1 });
  }
  const nearest = (at) => runs.reduce((best, r) => (!best || Math.abs((r.start + r.end) / 2 - at) < Math.abs((best.start + best.end) / 2 - at) ? r : best), null);
  const upper = nearest(outerTop + band / 2), lower = nearest(outerBottom - band / 2);
  if (!upper || !lower || upper === lower) return { found: false, sketch: `no band found, runs ${runs.map((r) => `${r.start}-${r.end - 1}`).join(" ")}` };
  const top = upper.end, bottom = lower.start, bandTop = upper.end - upper.start, bandBottom = lower.end - lower.start;
  let first = -1, last = -1;
  const rows = [];
  for (let yy = top; yy < bottom; yy++) {
    const k = inkIn(yy);
    rows.push(k);
    if (k) { if (first < 0) first = yy; last = yy; }
  }
  return {
    above: first - top, below: bottom - last - 1, bandTop, bandBottom, found: first >= 0,
    sketch: `band ${bandTop} rows at the top and ${bandBottom} at the bottom, field rows ${top}-${bottom - 1}, number ${first}-${last}, number pixels per row ${rows.join(" ")}`,
  };
}

// Runs in the page. Lists every visible h1 and h2 whose left edge is off the header's by more than 2 px.
function inspectAlign() {
  const top = document.querySelector(".top");
  if (!top) return ["no header (.top) on the page"];
  const left = top.getBoundingClientRect().left;
  const problems = [];
  for (const h of document.querySelectorAll("h1, h2")) {
    if (h.closest(".top")) continue;
    // The footer's site map sets its groups in columns on purpose; only its first column is on the edge.
    if (h.closest(".site-map")) continue;
    const r = h.getBoundingClientRect();
    if (!r.width || getComputedStyle(h).visibility === "hidden") continue;
    if (Math.abs(r.left - left) > 2) problems.push(`the heading "${h.textContent.trim().slice(0, 40)}" starts at ${Math.round(r.left)} px, not on the header's edge at ${Math.round(left)} px`);
  }
  return problems;
}

// Runs in the page. Returns how many vehicles it checked and a list of problems in plain words.
function inspectLayers([layers, layerOf, wheels]) {
  const problems = [];
  let vehicles = 0;
  for (const svg of document.querySelectorAll("svg.scene")) {
    const where = svg.closest("[data-scene]")?.getAttribute("data-scene") ?? "the scene";
    const order = [...svg.querySelectorAll("[data-layer]")].map((g) => g.getAttribute("data-layer"));
    if (order.join() !== layers.join()) problems.push(`${where}: the layers are ${order.join(", ") || "missing"}, not ${layers.join(", ")}`);
    for (const g of svg.querySelectorAll("[data-layer]")) if (g.parentElement?.closest("[data-layer]")) problems.push(`${where}: layer ${g.getAttribute("data-layer")} sits inside another layer`);
    for (const v of svg.querySelectorAll("[data-vehicle]")) {
      vehicles++;
      const kind = v.getAttribute("data-vehicle"), lane = v.getAttribute("data-lane");
      const want = layerOf[lane];
      const got = v.closest("[data-layer]")?.getAttribute("data-layer");
      const n = v.querySelectorAll(".wheel").length;
      const whole = v.querySelector(".lorry") && !v.querySelector("animateMotion");
      const expect = (wheels[kind] ?? 0) + (whole ? wheels["semi-trailer"] : 0);
      if (n !== expect) problems.push(`${where}: a ${kind} shows ${n} wheels, not ${expect}`);
      // A vehicle that drives turns its wheels; one that stands still holds them still.
      const moving = !!v.querySelector(":scope > animateMotion");
      const turning = [...v.querySelectorAll(".wheel")].filter((w) => w.querySelector("animateTransform")).length;
      if (moving && turning !== n) problems.push(`${where}: a driving ${kind} turns ${turning} of its ${n} wheels`);
      if (!moving && turning) problems.push(`${where}: a ${kind} that stands still turns its wheels`);
      if (!want) problems.push(`${where}: a ${kind} has no lane (data-lane="${lane}")`);
      else if (got !== want) problems.push(`${where}: a ${kind} in the ${lane} lane is drawn in ${got ?? "no layer"}, not ${want}`);
    }
  }
  return { vehicles, problems };
}

// Runs in the page. Returns a list of problems in plain words.
function inspectScene([peakY, land]) {
  const problems = [];
  for (const svg of document.querySelectorAll("svg.scene")) {
    const box = svg.getBoundingClientRect();
    const m = svg.getScreenCTM();
    if (!m || box.width === 0) continue;
    const at = (x, y) => new DOMPoint(x, y).matrixTransform(m);
    const top = at(0, peakY).y;
    if (top < box.top - 0.5) problems.push(`the scene cuts the far peaks off: they start ${Math.round(box.top - top)} px above it`);
    if (at(land[0], 0).x > box.left + 0.5) problems.push("the landscape stops short of the scene's left side");
    if (at(land[1], 0).x < box.right - 0.5) problems.push("the landscape stops short of the scene's right side");
    // The road runs from one side of the screen to the other; it used to start halfway across.
    const road = svg.querySelector("[data-road]");
    if (!road) problems.push("the scene has no road marked data-road");
    else {
      const len = road.getTotalLength();
      const a = road.getPointAtLength(0), b = road.getPointAtLength(len);
      if (at(a.x, a.y).x > box.left + 0.5) problems.push(`the road starts ${Math.round(at(a.x, a.y).x - box.left)} px in from the scene's left side`);
      if (at(b.x, b.y).x < box.right - 0.5) problems.push(`the road stops ${Math.round(box.right - at(b.x, b.y).x)} px short of the scene's right side`);
    }
  }
  return problems;
}

// Runs in the page. Returns a list of problems in plain words.
function inspect(tap) {
  const problems = [];
  const vw = document.documentElement.clientWidth;
  const name = (el) => {
    const cls = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/).join(".") : "";
    const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
    return `<${el.tagName.toLowerCase()}${cls}>${text ? ` "${text}"` : ""}`;
  };
  const clipped = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o !== "visible") return true;
    }
    return false;
  };
  const lines = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const tops = new Set();
    for (const r of range.getClientRects()) if (r.width > 0 && r.height > 0) tops.add(Math.round(r.top + r.height / 2));
    // Rects on one line can differ by a few pixels; count clusters more than 6 px apart.
    const sorted = [...tops].sort((a, b) => a - b);
    return sorted.filter((t, i) => i === 0 || t - sorted[i - 1] > 6).length;
  };

  // 1. Nothing wider than the screen, unless a parent clips or scrolls it on purpose.
  const seen = new Set();
  for (const el of document.body.querySelectorAll("*")) {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || s.position === "fixed") continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.right > vw + 1 || r.left < -1) {
      if (clipped(el)) continue;
      // Report the outermost element only; its children overflow with it.
      let p = el.parentElement, parentReported = false;
      for (; p; p = p.parentElement) if (seen.has(p)) { parentReported = true; break; }
      seen.add(el);
      if (!parentReported) problems.push(`${name(el)} reaches past the screen (${Math.round(r.left)}..${Math.round(r.right)} of ${vw} px)`);
    }
  }

  // 1b. No text runs past the screen. A long address or word can overflow its box while the box
  // itself stays inside the screen, so check 1 alone misses it; phones then scroll sideways.
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const textReported = new Set();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const host = node.parentElement;
    if (!host || !node.textContent.trim() || textReported.has(host) || seen.has(host)) continue;
    const s = getComputedStyle(host);
    if (s.display === "none" || s.visibility === "hidden" || s.position === "fixed" || s.overflowX !== "visible" || clipped(host)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
        textReported.add(host);
        problems.push(`text in ${name(host)} runs past the screen (${Math.round(r.left)}..${Math.round(r.right)} of ${vw} px)`);
        break;
      }
    }
  }

  // 2. The header stays on one line.
  const top = document.querySelector(".top");
  if (!top) problems.push("no header (.top) on the page");
  else {
    for (const el of top.querySelectorAll("a, .pill")) {
      if (getComputedStyle(el).display === "none") continue;
      const n = lines(el);
      if (n > 1) problems.push(`${name(el)} in the header wraps onto ${n} lines`);
    }
    const kids = [...top.children].filter((k) => getComputedStyle(k).display !== "none");
    const rects = kids.map((k) => k.getBoundingClientRect());
    for (let i = 1; i < rects.length; i++) {
      if (rects[i].top >= rects[i - 1].bottom) problems.push(`the header breaks into rows: ${name(kids[i])} sits under ${name(kids[i - 1])}`);
    }
    // 3. Header links are big enough to tap.
    for (const a of top.querySelectorAll("a")) {
      const h = a.getBoundingClientRect().height;
      if (h > 0 && h < tap - 0.5) problems.push(`${name(a)} is ${Math.round(h)} px tall, under the ${tap} px tap target`);
    }
  }
  // 4. Every page has the site map in its footer, and its links are big enough to tap.
  // (The dev pages have no footer.)
  const map = document.querySelector("footer .site-map");
  if (document.querySelector("footer") && !map) problems.push("no site map (.site-map) in the footer");
  if (map) for (const a of map.querySelectorAll("a")) {
    const h = a.getBoundingClientRect().height;
    if (h > 0 && h < tap - 0.5) problems.push(`${name(a)} in the site map is ${Math.round(h)} px tall, under the ${tap} px tap target`);
  }
  return problems;
}

const browser = await chromium.launch();
let failures = 0;
try {
  for (const width of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: "reduce" });
    // Check the board and the lists as a visitor with an area and favourites sees them: stars
    // filled and a distance on each row (web/src/scripts/near.ts).
    await page.addInitScript(() => {
      localStorage.setItem("vegmcp.area", JSON.stringify({ id: "bergen" }));
      localStorage.setItem("vegmcp.stars", JSON.stringify(["pass:kvalsund-bru-hammerfest", "tunnel:oslofjordtunnelen"]));
    });
    // REVIEW BRANCH ONLY: add every pass and tunnel page the lists link to, in all four languages.
    let pages = PAGES;
    if (process.env.REVIEW_ONLY) {
      const extra = new Set();
      for (const list of ["/fjell/", "/tunnel/", "/en/pass/", "/pl/przelecze/", "/lt/perejos/", "/pl/tunele/", "/lt/tuneliai/", "/en/tunnel/"]) {
        await page.goto(BASE + list, { waitUntil: "load", timeout: 60_000 });
        for (const h of await page.$$eval("main a[href]", (as) => as.map((a) => a.getAttribute("href")))) if (/^\/(fjell|tunnel|en\/pass|en\/tunnel|pl\/przelecze|pl\/tunele|lt\/perejos|lt\/tuneliai)\/[a-z0-9-]+$/.test(h)) extra.add(h);
      }
      pages = [...new Set([...PAGES, ...extra])];
    }
    for (const path of pages) {
      const res = await page.goto(BASE + path, { waitUntil: "load", timeout: 60_000 });
      const status = res?.status() ?? 0;
      if (process.env.REVIEW_ONLY && SHOTS) {
        const { mkdirSync, writeFileSync } = await import("node:fs");
        mkdirSync(SHOTS, { recursive: true });
        const slug = path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home";
        await page.waitForTimeout(300);
        if (width === WIDTHS[0]) writeFileSync(`${SHOTS}/text-${slug}.txt`, `HTTP ${status}\n` + (await page.evaluate(() => document.querySelector("main")?.innerText ?? document.body.innerText)));
        if (width !== 360) await page.screenshot({ path: `${SHOTS}/w${width}-${slug}.jpg`, type: "jpeg", quality: 55, fullPage: true });
        if (status !== expected(path)) console.log(`· ${width}px ${path}: HTTP ${status}`);
      }
      if (status !== expected(path) && !process.env.REVIEW_ONLY) {
        failures++;
        console.log(`✗ ${width}px ${path}: HTTP ${status}`);
        continue;
      }
      await page.evaluate(() => document.fonts.ready);
      // The rows are sorted and get their distances once the browser has the places.
      await page.waitForFunction(() => [...document.querySelectorAll("ul[data-near-list]")].every((l) => l.dataset.near === "ready"), null, { timeout: 5000 }).catch(() => {});
      const problems = await page.evaluate(inspect, TAP);
      if (problems.length) {
        failures += problems.length;
        console.log(`✗ ${width}px ${path}`);
        for (const p of problems) console.log(`    ${p}`);
      } else {
        console.log(`✓ ${width}px ${path}`);
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}
const desk = await chromium.launch();
try {
  for (const width of DESK) {
    const page = await desk.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    for (const path of PAGES) {
      const res = await page.goto(BASE + path, { waitUntil: "load", timeout: 60_000 });
      if (!res || res.status() !== expected(path)) {
        failures++;
        console.log(`✗ ${width}px ${path}: HTTP ${res?.status()}`);
        continue;
      }
      await page.evaluate(() => document.fonts.ready);
      if (SHOTS && DESK_SHOTS.includes(path)) {
        const { mkdirSync } = await import("node:fs");
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/page-${width}-${path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home"}.png`, fullPage: true });
      }
      const problems = [...(await page.evaluate(inspect, TAP)), ...(await page.evaluate(inspectAlign))];
      if (problems.length) {
        failures += problems.length;
        console.log(`✗ ${width}px ${path}`);
        for (const p of problems) console.log(`    ${p}`);
      } else {
        console.log(`✓ ${width}px ${path}`);
      }
    }
    await page.close();
  }
} finally {
  await desk.close();
}
if (process.env.REVIEW_ONLY) { console.log(`REVIEW: ${failures} layout problems`); process.exit(0); }
const wide = await chromium.launch();
try {
  for (const width of WIDE) {
    const page = await wide.newPage({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    for (const path of SHOTS ? SHOT_PAGES : SCENE_PAGES) {
      await page.goto(BASE + path, { waitUntil: "load", timeout: 60_000 });
      if (SHOTS) {
        const { mkdirSync } = await import("node:fs");
        mkdirSync(SHOTS, { recursive: true });
        const name = `${width}-${path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home"}.png`;
        await page.locator("svg.scene").first().screenshot({ path: `${SHOTS}/${name}` }).catch((e) => console.log(`  (no picture of ${path}: ${e.message})`));
      }
      const problems = await page.evaluate(inspectScene, [PEAK_Y, LAND]);
      if (problems.length) {
        failures += problems.length;
        console.log(`✗ ${width}px ${path} (scene)`);
        for (const p of problems) console.log(`    ${p}`);
      } else {
        console.log(`✓ ${width}px ${path} (scene)`);
      }
    }
    await page.close();
  }
} finally {
  await wide.close();
}
const depth = await chromium.launch();
try {
  const page = await depth.newPage({ viewport: { width: 390, height: 800 }, reducedMotion: "reduce" });
  for (const path of LAYER_PAGES) {
    const res = await page.goto(BASE + path, { waitUntil: "load", timeout: 60_000 });
    if (!res || res.status() !== expected(path)) {
      failures++;
      console.log(`✗ ${path} (layers): HTTP ${res?.status()}`);
      continue;
    }
    const { vehicles, problems } = await page.evaluate(inspectLayers, [LAYERS, LAYER_OF, WHEELS]);
    if (path === "/dev/scenes" && vehicles === 0) problems.push("no vehicles to check");
    if (problems.length) {
      failures += problems.length;
      console.log(`✗ ${path} (layers)`);
      for (const p of problems) console.log(`    ${p}`);
    } else {
      console.log(`✓ ${path} (layers, ${vehicles} vehicles)`);
    }
  }
  await page.close();
} finally {
  await depth.close();
}
for (const [engine, type] of [["Chromium", chromium], ["Firefox", firefox]]) {
const signs = await type.launch();
try {
  for (const width of SIGN_WIDTHS) {
    const page = await signs.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
    for (const path of SIGN_PAGES) {
      {
        const res = await page.goto(BASE + path, { waitUntil: "load", timeout: 60_000 });
        if (!res || res.status() !== 200) {
          failures++;
          console.log(`✗ ${width}px ${path} (signs, ${engine}): HTTP ${res?.status()}`);
          continue;
        }
        await page.evaluate(() => document.fonts.ready);
        // The padding is worked out for Overpass, so a pass in another font means nothing.
        if (!(await page.evaluate(() => document.fonts.check("800 13px Overpass")))) {
          failures++;
          console.log(`✗ ${width}px ${path} (signs, ${engine}): Overpass did not load`);
          continue;
        }
        const problems = [];
        const list = page.locator(".sign:visible");
        const count = Math.min(await list.count(), 8);
        if (!count) problems.push("no road number signs on the page");
        for (let i = 0; i < count; i++) {
          const el = list.nth(i);
          await el.evaluate((e) => e.scrollIntoView({ block: "center", inline: "nearest" }));
          // Wait until the sign stops moving (a scroll still settling, or a late layout shift),
          // so the picture and the layout agree on where it is.
          await el.evaluate(async (e) => {
            const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
            let last = "";
            for (let n = 0; n < 30; n++) {
              await frame();
              const r = e.getBoundingClientRect();
              const now = `${r.left},${r.top},${r.width},${r.height}`;
              if (now === last) return;
              last = now;
            }
          });
          const info = await el.evaluate((e) => {
            const cs = getComputedStyle(e);
            const rgb = (v) => (v.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
            const r = e.getBoundingClientRect();
            const px = (v) => parseFloat(v);
            return {
              text: e.textContent.trim(), field: rgb(cs.backgroundColor), ink: rgb(cs.color), bandColour: rgb(cs.borderTopColor),
              band: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].map(px),
              pad: [px(cs.paddingTop), px(cs.paddingBottom)], padX: [px(cs.paddingLeft), px(cs.paddingRight)], trim: CSS.supports("text-box: trim-both cap alphabetic") && cs.textBoxTrim !== "none",
              radius: px(cs.borderTopLeftRadius), size: px(cs.fontSize), rect: { x: r.left, y: r.top, w: r.width, h: r.height },
            };
          });
          const where = `the ${info.text} sign${info.trim ? "" : " (without text-box)"}`;
          const [bt, br, bb, bl] = info.band;
          if (Math.max(...info.band) - Math.min(...info.band) > 0.01 || info.band.some((v) => Math.abs(v - Math.round(v)) > 0.01))
            problems.push(`${where}: its band is ${info.band.join("/")} px (top/right/bottom/left), not the same whole pixels all round`);
          if (info.trim && Math.abs(info.pad[0] - info.pad[1]) > 0.01)
            problems.push(`${where}: ${info.pad[0]} px padding above and ${info.pad[1]} px below`);
          // A picture of the whole viewport, so its pixels map straight onto the layout's coordinates
          // in every browser (a clipped picture is placed differently by Chromium and Firefox once
          // the page has scrolled).
          const dpr = 2;
          const cx = 0, cy = 0;
          const shot = await page.screenshot({ animations: "disabled" });
          const geo = {
            outerTop: (info.rect.y - cy) * dpr, outerBottom: (info.rect.y + info.rect.h - cy) * dpr, band: bt * dpr,
            left: (info.rect.x + bl + info.padX[0] - cx) * dpr, right: (info.rect.x + info.rect.w - br - info.padX[1] - cx) * dpr,
          };
          const after = await el.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top }; });
          if (Math.abs(after.x - info.rect.x) > 0.01 || Math.abs(after.y - info.rect.y) > 0.01) {
            problems.push(`${where}: it moved while its picture was taken (${info.rect.y} to ${after.y}), so it could not be measured`);
            continue;
          }
          const m = await page.evaluate(measureSign, ["data:image/png;base64," + shot.toString("base64"), { field: info.field, ink: info.ink, ...geo }]);
          if (!m.found) { problems.push(`${where}: no band or no number found in its picture (${m.sketch})`); continue; }
          if (Math.abs(m.bandTop - m.bandBottom) > 1)
            problems.push(`${where}: its band is drawn ${m.bandTop} device px thick at the top and ${m.bandBottom} at the bottom (${m.sketch})`);
          if (Math.abs(m.above - m.below) > signSlack(info.size, dpr))
            problems.push(`${where}: ${m.above} device px above the number and ${m.below} below, so it is not in the middle (${m.sketch})`);
        }
        if (problems.length) {
          failures += problems.length;
          console.log(`✗ ${width}px ${path} (signs, ${engine})`);
          for (const p of problems) console.log(`    ${p}`);
        } else {
          console.log(`✓ ${width}px ${path} (signs, ${engine}, ${count})`);
        }
      }
    }
    await page.close();
  }
} finally {
  await signs.close();
}
}
if (failures) {
  console.log(`\n${failures} layout problem${failures === 1 ? "" : "s"}. The rules are in .claude/skills/product-design/references/decisions.md.`);
  process.exit(1);
}
console.log("\nAll pages fit at " + [...WIDTHS, ...DESK].join(", ") + " px with their headings on the header's edge from " + DESK[0] + " px, the scenes show their peaks at " + WIDE.join(", ") + " px, every vehicle drives in its own layer, and every road number sits in the middle of its sign.");
