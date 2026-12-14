// MCP Apps view: a map of Norwegian mountain passes, shown in the chat by
// hosts that support MCP Apps (Claude, ChatGPT, VS Code and others).
// Built into agent/lib/ui/pass-map-html.ts by scripts/build-ui.mjs.
import { App } from "@modelcontextprotocol/ext-apps/app-with-deps";
import L from "leaflet";

type State = "closed" | "intermittent_closures" | "convoy" | "caution" | "winter_closed" | "open";
interface Pass {
  id?: string;
  name: string;
  road: string;
  state: State;
  summary?: string;
  messages?: (Msg | string)[];
  page?: string;
  lat?: number;
  lon?: number;
  kind?: "tunnel";
}
/** A message as the tools return it: dayNote is set when "i dag" in it is from an earlier day. */
interface Msg {
  text: string;
  updated?: string;
  dayNote?: string;
}
interface Result {
  passes?: Pass[];
  tunnels?: Pass[];
  tunnelsFetchedAt?: string;
  verdict?: string;
  dataFetchedAt?: string;
  at?: string;
  pilot?: string;
}

const COLORS: Record<State, string> = {
  closed: "#d92d20",
  intermittent_closures: "#e8590c",
  convoy: "#f08c00",
  caution: "#f2c200",
  winter_closed: "#7a7f87",
  open: "#2f9e44",
};
const ORDER: State[] = ["closed", "intermittent_closures", "convoy", "caution", "winter_closed", "open"];

const T = {
  nb: {
    title: "Fjelloverganger",
    trip: "Fjelloverganger og tunneler på turen",
    tunnels: "Tunneler",
    tunnel: "tunnel",
    states: { closed: "Stengt", intermittent_closures: "Stengt i perioder", convoy: "Kolonne", caution: "Åpen, med merknad", winter_closed: "Vinterstengt", open: "Åpen" } as Record<State, string>,
    data: "Data fra",
    refresh: "Oppdater",
    showAll: "Vis alle",
    showProblems: "Vis bare avvik",
    noMap: (n: number) => `${n} uten kartposisjon`,
    page: "Se på vegvesen.no",
    none: "Ingen avvik akkurat nå.",
    source: "Kilde: Statens vegvesen. Pilot, kan være opptil 15 minutter bak.",
    day: (d: string) => `Skrevet ${d}, så «i dag» og «i morgen» gjelder den dagen.`,
  },
  en: {
    title: "Mountain passes",
    trip: "Mountain passes and tunnels on your trip",
    tunnels: "Tunnels",
    tunnel: "tunnel",
    states: { closed: "Closed", intermittent_closures: "Closed at times", convoy: "Convoy", caution: "Open, with notes", winter_closed: "Closed for winter", open: "Open" } as Record<State, string>,
    data: "Data from",
    refresh: "Refresh",
    showAll: "Show all",
    showProblems: "Show problems only",
    noMap: (n: number) => `${n} without a map position`,
    page: "Open on vegvesen.no",
    none: "No problems right now.",
    source: "Source: Statens vegvesen. Pilot, can be up to 15 minutes behind. Messages are in Norwegian, as published.",
    day: (d: string) => `Written ${d}, so “i dag” (today) and “i morgen” (tomorrow) mean that day.`,
  },
};

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
let lang: keyof typeof T = "nb";
let t = T.nb;
let showAll = false;
let last: Result | undefined;
let lastTool: { name: string; args: Record<string, unknown> } = { name: "mountain_pass_status", args: {} };

const map = L.map("map", { zoomControl: true, attributionControl: true, scrollWheelZoom: false }).setView([61, 9], 5);
L.tileLayer("https://cache.kartverket.no/v1/wmts/1.0.0/topo/default/webmercator/{z}/{y}/{x}.png", {
  maxZoom: 17,
  attribution: '© <a href="https://www.kartverket.no/" target="_blank" rel="noopener">Kartverket</a> (CC BY 4.0) · Data: Statens vegvesen',
}).addTo(map);
const layer = L.layerGroup().addTo(map);

const app = new App({ name: "vegmcp pass map", version: "0.1.0" }, {}, { autoResize: true });

function msgText(m: Msg | string) {
  return typeof m === "string" ? m : m.text;
}
/** A line under the messages when one says "i dag" or "i morgen" and was written on an earlier day. */
function dayLine(ms: (Msg | string)[] | undefined) {
  const m = ms?.find((x): x is Msg => typeof x !== "string" && !!x.dayNote && !!x.updated);
  if (!m?.updated) return "";
  const d = new Intl.DateTimeFormat(lang === "nb" ? "nb-NO" : "en-GB", { timeZone: "Europe/Oslo", weekday: "long", day: "numeric", month: "long" }).format(new Date(m.updated));
  return `<div class="msg day">${esc(t.day(d))}</div>`;
}
function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
function sortPasses(ps: Pass[]) {
  return [...ps].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.name.localeCompare(b.name, "nb"));
}
function openPage(url?: string) {
  if (!url) return;
  app.openLink({ url }).catch(() => window.open(url, "_blank", "noopener"));
}

function render(r: Result, trip: boolean) {
  last = r;
  const tunnels = (r.tunnels ?? []).map((p) => ({ ...p, kind: "tunnel" as const }));
  const passes = sortPasses([...(r.passes ?? []), ...tunnels]);
  $("title").textContent = trip ? t.trip : r.passes ? t.title : r.tunnels ? t.tunnels : t.title;
  const when = r.dataFetchedAt ?? r.tunnelsFetchedAt ?? r.at;
  $("time").textContent = when
    ? `${t.data} ${new Date(when).toLocaleTimeString(lang === "nb" ? "nb-NO" : "en-GB", { hour: "2-digit", minute: "2-digit" })}`
    : "";
  const verdict = $("verdict");
  verdict.hidden = !r.verdict;
  verdict.textContent = r.verdict ?? "";

  // Counts per state.
  const counts = new Map<State, number>();
  for (const p of passes) counts.set(p.state, (counts.get(p.state) ?? 0) + 1);
  $("counts").innerHTML = ORDER.filter((s) => counts.get(s))
    .map((s) => `<span class="chip"><i style="background:${COLORS[s]}"></i>${counts.get(s)} ${esc(t.states[s])}</span>`)
    .join("");

  // Markers.
  layer.clearLayers();
  const pts: L.LatLngExpression[] = [];
  for (const p of [...passes].reverse()) {
    if (p.lat == null || p.lon == null) continue;
    const problem = p.state !== "open";
    const m = L.circleMarker([p.lat, p.lon], {
      radius: problem ? 8 : 5,
      // Tunnels get a dark ring so they stand apart from passes.
      color: p.kind === "tunnel" ? "#1d1d1f" : "#fff",
      weight: p.kind === "tunnel" ? 2.5 : 1.5,
      fillColor: COLORS[p.state],
      fillOpacity: 0.95,
    }).addTo(layer);
    m.bindTooltip(`${esc(p.name)} (${esc(p.road)}${p.kind === "tunnel" ? `, ${t.tunnel}` : ""})`);
    m.on("click", () => select(p));
    pts.push([p.lat, p.lon]);
  }
  // Zoom to what the answer is about: one pass up close, many passes as a group.
  if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: pts.length === 1 ? 9 : 8 });
  const missing = passes.filter((p) => p.lat == null || p.lon == null).length;
  $("nomap").textContent = missing ? t.noMap(missing) : "";

  // List: problems first; all on request or for a trip.
  const shown = showAll || trip ? passes : passes.filter((p) => p.state !== "open");
  $("list").innerHTML = shown.length
    ? shown
        .map(
          (p, i) =>
            `<li data-i="${i}"><i style="background:${COLORS[p.state]}"></i><b>${esc(p.name)}</b> <span class="road">${esc(p.road)}${p.kind === "tunnel" ? ` · ${esc(t.tunnel)}` : ""}</span><span class="state">${esc(t.states[p.state])}</span>${
              (p.messages?.length ? `<div class="msg" lang="nb">${esc(p.messages.map(msgText).join(" · "))}</div>` : "") + dayLine(p.messages)
            }</li>`,
        )
        .join("")
    : `<li class="empty">${esc(t.none)}</li>`;
  $("list")
    .querySelectorAll<HTMLLIElement>("li[data-i]")
    .forEach((li) => li.addEventListener("click", () => select(shown[Number(li.dataset.i)]!)));
  $("toggle").hidden = trip;
  $("toggle").textContent = showAll ? t.showProblems : t.showAll;
}

function select(p: Pass) {
  if (p.lat != null && p.lon != null) map.setView([p.lat, p.lon], Math.max(map.getZoom(), 8));
  const d = $("detail");
  d.hidden = false;
  d.innerHTML = `<b>${esc(p.name)}</b> <span class="road">${esc(p.road)}</span> · ${esc(t.states[p.state])}${
    (p.messages?.length ? `<div class="msg" lang="nb">${esc(p.messages.map(msgText).join(" · "))}</div>` : "") + dayLine(p.messages)
  }${p.page ? `<button id="open">${esc(t.page)}</button>` : ""}`;
  d.querySelector("#open")?.addEventListener("click", () => openPage(p.page));
}

async function refresh() {
  const btn = $<HTMLButtonElement>("refresh");
  btn.disabled = true;
  try {
    const res = await app.callServerTool({ name: lastTool.name, arguments: lastTool.args });
    if (!res.isError && res.structuredContent) render(res.structuredContent as Result, lastTool.name === "trip_check");
  } finally {
    btn.disabled = false;
  }
}

function applyContext() {
  const ctx = app.getHostContext();
  const loc = (ctx?.locale ?? navigator.language ?? "nb").toLowerCase();
  lang = /^(nb|nn|no)/.test(loc) ? "nb" : "en";
  t = T[lang];
  document.documentElement.lang = lang;
  document.documentElement.dataset.theme = ctx?.theme === "dark" ? "dark" : "light";
  $("source").textContent = t.source;
  $("refresh").textContent = t.refresh;
  if (last) render(last, lastTool.name === "trip_check");
}

app.ontoolinput = (params) => {
  const name = app.getHostContext()?.toolInfo?.tool?.name;
  if (name === "trip_check" || name === "mountain_pass_status" || name === "tunnel_status") lastTool = { name, args: (params.arguments ?? {}) as Record<string, unknown> };
};
app.ontoolresult = (result) => {
  const sc = result.structuredContent as (Result & { roads?: string[] }) | undefined;
  if (!sc) return;
  // A trip result carries a verdict; refresh it as a trip even if the host gave no tool name.
  if ("verdict" in sc && lastTool.name !== "trip_check") lastTool = { name: "trip_check", args: { roads: sc.roads ?? [] } };
  render(sc, lastTool.name === "trip_check");
};
app.onhostcontextchanged = () => applyContext();

$("refresh").addEventListener("click", () => void refresh());
$("toggle").addEventListener("click", () => {
  showAll = !showAll;
  if (last) render(last, false);
});

// Refresh every 5 minutes while the view is visible. The data itself updates every 15.
setInterval(() => {
  if (document.visibilityState === "visible" && last) void refresh();
}, 5 * 60 * 1000);

if (location.hash === "#demo") {
  applyContext();
  import("./demo").then((d) => render(d.DEMO as Result, false));
} else {
  app.connect().then(applyContext, (e) => console.error("vegmcp view could not connect", e));
}
