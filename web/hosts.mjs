// The hosts the site answers on, for Astro's security.allowedDomains (astro.config.mjs).
//
// Astro only trusts the Host and X-Forwarded-Host headers for hosts listed here. With none
// listed, every server-rendered request on Vercel got the address http://localhost/..., so
// Astro's own check on form posts compared the browser's Origin (https://vegmcp.no) with
// http://localhost and refused the stats sign-in with "Cross-site POST form submissions are
// forbidden". test/hosts.test.ts keeps that from coming back.
//
// vercel.app covers the preview and deployment addresses (one label under vercel.app, such as
// vegmcp-git-claude-stats-knut-melvrs-projects.vercel.app); Vercel only routes those to this
// project's own deployments.
export const ALLOWED_DOMAINS = [
  { hostname: "vegmcp.no", protocol: "https" },
  { hostname: "www.vegmcp.no", protocol: "https" },
  { hostname: "*.vercel.app", protocol: "https" },
];
