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
const { ALLOWED_DOMAINS } = await import("../web/hosts.mjs");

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
  assert.match(readFileSync("web/astro.config.mjs", "utf8"), /security:\s*\{\s*allowedDomains:\s*ALLOWED_DOMAINS\s*\}/);
});
