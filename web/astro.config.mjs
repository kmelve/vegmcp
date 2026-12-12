import { defineConfig } from "astro/config";
import vercel from "@astrojs/vercel";

// vegmcp.no is the production domain. SITE_URL overrides it, for example
// for a preview deploy that should point install links at itself.
// Every page renders on the server (export const prerender = false) so the sky and the
// board are current; each page sets how long the CDN may cache it.
export default defineConfig({
  site: process.env.SITE_URL ?? "https://vegmcp.no",
  adapter: vercel(),
  i18n: {
    defaultLocale: "nb",
    locales: ["nb", "en"],
    routing: { prefixDefaultLocale: false },
  },
});
