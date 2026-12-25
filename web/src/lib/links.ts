// Every web address on the site is a link (AGENTS.md, Rules: "All URLs are links").
// Copy writes [label](https://…) where the label should differ from the address, or
// [label](/path) for a page on this site;
// a bare https:// address becomes a link that shows the address without "https://".

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const MD = /\[([^\]]+)\]\((https:\/\/[^)\s]+|\/[^)\s/][^)\s]*)\)/g;
const BARE = /https:\/\/[^\s<>"')\]]+/g;
const TRAIL = /[.,;:!?]+$/;

/** Escape text for HTML and turn [label](https://…), [label](/path) and bare https:// addresses into links. */
export function linkify(text: string): string {
  const out: string[] = [];
  let last = 0;
  for (const m of text.matchAll(MD)) {
    out.push(bare(text.slice(last, m.index)));
    out.push(`<a href="${esc(m[2])}">${esc(m[1])}</a>`);
    last = (m.index ?? 0) + m[0].length;
  }
  out.push(bare(text.slice(last)));
  return out.join("");
}

function bare(text: string): string {
  let html = "";
  let last = 0;
  for (const m of text.matchAll(BARE)) {
    const url = m[0].replace(TRAIL, "");
    const start = m.index ?? 0;
    html += esc(text.slice(last, start)) + `<a href="${esc(url)}">${esc(url.replace(/^https:\/\//, ""))}</a>`;
    last = start + url.length;
  }
  return html + esc(text.slice(last));
}

/** Plain text with the link markup taken out, for places that can't hold a link (titles, meta tags). */
export function unlink(text: string): string {
  return text.replace(MD, "$1");
}
