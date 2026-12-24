// The sitemap for search engines: every public page, each with its address in every language it
// has. Built per request from the history log, so a pass or tunnel that Statens vegvesen adds
// shows up without a change here; the CDN keeps it for an hour, so the log is read about once an
// hour. When the log can't be read, the fixed pages are still listed. /stats/ and /dev/ are left
// out on purpose: they are not for search.
import type { APIRoute } from "astro";
import { listItems } from "../lib/roads";
import { sitemap } from "../lib/sitemap";

export const prerender = false;

export const GET: APIRoute = async ({ site }) => {
  const [pass, tunnel] = await Promise.all([listItems("pass"), listItems("tunnel")]);
  const body = sitemap((site ?? new URL("https://vegmcp.no")).toString(), { pass, tunnel });
  const any = pass.length + tunnel.length > 0;
  return new Response(body, {
    headers: {
      "content-type": "application/xml; charset=utf-8",
      // An hour at the edge; without the road pages (log down) only a few minutes, so they come back soon.
      "cache-control": any ? "public, s-maxage=3600, stale-while-revalidate=86400" : "public, s-maxage=300",
    },
  });
};
