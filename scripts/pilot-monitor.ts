// Optional Sentry Cron monitor for the pilot reader. With SENTRY_DSN in the reader's
// .env.local, each run checks in with Sentry. Sentry opens an issue (and emails you,
// with its default alert) when two runs in a row fail or don't happen at all, which is
// before vegmcp.no starts calling the data out of date at 45 minutes. A failed run
// also sends its error, so the log on the reader's machine isn't the only record.
// Without SENTRY_DSN nothing is loaded or sent.
export const PILOT_MONITOR_SLUG = "vegmcp-pilot";

export const PILOT_MONITOR_CONFIG = {
  schedule: { type: "interval", value: 15, unit: "minute" },
  checkinMargin: 5, // minutes late before a run counts as missed
  maxRuntime: 10, // minutes a run may take (two pages, each waiting up to 90 s to load and 90 s for its list, plus the upload)
  failureIssueThreshold: 2,
  recoveryThreshold: 1,
} as const;

export interface PilotMonitorOptions {
  dsn?: string;
  /** For tests: where envelopes go instead of Sentry. */
  transport?: unknown;
}

export async function withPilotMonitor<T>(run: () => Promise<T>, options: PilotMonitorOptions = {}): Promise<T> {
  const dsn = options.dsn?.trim();
  if (!dsn) return run();
  const Sentry = await import("@sentry/node");
  Sentry.init({
    dsn,
    environment: "pilot",
    tracesSampleRate: 0,
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    ...(options.transport ? { transport: options.transport as never } : {}),
  });
  try {
    return await Sentry.withMonitor(
      PILOT_MONITOR_SLUG,
      async () => {
        try {
          return await run();
        } catch (err) {
          Sentry.captureException(err, { tags: { pilot: "read" } });
          throw err;
        }
      },
      { ...PILOT_MONITOR_CONFIG, schedule: { ...PILOT_MONITOR_CONFIG.schedule } },
    );
  } finally {
    await Sentry.flush(5000);
  }
}
