import { defineSchedule } from "eve/schedules";

// Logs pass and tunnel status changes to Postgres (DATABASE_URL) every 15 minutes, for
// closure odds over time, and sends them to MCP Events webhook subscribers. Then runs the spot
// checks (agent/lib/spot-check.ts) on the same read. Does nothing until DATABASE_URL is set. See agent/lib/history.ts.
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
          await report(err, "road-history");
        }
        // One email to each visitor who asked to hear when a pass opens, on the status just logged.
        // Off until the owner turns it on; errors arrive without addresses (agent/lib/alerts.ts).
        try {
          const { runAlerts } = await import("../lib/alerts");
          const a = await runAlerts();
          if (a) console.log(`opening alerts: ${a.opened} opened, ${a.ended} ended, ${a.failed} failed, ${a.dropped} dropped`);
        } catch (err) {
          await report(err, "opening-alerts");
        }
        // Keep the DATEX messages we just read as the last good copy, for when DATEX doesn't answer (agent/lib/datex.ts).
        try {
          const { getMessages, saveLastGoodMessages, saveLiveSnapshot } = await import("../lib/datex");
          if (await saveLastGoodMessages(await getMessages(undefined, { saved: false }))) console.log("datex: saved the last good copy");
          // And the whole snapshot, so a fresh instance answers at once (agent/lib/saved-snapshot.ts).
          if (await saveLiveSnapshot()) console.log("datex: saved the snapshot");
        } catch (err) {
          await report(err, "datex-last-good");
        }
        // Measure four more passes' climb and bends from NVDB, so pass pages have them (agent/lib/profile.ts).
        try {
          const { getMessages } = await import("../lib/datex");
          const { profileTargets } = await import("../lib/queries");
          const { warmProfiles } = await import("../lib/profile");
          const done = await warmProfiles(profileTargets(await getMessages()), 4);
          if (done.length) console.log(`profiles: measured ${done.join(", ")}`);
        } catch (err) {
          await report(err, "pass-profiles");
        }
        // Spot checks on the same read: does vegmcp agree with Vegvesen? See agent/lib/spot-check.ts.
        const { runSpotChecks, reportFindings, reportRun } = await import("../lib/spot-check");
        const started = Date.now();
        let run: Awaited<ReturnType<typeof runSpotChecks>> | null = null;
        try {
          run = await runSpotChecks();
          const skipped = run.skipped.length ? `, skipped ${run.skipped.join(" and ")}` : "";
          console.log(`spot checks: ${run.findings.length} disagreements (${run.compared.feed} feed passes, ${run.compared.messages} messages with hours${skipped})`);
          for (const f of run.findings) console.log(`spot check ${f.check}: ${f.name}: vegmcp ${f.ours}, Vegvesen ${f.theirs}`);
          await reportFindings(run.findings);
        } catch (err) {
          await report(err, "spot-check");
        }
        // A warning line for each skipped check, and the run's counts in Sentry (spot_check.skipped counts the skips).
        await reportRun(run, started).catch((err) => console.error("spot checks: report failed", err));
        // The database is awake now: write this instance's usage counts too (agent/lib/usage.ts).
        const { writeUsageIfDue, usage } = await import("../lib/usage");
        writeUsageIfDue(undefined, true);
        await usage.writing;
      })(),
    );
  },
});

/** Logs a failed run and sends it to Sentry when monitoring is on. */
async function report(err: unknown, job: string) {
  console.error(`${job}: run failed`, err);
  const { getMonitor } = await import("../lib/monitoring");
  const monitor = await getMonitor();
  if (monitor) {
    const Sentry = await import("@sentry/node");
    Sentry.captureException(err, { tags: { job } });
    await monitor.flush();
  }
}
