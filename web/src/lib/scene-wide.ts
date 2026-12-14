// The hero scenes (components/RoadScene.astro and the front page in layouts/Page.astro) are drawn
// on a 1320 × 260 canvas, at most 260 px tall. With "slice", a screen wider than 1320 px scaled
// that canvas up by its width and cut the top off, so on a wide monitor the far peaks were gone
// and only their valleys showed as notches. Now the scene is a strip three canvases wide: the
// landscape repeats, mirrored at each seam so the ridge joins up, and a phone or a laptop still
// sees just the middle. Up to 3960 px wide nothing is cut off the top.
export const W = 1320;
export const H = 260;

/** The tiles either side of the drawn one (k = 0): even ones shifted, odd ones mirrored. */
export const TILES = [-2, -1, 1] as const;
export const tileTransform = (k: number) => (k % 2 === 0 ? `translate(${k * W} 0)` : `translate(${(k + 1) * W} 0) scale(-1 1)`);

/** Where the tiles reach: from -2 W to 2 W. */
export const SPAN = { x: -2 * W, width: 4 * W } as const;

/** The view box: centred on the drawn canvas, or anchored at its right edge (a tunnel mouth). */
export const viewBoxFor = (anchor: "mid" | "right") => `${anchor === "mid" ? -W : -2 * W} 0 ${3 * W} ${H}`;

/** A line across one canvas, x from 0 to W, carried over every tile, left to right. */
export function tiledLine(points: readonly (readonly [number, number])[]): [number, number][] {
  const out: [number, number][] = [];
  for (const k of [-2, -1, 0, 1]) {
    const mapped = points.map(([x, y]) => [k % 2 === 0 ? x + k * W : (k + 1) * W - x, y] as [number, number]);
    if (k % 2 !== 0) mapped.reverse();
    for (const p of mapped) if (!out.length || p[0] > out[out.length - 1][0]) out.push(p);
  }
  return out;
}

/** A snow bank in front of where the road starts at the bottom left, so the cars drive out from
 *  behind it instead of appearing out of nothing on a wide screen. */
export const START_BANK = "M-230 260 C -190 228, -110 212, -50 214 C 0 216, 40 234, 72 260 Z";
/** A shoulder of hillside in front of where the road ends on the right; the road bends away behind it. */
export const END_SHOULDER = `M1214 260 C 1232 226, 1262 196, 1322 186 C 1480 168, 1900 182, ${2 * W} 192 V${H} Z`;

/** The road as drawn: the scene's road (which the traffic drives, from -20 to 1340) carried on at
 *  both ends, down out of the scene behind the snow bank and on behind the hillside, so a wide
 *  screen never shows where it stops. */
export function drawnRoad(road: string): string {
  if (!road.startsWith("M-20 252 ")) throw new Error("drawnRoad: the road must start at -20 252");
  return `M-300 298 C -230 287, -160 271, -20 252 ${road.slice("M-20 252 ".length)} S 1520 236, 1660 224`;
}
