// The two climb and bends pictures for one pass: an altitude sparkline and the road seen from
// above. Pure maths, no DOM, so the pass pages (web/src/components/PassClimb.astro) and the chat
// view (ui/pass-profile) draw the same thing.
import type { PassProfile } from "./profile";

export const PROFILE_W = 320;
export const PROFILE_H = 96;
const PAD = 6;

/**
 * The altitude sparkline: the line, the area under it, the top as a point, and each side's
 * steepest 500 m as its own piece of line. Heights are stretched to fill the box, so a 300 m
 * climb and a 1,000 m climb both fill it; the labels give the real metres.
 */
export function sparkline(p: PassProfile) {
  const e = p.elevation;
  const lo = Math.min(...e);
  const hi = Math.max(...e);
  const span = Math.max(hi - lo, 50);
  const x = (i: number) => (i / (e.length - 1)) * PROFILE_W;
  const y = (z: number) => PAD + (1 - (z - lo) / span) * (PROFILE_H - 2 * PAD);
  const r = (n: number) => Math.round(n * 10) / 10;
  const pts = e.map((z, i) => `${r(x(i))},${r(y(z))}`);
  const line = `M${pts.join("L")}`;
  const area = `${line}L${PROFILE_W},${PROFILE_H}L0,${PROFILE_H}Z`;
  const top = e.indexOf(hi);
  // The steepest stretch from each end, as a fraction of the road.
  const atKm = (km: number) => Math.round((km / p.lengthKm) * (e.length - 1));
  const piece = (from: number, to: number) => {
    const [a, b] = [Math.max(0, Math.min(from, to)), Math.min(e.length - 1, Math.max(from, to))];
    return b > a ? `M${pts.slice(a, b + 1).join("L")}` : "";
  };
  const win = Math.max(1, Math.round((0.5 / p.lengthKm) * (e.length - 1)));
  const s0 = atKm(p.sides[0].steepestAtKm);
  const s1 = e.length - 1 - atKm(p.sides[1].steepestAtKm);
  return {
    line,
    area,
    top: { x: r(x(top)), y: r(y(hi)), leftHalf: top < e.length / 2 },
    steep: [piece(s0, s0 + win), piece(s1 - win, s1)].filter(Boolean),
  };
}

export const SHAPE_SIZE = 240;

/** The road seen from above, north up, fitted into a square, with the hairpins and the straight line between the ends. */
export function plan(p: PassProfile) {
  const xs = p.shape.map(([x]) => x);
  const ys = p.shape.map(([, y]) => y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(maxX - minX, maxY - minY, 1);
  const pad = 14;
  const k = (SHAPE_SIZE - 2 * pad) / span;
  const ox = pad + (SHAPE_SIZE - 2 * pad - (maxX - minX) * k) / 2;
  const oy = pad + (SHAPE_SIZE - 2 * pad - (maxY - minY) * k) / 2;
  const r = (n: number) => Math.round(n * 10) / 10;
  const at = ([x, y]: [number, number]) => ({ x: r(ox + (x - minX) * k), y: r(oy + (maxY - y) * k) });
  const pts = p.shape.map(at);
  return {
    road: `M${pts.map((q) => `${q.x},${q.y}`).join("L")}`,
    start: pts[0],
    end: pts[pts.length - 1],
    hairpins: p.hairpinsOnShape.filter((i) => i >= 0 && i < pts.length).map((i) => pts[i]),
  };
}
