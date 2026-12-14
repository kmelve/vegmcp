// The vehicles in every hero scene (components/Vehicle.astro draws them; components/RoadScene.astro
// and the front page in layouts/Page.astro drive them). Each is drawn at 1:1 with its nose to the
// right and its wheels on y = 0, then scaled by SCALE in the scene.
export const SCALE = 1.35;
/** Car colours, in the order the scenes use them. */
export const CAR_COLOURS = ["#c92a2a", "#f1f3f5", "#1c7ed6", "#343a40", "#2b8a3e", "#f08c00"];
/** How far behind the tractor's nose point the semi-trailer's kingpin sits, at 1:1. */
export const KINGPIN = 9.3;
/** How far behind the tractor's nose point the road train's second half is coupled, at 1:1. */
export const COUPLING = 56.2;
/** The radius of a lorry's wheels and of a car's, at 1:1 (components/Wheels.astro). */
export const LORRY_WHEEL = 3.2;
export const CAR_WHEEL = 2.8;
/** How many wheels each kind shows on its side (the layout check counts them). */
export const WHEELS = { car: 2, plow: 2, lorry: 3, "road-train": 3, "semi-trailer": 3, "road-train-rear": 5 } as const;

/**
 * How long one turn of a wheel of radius r (at 1:1) takes on a vehicle that drives a road of
 * length roadLength (scene units) in dur seconds: it rolls as far each turn as its rim is long.
 * Every scene works its wheels out here, so they turn at the speed the vehicle drives.
 */
export const wheelTurn = (dur: number, r: number, roadLength: number) =>
  Math.round(((2 * Math.PI * r * SCALE * dur) / roadLength) * 1000) / 1000;

/**
 * For a vehicle that stops and starts (animateMotion with keyPoints), the angle its wheels have
 * turned at each key point, so they roll while it drives and hold still while it waits: keyPoints
 * are fractions of a path pathLength long, and the wheels follow the same keyTimes.
 */
export const wheelAngles = (keyPoints: string, pathLength: number, r: number) =>
  keyPoints.split(";").map((p) => Math.round(((Number(p) * pathLength) / (r * SCALE)) * (180 / Math.PI) * 10) / 10);

/** A wheel that stops and starts: its angles and when it reaches each, over dur seconds. */
export type Roll = { dur: number; keyTimes: string; angles: number[] };

/** The colours of a lorry's trailer box: the box, its outline and the stripe along it. */
export type TrailerColour = { box: string; edge: string; stripe: string };
/**
 * Trailer colours, in the order the scenes hand them out (trailerColour). Each stands out from the
 * grey road and the white snow, by day and after dark, and none is the red of the tractor cab.
 */
export const TRAILER_COLOURS: TrailerColour[] = [
  { box: "#e9ecef", edge: "#adb5bd", stripe: "#1c7ed6" },
  { box: "#1864ab", edge: "#0b3d6b", stripe: "#f1f3f5" },
  { box: "#2b8a3e", edge: "#1b5e2a", stripe: "#ffd43b" },
  { box: "#f59f00", edge: "#b36b00", stripe: "#343a40" },
  { box: "#495057", edge: "#212529", stripe: "#ff922b" },
];
/** The n-th trailer in a scene, the same on every load, and never the same as the one before it. */
export const trailerColour = (n: number) => TRAILER_COLOURS[((n % TRAILER_COLOURS.length) + TRAILER_COLOURS.length) % TRAILER_COLOURS.length];
