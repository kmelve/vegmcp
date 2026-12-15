import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The stats sign-in form (web/src/pages/stats.astro) posts to the page itself. Astro refuses a form
// post whose Origin isn't the request's own origin, and it works the request's origin out from the
// Host and X-Forwarded-Host headers only when the host is in security.allowedDomains. Before
// web/hosts.mjs every request on Vercel came out as http://localhost, and the sign-in failed with
// "Cross-site POST form submissions are forbidden". These tests build the request the way the
// Vercel function does (NodeApp.createRequest) and run Astro's own origin check on it.

const { NodeApp } = await import("../web/node_modules/astro/dist/core/app/node.js");
const { createOriginCheckMiddleware } = await import("../web/node_modules/astro/dist/core/app/middlewares.js");
const { ALLOWED_DOMAINS, formPostAllowed } = await import("../web/hosts.mjs");

// What the function sees on Vercel: a plain socket, the deployment's own host, and the visitor's
// host and https in the forwarded headers.
function vercelRequest(visitorHost: string, origin: string) {
  return {
    method: "POST",
    url: "/stats/",
    socket: {},
    headers: {
      host: "vegmcp-abc123-knut-melvrs-projects.vercel.app",
      "x-forwarded-host": visitorHost,
      "x-forwarded-proto": "https",
      origin,
      "content-type": "application/x-www-form-urlencoded",
    },
  };
}

async function originCheck(request: Request): Promise<number> {
  const check = createOriginCheckMiddleware();
  const res = await check({ request, url: new URL(request.url), isPrerendered: false } as never, async () => new Response("ok"));
  return (res as Response).status;
}

test("without allowed domains every request looks like localhost, and the sign-in post is refused", async () => {
  const request = NodeApp.createRequest(vercelRequest("vegmcp.no", "https://vegmcp.no") as never, { skipBody: true, allowedDomains: [] });
  assert.equal(new URL(request.url).hostname, "localhost");
  assert.equal(await originCheck(request), 403);
});

test("with the site's hosts allowed, a post from vegmcp.no to itself goes through", async () => {
  const request = NodeApp.createRequest(vercelRequest("vegmcp.no", "https://vegmcp.no") as never, { skipBody: true, allowedDomains: ALLOWED_DOMAINS });
  assert.equal(new URL(request.url).origin, "https://vegmcp.no");
  assert.equal(await originCheck(request), 200);
});

test("a preview address works the same way", async () => {
  const host = "vegmcp-git-claude-stats-post-knut-melvrs-projects.vercel.app";
  const request = NodeApp.createRequest(vercelRequest(host, `https://${host}`) as never, { skipBody: true, allowedDomains: ALLOWED_DOMAINS });
  assert.equal(await originCheck(request), 200);
});

test("a post from another site is still refused", async () => {
  const request = NodeApp.createRequest(vercelRequest("vegmcp.no", "https://evil.example") as never, { skipBody: true, allowedDomains: ALLOWED_DOMAINS });
  assert.equal(await originCheck(request), 403);
});

test("a forwarded host that isn't ours isn't trusted", async () => {
  const request = NodeApp.createRequest(vercelRequest("evil.example", "https://evil.example") as never, { skipBody: true, allowedDomains: ALLOWED_DOMAINS });
  assert.notEqual(new URL(request.url).hostname, "evil.example");
  assert.equal(await originCheck(request), 403);
});

test("astro.config.mjs uses the allowed domains", () => {
  assert.match(readFileSync("web/astro.config.mjs", "utf8"), /security:\s*\{\s*allowedDomains:\s*ALLOWED_DOMAINS\b/);
});

// The stats page sends Referrer-Policy: no-referrer, so browsers post with Origin: null and
// Astro's own check refused the sign-in. It is off, and stats.astro uses formPostAllowed.
const hdrs = (o: Record<string, string>) => new Headers(o);

test("a sign-in post from the site itself is allowed, whatever host the service sees", () => {
  assert.equal(formPostAllowed(hdrs({ origin: "https://vegmcp.no", host: "localhost" })), true);
  assert.equal(formPostAllowed(hdrs({ origin: "https://www.vegmcp.no" })), true);
  assert.equal(formPostAllowed(hdrs({ origin: "https://vegmcp-git-claude-stats-post-knut-melvrs-projects.vercel.app" })), true);
});

test("posts from other sites, look-alikes and plain http are refused", () => {
  for (const origin of [
    "https://evil.example", "https://vegmcp.no.evil.example", "https://evilvegmcp.no",
    "http://vegmcp.no", "https://vegmcp.no:8443", "https://a.b.vercel.app", "https://vercel.app",
  ]) assert.equal(formPostAllowed(hdrs({ origin })), false, origin);
});

test("the stats page's no-referrer policy makes browsers send Origin: null; same-origin posts still go through", () => {
  assert.equal(formPostAllowed(hdrs({ origin: "null", "sec-fetch-site": "same-origin" })), true);
});

test("without an Origin, only the browser's same-origin flag lets a post through", () => {
  assert.equal(formPostAllowed(hdrs({ "sec-fetch-site": "same-origin" })), true);
  assert.equal(formPostAllowed(hdrs({ "sec-fetch-site": "cross-site" })), false);
  assert.equal(formPostAllowed(hdrs({ origin: "null", "sec-fetch-site": "cross-site" })), false);
  assert.equal(formPostAllowed(hdrs({})), false);
});

test("Astro's own origin check is off and the stats page checks posts itself", () => {
  const config = readFileSync(new URL("../web/astro.config.mjs", import.meta.url), "utf8");
  assert.match(config, /checkOrigin:\s*false/);
  const page = readFileSync(new URL("../web/src/pages/stats.astro", import.meta.url), "utf8");
  assert.match(page, /formPostAllowed\(Astro\.request\.headers\)/);
});
