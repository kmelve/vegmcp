// The depth order of the hero scenes (components/RoadScene.astro and the front page in
// layouts/Page.astro). SVG paints in document order, so whatever is drawn later sits in front.
// The road runs across the picture with two lanes: the far lane (traffic going left, drawn a
// little higher) and the near lane (traffic going right, a little lower). Marker posts stand on
// both sides. From back to front:
//
//   far-side   the posts and signs on the far side of the road
//   lane-far   everything driving or standing in the far lane
//   lane-near  everything driving or standing in the near lane (queues at a barrier included)
//   verge      a lorry parked in the lay-by on the near side
//   near-side  the posts on the near side of the road
//   foreground the barrier and the hillside right of the tunnel mouth (the mouth itself is far-side)
//
// Every vehicle in a scene is a group with data-vehicle (what it is) and data-lane (far, near or
// verge), inside the group with the matching data-layer. scripts/check-layout.mjs renders every
// kind of scene (web/src/pages/dev/scenes.astro) and fails if a vehicle sits in another layer or
// the layers come in another order, or a vehicle shows fewer wheels than lib/vehicles.ts gives it;
// test/scene-layers.test.ts checks this file.
export const LAYERS = ["far-side", "lane-far", "lane-near", "verge", "near-side", "foreground"] as const;
export type Layer = (typeof LAYERS)[number];
export type Lane = "far" | "near" | "verge";
export const VEHICLES = ["car", "plow", "lorry", "semi-trailer", "road-train", "road-train-rear"] as const;
export type Vehicle = (typeof VEHICLES)[number];

/** The layer a vehicle in this lane belongs in. */
export const layerOf = (lane: Lane): Layer => (lane === "verge" ? "verge" : lane === "far" ? "lane-far" : "lane-near");

/** Traffic going right drives in the near lane, traffic coming back in the far one. */
export const laneOf = (back: boolean): Lane => (back ? "far" : "near");
