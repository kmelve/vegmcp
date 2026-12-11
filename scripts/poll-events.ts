// Polls the MCP Events extension like a client would, and prints each status change.
//   npm run events -- [endpoint] [pass.status_changed|tunnel.status_changed] [state,state]
// Defaults: https://vegmcp.no/mcp, pass.status_changed, every state. Stop with Ctrl+C.

const [url = "https://vegmcp.no/mcp", name = "pass.status_changed", states] = process.argv.slice(2);
const args = states ? { states: states.split(",") } : {};
let id = 0;

async function rpc(method: string, params?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-method": method,
      ...(method === "events/poll" ? { "mcp-name": name } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
  });
  const body = await res.json();
  if (body.error) throw new Error(`${method}: ${body.error.code} ${body.error.message}`);
  return body.result;
}

const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "poll-events", version: "1" } });
console.log("events extension advertised:", Boolean(init.capabilities?.extensions?.["io.modelcontextprotocol/events"]));
const { events } = await rpc("events/list");
console.log("event types:", events.map((e: { name: string }) => e.name).join(", "));

let cursor: string | null = null;
for (;;) {
  const r = await rpc("events/poll", { name, arguments: args, cursor });
  for (const e of r.events) console.log(e.timestamp, `${e.data.name} (${e.data.road}): ${e.data.from ?? "?"} -> ${e.data.to}`);
  if (r.truncated) console.log("(some events were skipped)");
  cursor = r.cursor;
  const wait = r.hasMore ? 0 : r.nextPollMs;
  if (wait) console.log(`${new Date().toISOString()} polled, cursor ${cursor}, next poll in ${wait / 1000}s`);
  await new Promise((done) => setTimeout(done, wait));
}
