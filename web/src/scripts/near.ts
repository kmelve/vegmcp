// Sorts the board and the pass and tunnel lists by the visitor's starred roads and chosen area,
// and keeps both in localStorage. Nothing leaves the browser: distances are worked out here,
// and the only request is for /places.json, the same list of road locations for everyone.
// Markup: AreaPicker.astro, ul[data-near-list] in Road.astro and Page.astro, button[data-fav].
import { LANGS, type Lang } from "../content/langs";
import { AREAS, AREA_KEY, HERE, STARS_KEY, kmLabel, km, order, readArea, readStars, roughly, toggleStar, type Area, type Spot } from "../lib/near";

const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string | null) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode: works for this page only */ } },
};
const lang: Lang = (LANGS as string[]).includes(document.documentElement.lang) ? (document.documentElement.lang as Lang) : "en";
let area: Area | null = readArea(store.get(AREA_KEY));
let stars = readStars(store.get(STARS_KEY));
type Places = Record<string, Record<string, [number, number]>>;
let places: Places | null = null;
let asked = false;

const lists = [...document.querySelectorAll<HTMLUListElement>("ul[data-near-list]")];
const firstSeen = new WeakMap<HTMLUListElement, Map<string, number>>();
const slugOf = (li: Element) => li.querySelector("a.name")?.getAttribute("href")?.split("/").filter(Boolean).pop() ?? null;

function spotOf(li: HTMLElement, kind: string, slug: string): Spot | null {
  const lat = Number(li.dataset.lat), lon = Number(li.dataset.lon);
  if (li.dataset.lat && Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon };
  const p = places?.[kind]?.[slug];
  return p ? { lat: p[0], lon: p[1] } : null;
}

function starButton(li: HTMLElement, label: string): HTMLButtonElement {
  let b = li.querySelector<HTMLButtonElement>("button.star");
  if (!b) {
    b = document.createElement("button");
    b.type = "button";
    b.className = "star";
    b.innerHTML = '<span aria-hidden="true"></span>';
    li.prepend(b);
  }
  const name = li.querySelector("a.name")?.textContent ?? "";
  b.setAttribute("aria-label", label.replace("{name}", name));
  return b;
}

const observer = new MutationObserver((records) => {
  const seen = new Set(records.map((r) => r.target as HTMLUListElement));
  seen.forEach(apply);
});

function apply(list: HTMLUListElement) {
  observer.disconnect();
  const kind = list.dataset.nearList ?? "pass";
  const label = list.dataset.starLabel ?? "{name}";
  const first = firstSeen.get(list) ?? new Map<string, number>();
  firstSeen.set(list, first);
  const lis = [...list.children].filter((li): li is HTMLLIElement => li instanceof HTMLLIElement && !!slugOf(li));
  const rows = lis.map((li) => {
    const slug = slugOf(li)!;
    const key = `${kind}:${slug}`;
    const id = li.dataset.key ?? slug;
    if (!first.has(id)) first.set(id, first.size);
    const starred = stars.includes(key);
    const b = starButton(li, label);
    b.dataset.star = key;
    b.setAttribute("aria-pressed", String(starred));
    b.firstElementChild!.textContent = starred ? "★" : "☆";
    const spot = spotOf(li, kind, slug);
    const head = li.querySelector("a.name")?.parentElement;
    let tag = head?.querySelector<HTMLElement>(".km") ?? null;
    if (area && spot && head) {
      if (!tag) { tag = document.createElement("span"); tag.className = "km"; head.append(tag); }
      tag.textContent = kmLabel(km(area, spot), lang);
    } else tag?.remove();
    return { starred, spot, first: first.get(id)! };
  });
  const idx = order(rows, area);
  if (idx.some((i, at) => i !== at)) list.append(...idx.map((i) => lis[i]));
  list.dataset.near = !area || places || lists.every((l) => !l.dataset.places) ? "ready" : "waiting";
  observer.observe(list, { childList: true });
}

async function loadPlaces() {
  if (places || asked || !area) return;
  const src = lists.find((l) => l.dataset.places)?.dataset.places;
  if (!src) return;
  asked = true;
  try {
    const r = await fetch(src);
    if (r.ok) places = await r.json();
  } catch { /* the rows keep their order without distances */ }
  if (!places) places = {};
  lists.forEach(apply);
}

function applyAll() {
  lists.forEach(apply);
  loadPlaces();
  for (const b of document.querySelectorAll<HTMLButtonElement>("button[data-fav]")) {
    const on = stars.includes(b.dataset.fav!);
    b.setAttribute("aria-pressed", String(on));
    const icon = b.querySelector("[data-icon]");
    if (icon) icon.textContent = on ? "★" : "☆";
  }
}

function setStars(next: string[]) {
  stars = next;
  store.set(STARS_KEY, stars.length ? JSON.stringify(stars) : null);
  applyAll();
}

// Star buttons on rows, delegated so rows the board redraws keep working.
for (const list of lists) {
  list.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button.star");
    if (b?.dataset.star) setStars(toggleStar(stars, b.dataset.star));
  });
}
// The favourite button on a pass or tunnel page.
for (const b of document.querySelectorAll<HTMLButtonElement>("button[data-fav]")) {
  b.addEventListener("click", () => {
    const key = b.dataset.fav!;
    const next = toggleStar(stars, key);
    setStars(next);
    const note = b.parentElement?.querySelector<HTMLElement>("[data-fav-note]");
    if (note) note.textContent = next.includes(key) ? b.dataset.on ?? "" : b.dataset.off ?? "";
  });
}

// The picker.
const sayers: (() => void)[] = [];
for (const box of document.querySelectorAll<HTMLElement>("[data-area]")) {
  const select = box.querySelector("select")!;
  const note = box.querySelector<HTMLElement>("[data-area-note]")!;
  const say = () => {
    const name = area?.id === HERE ? box.dataset.you : AREAS.find((a) => a.id === area?.id)?.name;
    note.textContent = area && name ? (box.dataset.near ?? "").replace("{place}", name) : "";
  };
  select.value = area?.id ?? "";
  say();
  sayers.push(() => { select.value = area?.id ?? ""; say(); });
  select.addEventListener("change", () => {
    const v = select.value;
    if (v === HERE) {
      if (!("geolocation" in navigator)) { note.textContent = box.dataset.failed ?? ""; select.value = area?.id ?? ""; return; }
      note.textContent = box.dataset.finding ?? "";
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          area = { id: HERE, ...roughly(pos.coords.latitude, pos.coords.longitude) };
          store.set(AREA_KEY, JSON.stringify(area));
          say();
          applyAll();
        },
        () => { note.textContent = box.dataset.failed ?? ""; select.value = area?.id ?? ""; },
        { enableHighAccuracy: false, maximumAge: 30 * 60_000, timeout: 15_000 },
      );
      return;
    }
    area = readArea(v ? JSON.stringify({ id: v }) : null);
    store.set(AREA_KEY, area ? JSON.stringify({ id: area.id }) : null);
    say();
    applyAll();
  });
}

// Another tab changed the stars or the place.
addEventListener("storage", (e) => {
  if (e.key !== AREA_KEY && e.key !== STARS_KEY) return;
  area = readArea(store.get(AREA_KEY));
  stars = readStars(store.get(STARS_KEY));
  sayers.forEach((f) => f());
  applyAll();
});

applyAll();
