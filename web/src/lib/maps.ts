// Links that open a place in Google Maps, for chargers and for passes and tunnels. These are plain
// Google Maps URLs (https://developers.google.com/maps/documentation/urls/get-started): no API key,
// nothing sent to Google until the visitor taps, and then only the coordinates.

/** Five decimals is about a metre, more than any of our places is accurate to. */
const round = (n: number) => Math.round(n * 1e5) / 1e5;

/** Google Maps searching for one point. */
export function mapsUrl(at: { lat: number; lon: number }): string {
  return `https://www.google.com/maps/search/?api=1&query=${round(at.lat)},${round(at.lon)}`;
}
