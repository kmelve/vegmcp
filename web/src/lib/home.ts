// The front page's board: the live one when the tool answers in time, else the newest status in
// the history log, else nothing and the browser loads it (script in layouts/Page.astro).
// The front pages (pages/*index.astro) call this in their own frontmatter and pass the result to
// Page.astro: Astro sends no header that a layout sets after an await, and the cache header
// depends on the board.
import { loadBoard, type Board } from "./board";
import { boardFromHistory } from "./roads";

export interface HomeBoard {
  live: Board | null;
  board: Board | null;
  from?: "server" | "history";
}

export async function homeBoard(headers: Headers): Promise<HomeBoard> {
  const live = await loadBoard();
  const saved = live ? null : await boardFromHistory();
  const board = live ?? saved;
  const from = live ? "server" : saved ? "history" : undefined;
  // Only a page with the live board is cached at Vercel's edge, so an older one can't replace a good cached page.
  headers.set("Cache-Control", live ? "public, s-maxage=60, stale-while-revalidate=300" : "private, no-store");
  // Says where the board came from, so `curl -I` shows whether the server read worked.
  headers.set("x-vegmcp-board", from ?? "browser");
  return { live, board, from };
}
