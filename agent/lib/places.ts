// Norwegian places the site and trip_check know by name, with town-centre coordinates. Pure data,
// also loaded in the browser (web/src/lib/near.ts), so no package or server imports here.
import type { LatLon } from "./geo";

export interface Place extends LatLon { id: string; name: string }

/** Places to sort from on the site, for visitors who don't share their location. */
export const AREAS: Place[] = [
  { id: "oslo", name: "Oslo", lat: 59.913, lon: 10.752 },
  { id: "bergen", name: "Bergen", lat: 60.391, lon: 5.322 },
  { id: "trondheim", name: "Trondheim", lat: 63.43, lon: 10.395 },
  { id: "stavanger", name: "Stavanger", lat: 58.97, lon: 5.733 },
  { id: "kristiansand", name: "Kristiansand", lat: 58.146, lon: 7.995 },
  { id: "lillehammer", name: "Lillehammer", lat: 61.115, lon: 10.466 },
  { id: "alesund", name: "Ålesund", lat: 62.472, lon: 6.155 },
  { id: "bodo", name: "Bodø", lat: 67.28, lon: 14.405 },
  { id: "tromso", name: "Tromsø", lat: 69.649, lon: 18.956 },
  { id: "alta", name: "Alta", lat: 69.969, lon: 23.272 },
];

/** Every place trip_check takes as from and to: the areas, and the other ends of the routes (trip-routes.ts). */
export const PLACES: Place[] = [
  ...AREAS,
  { id: "haugesund", name: "Haugesund", lat: 59.413, lon: 5.268 },
  { id: "karmoy", name: "Karmøy", lat: 59.283, lon: 5.305 },
  { id: "sogndal", name: "Sogndal", lat: 61.229, lon: 7.101 },
];

/** "Tromsø", "tromso", "Tromsoe" and "Tromsø, Norge" all come out as "tromso". */
const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/,.*$/, "")
    .replace(/\s+(sentrum|by|city|centre|center)\s*$/, "")
    .replace(/ø|oe/g, "o")
    .replace(/æ/g, "ae")
    .replace(/aa/g, "a")
    .normalize("NFD")
    .replace(/[^a-z]/g, "");

export function findPlace(query: string | undefined): Place | null {
  const q = plain(query ?? "");
  return PLACES.find((p) => p.id === q) ?? null;
}
