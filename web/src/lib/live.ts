// The road pages' live data: the same tool an assistant calls, run inside the page's own
// function (agent/lib/tools-run.ts) rather than through this deployment's /mcp, so a page
// view costs no /mcp request and the /mcp rate limit never refuses a page.
import { runTool, type ToolName } from "../../../agent/lib/tools-run";

type Runner = (name: ToolName, input: Record<string, unknown>) => Promise<unknown>;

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
