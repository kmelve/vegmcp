// The words for the Google Maps links (lib/maps.ts) in all four languages.
import type { Lang } from "./langs";

export const mapsCopy: Record<Lang, { show: string; charger: (name: string) => string; tap: string }> = {
  nb: { show: "Vis i Google Maps", charger: (n) => `${n} i Google Maps`, tap: "Trykk på en lader for å se den i Google Maps." },
  en: { show: "Show in Google Maps", charger: (n) => `${n} in Google Maps`, tap: "Tap a charger to see it in Google Maps." },
  pl: { show: "Pokaż w Mapach Google", charger: (n) => `${n} w Mapach Google`, tap: "Dotknij ładowarki, aby zobaczyć ją w Mapach Google." },
  lt: { show: "Rodyti „Google“ žemėlapiuose", charger: (n) => `${n} „Google“ žemėlapiuose`, tap: "Bakstelėkite įkroviklį, kad pamatytumėte jį „Google“ žemėlapiuose." },
};
