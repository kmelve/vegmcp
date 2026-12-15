// The hosts the site answers on, and the check on form posts that uses them.
//
// The stats sign-in (src/pages/stats.astro) is the site's only form post. Astro's own check
// on form posts compares the browser's Origin with the address Astro works out for the
// request, and that address comes from the Host and X-Forwarded-Host headers. vegmcp.no runs
// as one Vercel project with two services (vercel.ts): the router hands each request on to
// the web service, and the host headers the web service sees aren't reliably the visitor's.
// Listing the hosts in security.allowedDomains (#79) was not enough: production still refused
// the sign-in with "Cross-site POST form submissions are forbidden".
//
// So Astro's check is off (astro.config.mjs, checkOrigin: false) and stats.astro calls
// formPostAllowed instead. It never looks at the host headers: it checks the Origin the
// browser sends against this list. test/hosts.test.ts covers it.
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
