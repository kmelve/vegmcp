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
