// The road pages' live data: the same tool an assistant calls, run inside the page's own
// function (agent/lib/tools-run.ts) rather than through this deployment's /mcp, so a page
// view costs no /mcp request and the /mcp rate limit never refuses a page.
import { runTool, type ToolName } from "../../../agent/lib/tools-run";

export type Runner = (name: ToolName, input: Record<string, unknown>) => Promise<unknown>;

/** A tool's answer, or null when it fails or takes longer than timeoutMs. The page then does without it. */
export async function callTool(name: ToolName, input: Record<string, unknown>, timeoutMs: number, run: Runner = runTool): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([run(name, input), new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), timeoutMs)))]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The longest a page waits for one part that has never been fetched before. A cold read of Statens vegvesen takes 3 to 10 seconds. */
export const PATIENT_MS = 15_000;
/** After a part didn't come even then, pages from this instance go back to the short wait for a while. */
const GIVE_UP_MS = 60_000;
let gaveUpAt = 0;

/**
 * callTool for a pass or tunnel page, which would rather be slow once than half empty. After
 * timeoutMs it asks hasKept for an earlier copy to show instead. With no copy it goes on waiting
 * for the same call, up to maxMs in all. That is for the first reader after a new deployment or
 * after a pass was added: from then on there is a copy.
 */
export async function callToolPatiently(
  name: ToolName,
  input: Record<string, unknown>,
  timeoutMs: number,
  hasKept: () => Promise<boolean>,
  run: Runner = runTool,
  maxMs = PATIENT_MS,
): Promise<unknown> {
  const started = Date.now();
  const call = Promise.resolve()
    .then(() => run(name, input))
    .then((value) => ({ value }), () => ({ value: null as unknown }));
  const within = async (ms: number) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([call, new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), Math.max(0, ms))))]);
    } finally {
      clearTimeout(timer);
    }
  };
  const soon = await within(timeoutMs);
  if (soon) return soon.value;
  if (Date.now() - gaveUpAt < GIVE_UP_MS || (await hasKept())) return null;
  const late = await within(maxMs - (Date.now() - started));
  if (!late) gaveUpAt = Date.now();
  return late?.value ?? null;
}

/** For tests. */
export function resetPatience() {
  gaveUpAt = 0;
}
