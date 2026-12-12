// Same as web/src/lib/sun.ts (the site and the MCP server are built apart); keep the two in step.
// How high the sun stands over a place at a moment, in degrees (negative below the horizon).
// A short form of the NOAA solar position formulas, good to about half a degree, which is
// plenty for drawing day, twilight and night in the hero. No network call: it is arithmetic.

const rad = Math.PI / 180;

export function sunElevation(lat: number, lon: number, at: Date): number {
  const d = at.getTime() / 86_400_000 + 2440587.5 - 2451545.0; // days since J2000
  const g = (357.529 + 0.98560028 * d) * rad; // mean anomaly
  const q = 280.459 + 0.98564736 * d; // mean longitude
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad; // ecliptic longitude
  const e = (23.439 - 0.00000036 * d) * rad; // obliquity
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = (18.697374558 + 24.06570982441908 * d) * 15 * rad;
  const h = gmst + lon * rad - ra; // hour angle
  const phi = lat * rad;
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(h)) / rad;
}

export type Light = "day" | "twilight" | "night";

/** Day with the sun up, twilight down to 6° below the horizon (civil twilight), night below that. */
export function lightOf(elevation: number): Light {
  return elevation > 0 ? "day" : elevation > -6 ? "twilight" : "night";
}
