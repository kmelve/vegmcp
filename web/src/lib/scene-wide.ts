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

// The road runs across all of it, not just the drawn canvas: lib/scene-road.ts.
