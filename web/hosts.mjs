// The hosts the site answers on, and the check on form posts that uses them.
//
// Two pages take form posts: the stats sign-in (src/pages/stats.astro) and, once it is turned on, the
// opening-alert form (src/pages/varsel.astro, src/lib/alerts.ts). The stats page
// sends Referrer-Policy: no-referrer, and with that policy the browser sends "Origin: null"
// on the sign-in post. Astro's own check compares the Origin with the page's own origin, so
// it refused every sign-in with "Cross-site POST form submissions are forbidden". (#79 added
// security.allowedDomains first; that was not the cause, since Vercel passes the visitor's
// host through, but it is still the right list for Astro to trust.)
//
// So Astro's check is off (astro.config.mjs, checkOrigin: false) and stats.astro calls
// formPostAllowed instead: a real Origin must be one of the hosts below, and an Origin of
// "null" or none falls back to the browser's Sec-Fetch-Site: same-origin. test/hosts.test.ts
// covers it.
//
// vercel.app covers the preview and deployment addresses (one label under vercel.app, such as
// vegmcp-git-claude-stats-knut-melvrs-projects.vercel.app); Vercel only routes those to this
// project's own deployments.
export const ALLOWED_DOMAINS = [
  { hostname: "vegmcp.no", protocol: "https" },
  { hostname: "www.vegmcp.no", protocol: "https" },
  { hostname: "*.vercel.app", protocol: "https" },
];

function originMatches(origin) {
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.origin !== origin) return false; // no paths, users or other tricks
  return ALLOWED_DOMAINS.some((d) => {
    if (url.protocol !== `${d.protocol}:` || url.port !== "") return false;
    if (d.hostname.startsWith("*.")) {
      const rest = d.hostname.slice(1); // ".vercel.app"
      const label = url.hostname.slice(0, -rest.length);
      return url.hostname.endsWith(rest) && label.length > 0 && !label.includes(".");
    }
    return url.hostname === d.hostname;
  });
}

// Whether a form post comes from one of the site's own pages. headers is anything with a
// get(name) method, such as a Request's headers.
export function formPostAllowed(headers) {
  const origin = headers.get("origin");
  if (origin && origin !== "null") return originMatches(origin);
  // No usable Origin: fall back to the browser's own word on where the post came from.
  const site = headers.get("sec-fetch-site");
  return site === "same-origin";
}
