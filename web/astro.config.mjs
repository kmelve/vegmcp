import { defineConfig } from "astro/config";
import vercel from "@astrojs/vercel";
import { ALLOWED_DOMAINS } from "./hosts.mjs";

// vegmcp.no is the production domain. SITE_URL overrides it, for example
// for a preview deploy that should point install links at itself.
// Every page renders on the server (export const prerender = false) so the sky and the
// board are current; each page sets how long the CDN may cache it.
export default defineConfig({
  site: process.env.SITE_URL ?? "https://vegmcp.no",
  adapter: vercel(),
  // Which Host and X-Forwarded-Host values Astro may trust (hosts.mjs). Astro's own check on
  // form posts is off: the stats page's no-referrer policy makes browsers send "Origin: null",
  // which Astro refused as cross-site, so stats.astro checks the post itself (formPostAllowed).
  security: { allowedDomains: ALLOWED_DOMAINS, checkOrigin: false },
  i18n: {
    defaultLocale: "nb",
    locales: ["nb", "en"],
    routing: { prefixDefaultLocale: false },
  },
});
