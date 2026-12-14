// The road in every hero scene: the pass and tunnel pages (components/RoadScene.astro) and the
// front page (layouts/Page.astro) draw and drive the same road, so a fix here reaches all of them.
//
// The drawn canvas is 1320 wide (lib/scene-wide.ts), but a wide screen shows up to three canvases.
// The road used to stop just past both edges of the middle one, behind a snow bank and a hillside,
// so on a wide monitor half the screen had no road and the traffic came out of a bump in the
// snow. Now the road runs the whole strip, from -2740 to 2740: in the middle it is the road the
// scene was drawn with, and on each side it wanders on, gently up and down, joined smoothly.
// The traffic drives all of it (see trip below), so a car keeps its speed across the screen.
export type Pt = readonly [number, number];
export type Seg = readonly [Pt, Pt, Pt, Pt];

/** The road on the drawn canvas, x from -20 to 1340. */
const CORE: Seg[] = [
  [[-20, 234], [240, 224], [520, 238], [760, 222]],
  [[760, 222], [1000, 206], [1160, 206], [1340, 226]],
];

/** A smooth piece between two points with given slopes (dy/dx), as a cubic Bézier. */
const hermite = ([x0, y0, m0]: readonly number[], [x1, y1, m1]: readonly number[]): Seg => {
  const d = (x1 - x0) / 3;
  return [[x0, y0], [x0 + d, y0 + m0 * d], [x1 - d, y1 - m1 * d], [x1, y1]];
};
const slope = (a: Pt, b: Pt) => (b[1] - a[1]) / (b[0] - a[0]);
// Knots as [x, y, slope]; each end meets the drawn road with the drawn road's own slope.
const LEFT = [[-2740, 232, 0], [-2200, 226, 0], [-1650, 238, 0], [-1100, 228, 0], [-560, 238, 0], [-20, 234, slope(CORE[0][0], CORE[0][1])]];
const RIGHT = [[1340, 226, slope(CORE[1][2], CORE[1][3])], [1900, 236, 0], [2350, 228, 0], [2740, 234, 0]];
const pieces = (knots: number[][]) => knots.slice(1).map((k, i) => hermite(knots[i], k));

/** The whole road, left to right. */
export const SEGS: Seg[] = [...pieces(LEFT), ...CORE, ...pieces(RIGHT)];
export const ROAD_START = SEGS[0][0][0];
export const ROAD_END = SEGS[SEGS.length - 1][3][0];

const n = (v: number) => Math.round(v * 10) / 10;
/** The road as an SVG path, to draw and for animateMotion to follow. */
export const ROAD = `M${n(SEGS[0][0][0])} ${n(SEGS[0][0][1])} ` + SEGS.map(([, a, b, c]) => `C ${n(a[0])} ${n(a[1])}, ${n(b[0])} ${n(b[1])}, ${n(c[0])} ${n(c[1])}`).join(" ");

const bez = (q: Seg, t: number, k: 0 | 1) =>
  (1 - t) ** 3 * q[0][k] + 3 * (1 - t) ** 2 * t * q[1][k] + 3 * (1 - t) * t ** 2 * q[2][k] + t ** 3 * q[3][k];

/** The road's centre height at x (x grows along every piece, so bisect). */
export function roadY(x: number): number {
  const q = SEGS.find((s) => x <= s[3][0]) ?? SEGS[SEGS.length - 1];
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (bez(q, m, 0) < x) lo = m; else hi = m; }
  return bez(q, (lo + hi) / 2, 1);
}

/** The road's angle at x, in degrees, for something standing still on it. */
export const angleAt = (x: number) => (Math.atan2(roadY(x + 2) - roadY(x - 2), 4) * 180) / Math.PI;

const PTS = SEGS.flatMap((q) => Array.from({ length: 121 }, (_, i) => [bez(q, i / 120, 0), bez(q, i / 120, 1)] as const));
const CUM = PTS.reduce<number[]>((a, p, i) => (a.push(i ? a[i - 1] + Math.hypot(p[0] - PTS[i - 1][0], p[1] - PTS[i - 1][1]) : 0), a), []);
/** The road's length, in scene units. */
export const ROAD_LENGTH = CUM[CUM.length - 1];
/** How far along the road x is, 0 to 1 of its length, as animateMotion's keyPoints count it. */
export function along(x: number): number {
  const i = PTS.findIndex((p) => p[0] >= x);
  return i < 0 ? 1 : i === 0 ? 0 : CUM[i] / ROAD_LENGTH;
}
/** Distance along the road between two x positions. */
export const between = (x0: number, x1: number) => Math.abs(along(x1) - along(x0)) * ROAD_LENGTH;

/** The part of the road that a scene was first drawn for (x from -20 to 1340): its speeds were
 *  set as "the whole road in so many seconds", and trip keeps those speeds on the long road. */
export const CANVAS_LENGTH = between(-20, 1340);

const r3 = (v: number) => Math.round(v * 1000) / 1000;
/**
 * One vehicle that crossed the drawn canvas in dur seconds, starting at begin, becomes copies on
 * the long road, each crossing all of it at the same speed and spaced one canvas crossing apart,
 * so the traffic on the canvas looks as it did and the sides of a wide screen get traffic too.
 */
export function trip(dur: number, begin: number, back = false): { dur: number; begin: number }[] {
  const ratio = ROAD_LENGTH / CANVAS_LENGTH;
  const copies = Math.max(1, Math.round(ratio));
  const long = r3(dur * ratio);
  // Where the canvas starts on the long road (its right end for traffic going back), in seconds
  // of driving: begin counted from there.
  const lead = ((back ? 1 - along(1340) : along(-20)) * ROAD_LENGTH) / (CANVAS_LENGTH / dur);
  return Array.from({ length: copies }, (_, j) => ({ dur: long, begin: r3(begin - lead - j * (long / copies)) }));
}

/** Marker posts every 108 along the road, from x0 to x1, at the same spots the canvas had them. */
export const postsBetween = (x0: number, x1: number) => {
  const out: number[] = [];
  for (let x = 60 + Math.ceil((x0 - 60) / 108) * 108; x <= x1; x += 108) out.push(x);
  return out;
};

/** The drawn canvas's own stretch of road (x from -20 to 1340) as a path, for traffic that must
 *  stay on the canvas: on a phone or a laptop a pass that closes in periods keeps its short cycle
 *  (components/RoadScene.astro shows that version below 1300 px and the long one above). */
export const CANVAS_ROAD = `M${CORE[0][0][0]} ${CORE[0][0][1]} ` + CORE.map(([, a, b, c]) => `C ${a[0]} ${a[1]}, ${b[0]} ${b[1]}, ${c[0]} ${c[1]}`).join(" ");
const CPTS = CORE.flatMap((q) => Array.from({ length: 201 }, (_, i) => [bez(q, i / 200, 0), bez(q, i / 200, 1)] as const));
const CCUM = CPTS.reduce<number[]>((a, p, i) => (a.push(i ? a[i - 1] + Math.hypot(p[0] - CPTS[i - 1][0], p[1] - CPTS[i - 1][1]) : 0), a), []);
/** How far along CANVAS_ROAD x is, 0 to 1. */
export function alongCanvas(x: number): number {
  const i = CPTS.findIndex((p) => p[0] >= x);
  return i < 0 ? 1 : i === 0 ? 0 : CCUM[i] / CCUM[CCUM.length - 1];
}
