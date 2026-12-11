import { defineSchedule } from "eve/schedules";

// Logs pass and tunnel status changes to Postgres (DATABASE_URL) every 15 minutes, for
// closure odds over time, and sends them to MCP Events webhook subscribers. Does nothing until DATABASE_URL is set. See agent/lib/history.ts.
// Minutes 7, 22, 37, 52: a few minutes after the pilot's own 15-minute read lands.
export default defineSchedule({
  cron: "7,22,37,52 * * * *",
  timezone: "UTC",
  async run({ waitUntil }) {
    if (!process.env.DATABASE_URL) return;
    waitUntil(
      (async () => {
        try {
          const { runHistory } = await import("../lib/history");
          const r = await runHistory();
          if (r) console.log(`road history: ${r.events} changes ${JSON.stringify(r.byKind)}, ${r.forecastSamples} forecast samples`);
          // Then send the new changes to webhook subscribers (ChatGPT). See agent/lib/webhooks.ts.
          const { deliverWebhooks } = await import("../lib/webhooks");
          const { withHistoryDb } = await import("../lib/events-endpoint");
          const d = await withHistoryDb((db) => deliverWebhooks(db));
          if (d.subscriptions) console.log(`webhooks: ${d.sent} sent, ${d.failed} failed, ${d.dropped} dropped, ${d.subscriptions} subscriptions`);
        } catch (err) {
          console.error("road history: run failed", err);
          const { getMonitor } = await import("../lib/monitoring");
          const monitor = await getMonitor();
          if (monitor) {
            const Sentry = await import("@sentry/node");
            Sentry.captureException(err, { tags: { job: "road-history" } });
            await monitor.flush();
          }
        }
      })(),
    );
  },
});
