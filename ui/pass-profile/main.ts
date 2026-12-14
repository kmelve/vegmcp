// MCP Apps view for pass_profile: the climb and bends section from the pass pages on vegmcp.no
// (an altitude profile with the steepest stretch from each side, the climb in words, and the road
// seen from above with its hairpins), drawn in the chat by hosts that support MCP Apps.
// Built into agent/lib/ui/pass-profile-html.ts by scripts/build-ui.mjs.
import { App } from "@modelcontextprotocol/ext-apps/app-with-deps";
import type { PassProfile } from "../../agent/lib/profile";
import { plan, sparkline, PROFILE_H, PROFILE_W, SHAPE_SIZE } from "../../agent/lib/profile-draw";
import { passClimb } from "../../web/src/content/climb";
import { PAGE_PATH, type Lang } from "../../web/src/content/langs";
import { slugify } from "../../web/src/lib/slug";

interface Brief { id: string; name: string; road: string; steepestPct: number; hairpins: number }
interface Result {
  pass?: { id: string; name: string; road: string };
  profile?: PassProfile;
  profileUnavailable?: string;
  gentler?: Brief;
}

const SITE = "https://vegmcp.no";
const OPEN: Record<Lang, string> = { nb: "Se fjellovergangen på vegmcp.no", en: "See the pass on vegmcp.no", pl: "Zobacz przełęcz na vegmcp.no", lt: "Žiūrėti perėją vegmcp.no" };

const app = new App({ name: "vegmcp pass profile", version: "0.1.0" }, {}, { autoResize: true });
const view = document.getElementById("view")!;
let lang: Lang = "nb";
let last: Result | undefined;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const km = (n: number) => (lang === "en" ? String(n) : String(n).replace(".", ","));
const pageOf = (name: string) => `${SITE}${PAGE_PATH[lang].pass}${slugify(name)}`;

/** Markdown links ([text](https://…)) as buttons that ask the host to open the page. */
function linked(text: string) {
  let out = "";
  let at = 0;
  for (const m of text.matchAll(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g)) {
    out += esc(text.slice(at, m.index)) + `<button type="button" class="link" data-url="${esc(m[2]!)}">${esc(m[1]!)}</button>`;
    at = m.index! + m[0].length;
  }
  return out + esc(text.slice(at));
}

function open(url: string) {
  app.openLink({ url }).catch(() => window.open(url, "_blank", "noopener"));
}

function render(r: Result) {
  last = r;
  const k = passClimb[lang];
  const name = r.pass?.name ?? "";
  const head = `<h1>${esc(k.h)}: ${esc(name)}<span class="road">${esc(r.pass?.road ?? "")}</span></h1>`;
  const p = r.profile;
  if (!p?.elevation?.length || !p.shape?.length) {
    view.innerHTML = `${head}<p class="empty">${esc(r.profileUnavailable ?? "")}</p>`;
    return;
  }
  const spark = sparkline(p);
  const top = plan(p);
  const straightShare = Math.max(8, Math.min(100, Math.round((p.straightKm / p.lengthKm) * 100)));
  const sides = p.sides
    .map((s) => {
      const words = s.climbM < 20 ? k.climb(s.climbM, s.overKm) : `${k.climb(s.climbM, s.overKm)}, ${k.average(s.averagePct)}, ${k.steepest(s.steepestPct, s.steepestAtKm)}.`;
      return `<li><strong>${esc(k.from(k.side[s.from]))}:</strong> ${esc(words)}</li>`;
    })
    .join("");
  view.innerHTML = `${head}
<p class="sub">${esc(k.lead)}</p>
<figure class="profile">
  <div class="ends" aria-hidden="true"><span>${esc(k.side[p.startSide])}</span><span>${esc(k.side[p.endSide])}</span></div>
  <svg viewBox="0 0 ${PROFILE_W} ${PROFILE_H}" role="img" aria-label="${esc(k.profileLabel(name))}" preserveAspectRatio="none">
    <path class="area" d="${spark.area}" />
    <path class="line" d="${spark.line}" vector-effect="non-scaling-stroke" />
    ${spark.steep.map((d) => `<path class="steep" d="${d}" vector-effect="non-scaling-stroke" />`).join("")}
  </svg>
  <div class="axis"><span>${esc(k.top(p.elevation[0]!))}</span><span>${esc(km(p.lengthKm))} km</span><span>${esc(k.top(p.elevation[p.elevation.length - 1]!))}</span></div>
  <figcaption>${esc(k.stretched)}</figcaption>
</figure>
<dl class="facts">
  <div><dt>${esc(k.highest)}</dt><dd>${esc(k.top(p.highestM))}</dd></div>
  <div><dt>${esc(k.lowest)}</dt><dd>${esc(k.top(p.lowestM))}</dd></div>
</dl>
<ul class="sides">${sides}</ul>
<figure class="plan">
  <svg viewBox="0 0 ${SHAPE_SIZE} ${SHAPE_SIZE}" role="img" aria-label="${esc(k.planLabel(name))}">
    <line class="straight" x1="${top.start.x}" y1="${top.start.y}" x2="${top.end.x}" y2="${top.end.y}" />
    <path class="road" d="${top.road}" pathLength="1" />
    ${top.hairpins.map((h) => `<circle class="pin" cx="${h.x}" cy="${h.y}" r="5" />`).join("")}
    <circle class="end" cx="${top.start.x}" cy="${top.start.y}" r="5" />
    <circle class="end" cx="${top.end.x}" cy="${top.end.y}" r="5" />
    <text class="north" x="${SHAPE_SIZE - 10}" y="16" text-anchor="end">↑ ${esc(k.north)}</text>
  </svg>
  <figcaption>
    <p>${esc(k.planCaption(p.lengthKm, p.straightKm, p.windingRatio))}</p>
    <div class="stretch" aria-hidden="true">
      <div><span>${esc(k.straightBar(p.straightKm))}</span><i class="straight-bar" style="width:${straightShare}%"></i></div>
      <div><span>${esc(k.roadBar(p.lengthKm))}</span><i class="road-bar"></i></div>
    </div>
    <p>${esc(k.bends(p.hairpins, p.turnCircles))}</p>
  </figcaption>
</figure>
${r.gentler ? `<p class="more"><button type="button" class="link" data-url="${esc(pageOf(r.gentler.name))}">${esc(k.gentler(r.gentler.name, r.gentler.road, r.gentler.steepestPct, r.gentler.hairpins))}</button></p>` : ""}
<p class="more"><button type="button" class="link" data-url="${esc(pageOf(name))}">${esc(OPEN[lang])}</button></p>
<footer>${linked(k.source)}</footer>`;
}

view.addEventListener("click", (e) => {
  const url = (e.target as HTMLElement).closest<HTMLElement>("[data-url]")?.dataset.url;
  if (url) open(url);
});

function applyContext() {
  const ctx = app.getHostContext();
  const loc = (ctx?.locale ?? navigator.language ?? "nb").toLowerCase();
  lang = /^(nb|nn|no)/.test(loc) ? "nb" : loc.startsWith("pl") ? "pl" : loc.startsWith("lt") ? "lt" : "en";
  document.documentElement.lang = lang;
  document.documentElement.dataset.theme = ctx?.theme === "dark" ? "dark" : "light";
  if (last) render(last);
}

app.ontoolresult = (result) => {
  const sc = result.structuredContent as Result | undefined;
  if (sc) render(sc);
};
app.onhostcontextchanged = () => applyContext();

if (location.hash === "#demo") {
  const m = /lang=(nb|en|pl|lt)/.exec(location.search);
  if (m) lang = m[1] as Lang;
  import("./demo").then((d) => render(d.DEMO as unknown as Result));
} else {
  app.connect().then(applyContext, (e) => console.error("vegmcp view could not connect", e));
}
