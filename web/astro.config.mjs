import { defineConfig } from "astro/config";

// vegmcp.no is the production domain. SITE_URL overrides it, for example
// for a preview deploy that should point install links at itself.
export default defineConfig({
  site: process.env.SITE_URL ?? "https://vegmcp.no",
  i18n: {
    defaultLocale: "nb",
    locales: ["nb", "en"],
    routing: { prefixDefaultLocale: false },
  },
});
