import { test } from "node:test";
import assert from "node:assert/strict";

const { linkify, unlink } = await import("../web/src/lib/links");

test("linkify turns markdown links and bare https addresses into links and escapes the rest", () => {
  assert.equal(
    linkify("Se [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/)."),
    'Se <a href="https://www.vegvesen.no/trafikk/">vegvesen.no/trafikk</a>.',
  );
  assert.equal(
    linkify("Alt ligger på https://vegmcp.no/mcp. Ingen innlogging."),
    'Alt ligger på <a href="https://vegmcp.no/mcp">vegmcp.no/mcp</a>. Ingen innlogging.',
  );
  assert.equal(linkify("a < b & \"c\""), "a &lt; b &amp; &quot;c&quot;");
  assert.equal(linkify("[x](javascript:alert(1))"), "[x](javascript:alert(1))");
  assert.equal(linkify('[<b>](https://x.no/"y)'), '<a href="https://x.no/&quot;y">&lt;b&gt;</a>');
});

test("unlink keeps only the label", () => {
  assert.equal(unlink("Se [vegvesen.no/trafikk](https://www.vegvesen.no/trafikk/)."), "Se vegvesen.no/trafikk.");
});
