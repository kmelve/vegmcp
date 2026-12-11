// Optional monitoring of /mcp with Sentry: which tools are called, how long they
// take and which fail, plus a report_problem tool agents can use to say what got
// in their way. It stays off unless SENTRY_DSN is set. Without it, Sentry isn't
// even loaded, the server has the same six tools as before and nothing is sent.
//
// Tool inputs and outputs are not recorded, nor are IP addresses, headers or
// cookies. Errors in what the caller asked for (InputError) are not reported.
// Vercel's own health checks (/_vercel/ping and the like) are not traced. Requests the
// MCP transport turns away as malformed (a browser opening /mcp, a client that doesn't
// accept event streams) get their 4xx answer as before but aren't reported as errors.
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InputError } from "./errors";

export const FEEDBACK_TOOL = "report_problem";

export interface Monitor {
  /** Adds Sentry's MCP spans and the report_problem tool to a server, before it connects. */
  instrument(server: McpServer): void;
  /** Runs one request in its own scope. */
  run<T>(request: Request, fn: () => Promise<T>): Promise<T>;
  /** Sends what is queued. Hand it to waitUntil so the answer isn't held up. */
  flush(): Promise<boolean>;
}

export interface MonitorOptions {
  /** For tests: where events go instead of Sentry. */
  transport?: unknown;
}

let ready: Promise<Monitor | null> | undefined;

/** The monitor for this process, or null when SENTRY_DSN isn't set or Sentry fails to start. */
export function getMonitor(): Promise<Monitor | null> {
  ready ??= startMonitor(process.env.SENTRY_DSN?.trim(), {}).catch((err) => {
    console.error("Sentry didn't start; /mcp carries on without monitoring.", err);
    return null;
  });
  return ready;
}

/** Requests that aren't traced: Vercel's own checks, which can arrive several times a second. */
export function isIgnoredPath(urlPath: string): boolean {
  return urlPath === "/_vercel" || urlPath.startsWith("/_vercel/");
}

// Messages the MCP SDK's HTTP transport reports for requests it answers with a 4xx.
const CLIENT_PROTOCOL_ERROR = /^(Not Acceptable|Unsupported Media Type|Method not allowed|Bad Request|Invalid Request|Parse error|Conflict|Session not found|Invalid event ID)\b/;

/** True for an event that only says a client sent a request the MCP transport turned away. */
export function isClientProtocolError(event: { exception?: { values?: Array<{ value?: string; mechanism?: { type?: string } }> } }): boolean {
  const ex = event.exception?.values?.at(-1);
  return ex?.mechanism?.type === "auto.ai.mcp_server" && CLIENT_PROTOCOL_ERROR.test(ex.value ?? "");
}

function sampleRate(): number {
  const n = Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 1);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : 1;
}

export async function startMonitor(dsn: string | undefined, options: MonitorOptions = {}): Promise<Monitor | null> {
  if (!dsn) return null;
  const [Sentry, { addFeedbackTool, shouldHintFeedback }] = await Promise.all([import("@sentry/node"), import("@sentry/mcp")]);
  Sentry.init({
    dsn,
    environment: process.env.VERCEL_ENV ?? "development",
    release: process.env.VERCEL_GIT_COMMIT_SHA || undefined,
    tracesSampleRate: sampleRate(),
    integrations: [Sentry.httpIntegration({ ignoreIncomingRequests: (urlPath) => isIgnoredPath(urlPath) })],
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
    },
    beforeSend: (event, hint) => (hint.originalException instanceof InputError || isClientProtocolError(event) ? null : event),
    ...(options.transport ? { transport: options.transport as never } : {}),
  });
  return {
    instrument(server) {
      Sentry.wrapMcpServerWithSentry(server, { recordInputs: false, recordOutputs: false });
      addFeedbackTool(server, {
        name: FEEDBACK_TOOL,
        serverName: "vegmcp",
        // Point the agent at report_problem when a tool fails on our side, not when the
        // request itself was wrong (an unknown pass, a road number that can't be read).
        errorHints: (ctx) => shouldHintFeedback(ctx) && !(ctx.errors.at(-1) instanceof InputError),
      });
      // A plain title and explicit hints for app directories. It writes (a short note to our
      // own Sentry project), destroys nothing and reaches nothing outside it, so not open world.
      type Updatable = { update?: (u: { title: string; annotations: Record<string, unknown> }) => void };
      (server as unknown as { _registeredTools?: Record<string, Updatable> })._registeredTools?.[FEEDBACK_TOOL]?.update?.({
        title: "Report a problem",
        annotations: { title: "Report a problem", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      });
    },
    run(request, fn) {
      return Sentry.withIsolationScope((scope) => {
        const agent = request.headers.get("user-agent");
        if (agent) scope.setTag("user_agent", agent.slice(0, 100));
        return fn();
      });
    },
    flush: () => Sentry.flush(2000),
  };
}

/** For tests: use this monitor (or none) instead of the one SENTRY_DSN gives. */
export function setMonitor(monitor: Monitor | null): void {
  ready = Promise.resolve(monitor);
}
