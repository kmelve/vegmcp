// Where each pass and tunnel is, for sorting the front page board by the visitor's area in
// their browser (web/src/scripts/near.ts). The same answer for everyone: the request carries
// nothing about the visitor. Places rounded to about 100 m.
import type { APIRoute } from "astro";
import { listItems } from "../lib/roads";

export const prerender = false;

export const GET: APIRoute = async () => {
  const [passes, tunnels] = await Promise.all([listItems("pass"), listItems("tunnel")]);
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const map = (items: typeof passes) =>
    Object.fromEntries(items.filter((i) => i.lat != null && i.lon != null).map((i) => [i.slug, [round(i.lat!), round(i.lon!)]]));
  const body = { pass: map(passes), tunnel: map(tunnels) };
  const any = passes.length + tunnels.length > 0;
  return new Response(JSON.stringify(body), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      // Places hardly move, so cache for a day. An empty answer (no database) only briefly.
      "cache-control": any ? "public, s-maxage=86400, stale-while-revalidate=604800" : "public, s-maxage=60",
    },
  });
};
