// What the hero scene on a pass or tunnel page shows: the road from its status, the sky and the
// falling snow or rain from MET Norway's forecast for the next hour. Pure, so it can be tested
// alone; components/RoadScene.astro draws it and scripts/snow.ts moves the precipitation.

import type { Weather } from "./weather";
import { lightOf, type Light } from "./sun";

export type Traffic = "flowing" | "slow" | "convoy" | "periodic" | "stopped" | "none";
export type Precip = "snow" | "rain" | "sleet" | "none";

export interface Scene {
  /** open: cars both ways; caution: fewer and slower; convoy: a plow leads; periodic: a light at the
   *  barrier turns green now and then and the queue drives through; stopped: a queue at the barrier;
   *  none: an empty road. */
  traffic: Traffic;
  /** A lowered barrier with a blinking red light, at the start of the pass or the tunnel mouth. */
  barrier: boolean;
  /** A warning triangle by the road (open, with a warning). */
  warning: boolean;
  /** Snow drifted over the road: closed for the winter. */
  roadBuried: boolean;
  /** Snow on the ground rather than bare hillside. */
  snowyGround: boolean;
  precip: Precip;
  /** 0 to 1: how much falls. */
  intensity: number;
  /** Wind in m/s, capped at 25: how far the flakes and drops lean. */
  wind: number;
  /** 0 clear, 1 some clouds, 2 overcast. */
  clouds: 0 | 1 | 2;
  fog: boolean;
  /** Thunder in the forecast: a flash now and then. */
  thunder: boolean;
  /** From the sun's height over the place in Norwegian time now: day, twilight or night. */
  light: Light;
  /** Night: the dark sky. */
  dark: boolean;
  /** The sun's height in degrees, so the sun stands low in winter and sets behind the hills. */
  sunAlt: number;
  /** A sun (sun up) or a moon (night) when the sky is mostly clear. */
  lamp: "sun" | "moon" | null;
  /** A lorry: drives with the traffic, waits at the end of the queue at a barrier, or stands in a
   *  lay-by with its hazard lights on when the pass is closed to heavy vehicles but open to cars. */
  truck: "drive" | "queue" | "wait" | "none";
  /** Snow chains on the lorry's wheels: a pass with snow on the ground. */
  chains: boolean;
}

/** Vegvesen's status for heavy vehicles that keeps lorries off a pass open to cars. */
const HEAVY_CLOSED = "Stengt";

const TRAFFIC: Record<string, Traffic> = {
  open: "flowing",
  caution: "slow",
  convoy: "convoy",
  intermittent_closures: "periodic",
  closed: "stopped",
  winter_closed: "none",
};

/** The scene for a pass or tunnel in a given state and weather. month is 1 to 12, in Oslo.
 *  sunAlt is the sun's height over the place now (lib/sun.ts); without it MET's night symbol decides.
 *  heavy is Vegvesen's status for heavy vehicles when it differs from the pass's own, in Norwegian. */
export function sceneFor(kind: "pass" | "tunnel", state: string, w: Weather | null, month: number, sunAlt: number | null = null, heavy: string | null = null): Scene {
  const traffic = TRAFFIC[state] ?? "none";
  const precip: Precip = w && (w.sky === "snow" || w.sky === "rain" || w.sky === "sleet") ? w.sky : "none";
  const mm = w?.precipMm ?? 0;
  const intensity = precip === "none" ? 0 : Math.min(1, 0.25 + mm / 3);
  const winter = month >= 11 || month <= 4;
  const cold = w?.tempC != null ? w.tempC <= 1 : winter;
  const clouds: 0 | 1 | 2 = !w
    ? 1
    : w.sky === "clear"
      ? (w.symbol.startsWith("fair") ? 1 : 0)
      : w.sky === "cloudy" && w.symbol.startsWith("partlycloudy")
        ? 1
        : 2;
  const alt = sunAlt ?? (w?.dark ? -12 : 20);
  const light = lightOf(alt);
  const moving = traffic === "flowing" || traffic === "slow" || traffic === "convoy";
  const truck: Scene["truck"] = moving ? (heavy === HEAVY_CLOSED ? "wait" : "drive") : traffic === "stopped" ? "queue" : "none";
  const snowyGround = state === "winter_closed" || precip === "snow" || precip === "sleet" || (kind === "pass" ? cold || winter : cold);
  return {
    traffic,
    barrier: state === "closed" || state === "winter_closed" || state === "intermittent_closures",
    warning: state === "caution",
    roadBuried: state === "winter_closed" && kind === "pass",
    snowyGround,
    precip,
    intensity,
    wind: Math.min(25, Math.max(0, w?.windMs ?? 3)),
    clouds,
    fog: w?.sky === "fog",
    thunder: w?.thunder ?? false,
    light,
    dark: light === "night",
    sunAlt: alt,
    lamp: clouds < 2 && w ? (light === "day" ? "sun" : light === "night" ? "moon" : null) : null,
    truck,
    chains: kind === "pass" && snowyGround && truck !== "none",
  };
}

/** The hero's class for a scene: darker blue at twilight and at night. */
export function heroClass(scene: Scene | null): string {
  return `hero${scene?.light === "night" ? " dark" : scene?.light === "twilight" ? " dusk" : ""}`;
}

/** Where pages that aren't about one pass or tunnel take their sky and weather from. */
export const OSLO = { lat: 59.91, lon: 10.75 };
