// Reads vegvesen.no's public pass list and tunnel list once each and uploads the snapshot to the private
// Vercel Blob store that vegmcp.no reads from. Run every 15 minutes by launchd on
// one always-on machine (template: ops/no.vegmcp.pilot.plist). Never more than once per 10 minutes,
// however it is started. With SENTRY_DSN set, each run also checks in with a Sentry
// Cron monitor (scripts/pilot-monitor.ts), so missed or failed runs raise an alert.
//   node --env-file=.env.local --import tsx scripts/pilot-publish.ts
import { readFileSync, writeFileSync } from "node:fs";
import { get, put } from "@vercel/blob";
import {
  loadWebPassRows, loadWebTunnelRows, PILOT_SNAPSHOT_PATH, WEB_LIST_URL, WEB_TUNNEL_URL, type PilotSnapshot,
} from "../agent/lib/web-source";
import { withPilotMonitor } from "./pilot-monitor";

const MIN_GAP_MS = 10 * 60_000;
const MIN_ROWS = 20; // fewer means the page changed or failed to load: keep the last good snapshot
const MIN_TUNNELS = 10; // same idea for the tunnel list (about 42 today)
const stateFile = new URL("../.pilot-state.json", import.meta.url);
const log = (m: string) => console.log(`${new Date().toISOString()} ${m}`);

let last = 0;
try { last = JSON.parse(readFileSync(stateFile, "utf8")).lastAttempt ?? 0; } catch {}
if (Date.now() - last < MIN_GAP_MS) {
  log(`skipped: last read ${Math.round((Date.now() - last) / 60_000)} min ago`);
  process.exit(0);
}
// Count the attempt before reading, so failures also respect the limit.
writeFileSync(stateFile, JSON.stringify({ lastAttempt: Date.now() }));

await withPilotMonitor(async () => {
  const rows = await loadWebPassRows();
  if (rows.length < MIN_ROWS) throw new Error(`only ${rows.length} passes on the page; not uploading`);
  const snap: PilotSnapshot = { v: 1, fetchedAt: Date.now(), source: WEB_LIST_URL, rows };

  // Tunnels: a second page in the same round. If it fails, keep the last good tunnel
  // list with its own read time, so the passes still go out and readers can see its age.
  let tunnelNote: string;
  try {
    const tunnels = await loadWebTunnelRows();
    if (tunnels.length < MIN_TUNNELS) throw new Error(`only ${tunnels.length} tunnels on the page`);
    Object.assign(snap, { tunnelsFetchedAt: Date.now(), tunnelSource: WEB_TUNNEL_URL, tunnels });
    tunnelNote = `${tunnels.length} tunnels, ${tunnels.filter((t) => t.lat != null).length} with position`;
  } catch (e) {
    tunnelNote = `tunnels not read (${(e as Error).message}); kept previous`;
    try {
      const prev = await get(PILOT_SNAPSHOT_PATH, { access: "private", useCache: false });
      const old = prev && (JSON.parse(await new Response(prev.stream).text()) as PilotSnapshot);
      if (old?.tunnels) Object.assign(snap, { tunnelsFetchedAt: old.tunnelsFetchedAt, tunnelSource: old.tunnelSource, tunnels: old.tunnels });
    } catch {}
  }
  await put(PILOT_SNAPSHOT_PATH, JSON.stringify(snap), {
    access: "private",
    allowOverwrite: true,
    addRandomSuffix: false,
    contentType: "application/json",
    cacheControlMaxAge: 60,
  });
  log(`uploaded ${rows.length} passes, ${rows.filter((r) => r.lat != null).length} with position, ${rows.filter((r) => (r.points?.length ?? 0) >= 2).length} with a line; ${tunnelNote}`);
}, { dsn: process.env.SENTRY_DSN });
