// A made-up pass in NVDB's shape, for the profile tests.

// A made-up pass, built in metres east (x) and north (y) of a start point, with a height for every point:
// 3 km east climbing 300 → 500 m, four 400 m legs up a slope joined by three hairpins (500 → 628 m),
// 2 km along the top, then 4 km east down to 350 m.
export function madeUpRoad(scale = 1): { x: number; y: number; z: number }[] {
  const pts: { x: number; y: number; z: number }[] = [];
  const add = (x: number, y: number, z: number) => pts.push({ x, y, z: 300 + (z - 300) * scale });
  for (let d = 0; d <= 3000; d += 25) add(d, 0, 300 + (200 * d) / 3000);
  let x = 3000;
  let z = 500;
  let north = true;
  let y = 0;
  for (let leg = 0; leg < 4; leg++) {
    for (let s = 25; s <= 400; s += 25) add(x, north ? y + s : y - s, z + (32 * s) / 400);
    y = north ? y + 400 : y - 400;
    z += 32;
    if (leg < 3) {
      // A tight U-turn: half a circle of radius 15 m, 30 m east.
      for (let a = 15; a <= 165; a += 15) {
        const rad = (a * Math.PI) / 180;
        add(x + 15 - 15 * Math.cos(rad), y + (north ? 1 : -1) * 15 * Math.sin(rad), z);
      }
      x += 30;
      north = !north;
    }
  }
  for (let d = 25; d <= 2000; d += 25) add(x + d, y, z);
  x += 2000;
  for (let d = 25; d <= 4000; d += 25) add(x + d, y, z - ((z - 350) * d) / 4000);
  return pts;
}

export const ORIGIN = { lat: 61.9, lon: 7.2 };
export const toLatLon = (p: { x: number; y: number }) => ({ lat: ORIGIN.lat + p.y / 110_540, lon: ORIGIN.lon + p.x / (111_320 * Math.cos((ORIGIN.lat * Math.PI) / 180)) });
export const wkt = (pts: { x: number; y: number; z: number }[]) =>
  `LINESTRING Z (${pts.map((p) => { const ll = toLatLon(p); return `${ll.lat.toFixed(8)} ${ll.lon.toFixed(8)} ${p.z.toFixed(2)}`; }).join(",")})`;

/** NVDB-shaped segments: about 40 points each, out of order, one stored against the metering, one backwards. */
export function segments(scale = 1) {
  const pts = madeUpRoad(scale);
  const segs = [];
  for (let i = 0, m = 0; i < pts.length - 1; i += 40, m++) {
    const part = pts.slice(i, Math.min(pts.length, i + 41));
    const mot = m === 3;
    // And one whose geometry runs backwards though NVDB says it follows the metering.
    const flipped = m === 5;
    segs.push({
      type: "HOVED",
      topologinivå: "Vegtrase",
      geometri: { wkt: wkt(mot || flipped ? [...part].reverse() : part) },
      vegsystemreferanse: { vegsystem: { fase: "V" }, strekning: { strekning: 1, delstrekning: 1 + Math.floor(m / 6), arm: false, trafikantgruppe: "K", retning: mot ? "MOT" : "MED", fra_meter: (m % 6) * 1000 } },
    });
  }
  // Noise NVDB also returns in the box: a ramp, a footpath, and the same road on another level.
  const stray = { geometri: { wkt: wkt([{ x: 100, y: 3000, z: 900 }, { x: 200, y: 3100, z: 900 }]) } };
  segs.push({ ...stray, type: "HOVED", vegsystemreferanse: { strekning: { strekning: 1, delstrekning: 1, arm: true, fra_meter: 10 } } } as never);
  segs.push({ ...stray, type: "HOVED", vegsystemreferanse: { strekning: { strekning: 1, delstrekning: 1, trafikantgruppe: "G", fra_meter: 10 } } } as never);
  segs.push({ ...stray, type: "HOVED", topologinivå: "Kjørebane", vegsystemreferanse: { strekning: { strekning: 1, delstrekning: 1, fra_meter: 10 } } } as never);
  return segs.reverse();
}

/**
 * The same road split across two counties, the way NVDB numbers it: each county counts its own
 * stretches from 1, so sorting by number puts the east half first. Also a dead-end spur and a
 * rest-area loop off the road that carry the same road number.
 */
export function countySegments(scale = 1) {
  const pts = madeUpRoad(scale);
  const segs = [];
  const half = Math.floor(pts.length / 2);
  for (let i = 0, m = 0; i < pts.length - 1; i += 40, m++) {
    const part = pts.slice(i, Math.min(pts.length, i + 41));
    const west = i < half;
    segs.push({
      type: "HOVED",
      topologinivå: "Vegtrase",
      geometri: { wkt: wkt(part) },
      vegsystemreferanse: { vegsystem: { fase: "V" }, strekning: { strekning: west ? 15 : 1, delstrekning: 1, arm: false, trafikantgruppe: "K", retning: "MED", fra_meter: (west ? m : m - 100) * 1000 } },
    });
  }
  const road = (geo: { x: number; y: number; z: number }[], fra: number) => ({
    type: "HOVED",
    topologinivå: "Vegtrase",
    geometri: { wkt: wkt(geo) },
    vegsystemreferanse: { vegsystem: { fase: "V" }, strekning: { strekning: 15, delstrekning: 1, arm: false, trafikantgruppe: "K", retning: "MED", fra_meter: fra } },
  });
  // A 2 km dead end north from 1.5 km in, down to 200 m.
  const at = pts.find((p) => p.x === 1500 && p.y === 0)!;
  const spur = Array.from({ length: 81 }, (_, k) => ({ x: 1500, y: k * 25, z: at.z - (at.z - 200) * (k / 80) }));
  segs.push(road(spur, 1500));
  // A rest-area loop that leaves the road at 2.0 km and joins it again at 2.5 km.
  const a = pts.find((p) => p.x === 2000 && p.y === 0)!;
  const b = pts.find((p) => p.x === 2500 && p.y === 0)!;
  const loop = [a, { x: 2000, y: -60, z: a.z }, { x: 2500, y: -60, z: b.z }, b];
  segs.push(road(loop, 2000));
  return segs;
}
