import { defineConfig } from "astro/config";
import vercel from "@astrojs/vercel";

// vegmcp.no is the production domain. SITE_URL overrides it, for example
// for a preview deploy that should point install links at itself.
// Pages are static except the two front pages, which render the live board on
// the server (export const prerender = false) and are cached for a minute.
export default defineConfig({
  site: process.env.SITE_URL ?? "https://vegmcp.no",
  adapter: vercel(),
  i18n: {
    defaultLocale: "nb",
    locales: ["nb", "en"],
    routing: { prefixDefaultLocale: false },
  },
});
