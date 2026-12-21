// Prints vegmcp's usage counts for the last few days: most asked-about passes, roads and
// tunnels, calls per client, visitors per day, why people ask (intent) and requests per MCP method.
// See agent/lib/usage.ts.
//   npm run usage -- [days]
// Reads DATABASE_URL from .env.local or .env. Assistants only; vegmcp.no's own pages are left out,
// and so are the scripted clients in web/src/lib/stats.ts, which get a table of their own at the end.
// The same views (usage_top_items, usage_by_client, usage_visitors_per_day, usage_intents) work
// in Neon's SQL editor.

import postgres from "postgres";
import { SCRIPTED_CLIENTS } from "../web/src/lib/stats";

const days = Math.max(1, Math.min(90, Number(process.argv[2] ?? 7) || 7));
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL (in .env.local) to the history database.");
  process.exit(1);
}
const sql = postgres(url, { max: 1, prepare: false, idle_timeout: 5, connect_timeout: 15 });
const since = sql`current_date - ${days - 1}::int`;
// Scripted clients (web/src/lib/stats.ts) are left out of every table and counted on their own at the end.
const real = sql`client <> all(${sql.array([...SCRIPTED_CLIENTS])})`;

const table = (title: string, rows: Record<string, unknown>[]) => {
  console.log(`\n${title}`);
  if (!rows.length) return console.log("  (nothing yet)");
  console.table(rows);
};

try {
  table(
    `Most asked-about passes, roads and tunnels, last ${days} days`,
    await sql`select item_kind as kind, item as name, sum(calls)::int as calls, count(distinct (day, visitor))::int as visitor_days
      from usage_calls where source = 'assistant' and item not like '(%' and ${real} and day >= ${since}
      group by item_kind, item order by calls desc limit 25`,
  );
  table(
    "Calls per client",
    await sql`select client, sum(calls)::int as calls, sum(visitors)::int as visitor_days
      from usage_by_client where ${real} and day >= ${since} group by client order by calls desc limit 20`,
  );
  table("Visitors and calls per day", await sql`select day::text, count(distinct visitor)::int as visitors, sum(calls)::int as calls
    from usage_calls where source = 'assistant' and ${real} and day >= ${since} group by day order by day`);
  table(
    "Why people ask (intent)",
    await sql`select intent, sum(calls)::int as calls from usage_calls where source = 'assistant' and ${real} and day >= ${since} group by intent order by calls desc`,
  );
  table(
    "Calls per tool",
    await sql`select tool, sum(calls)::int as calls from usage_calls where source = 'assistant' and ${real} and day >= ${since} group by tool order by calls desc`,
  );
  table(
    "Requests per MCP method (all of them, events and tools/list included)",
    await sql`select method, detail, sum(requests)::int as requests, sum(visitors)::int as visitor_days
      from usage_methods_by_client where ${real} and day >= ${since} group by method, detail order by requests desc limit 25`,
  );
  table(
    "Requests per client and method",
    await sql`select client, method, sum(requests)::int as requests, sum(visitors)::int as visitor_days
      from usage_methods_by_client where ${real} and day >= ${since} group by client, method order by requests desc limit 25`,
  );
  table(
    "Conversations per client (an Mcp-Session-Id vegmcp handed out)",
    await sql`select client, sum(conversations)::int as conversations, sum(with_tool_calls)::int as with_tool_calls, coalesce(sum(tool_calls), 0)::int as tool_calls
      from usage_conversations where ${real} and day >= ${since} group by client order by conversations desc limit 20`,
  );
  table(
    "Most common tool orders in a conversation",
    await sql`select tools, count(*)::int as conversations from usage_session_tools where ${real} and day >= ${since} group by tools order by conversations desc limit 15`,
  );
  table(
    "Client versions seen",
    await sql`select client, client_version as version, count(distinct visitor)::int as visitor_days from usage_sessions where ${real} and day >= ${since} group by client, client_version order by visitor_days desc limit 20`,
  );
  table(
    `Scripted clients, left out of every table above (${SCRIPTED_CLIENTS.join(", ")})`,
    await sql`select client, sum(calls)::int as calls, sum(visitors)::int as visitor_days
      from usage_by_client where client = any(${sql.array([...SCRIPTED_CLIENTS])}) and day >= ${since} group by client order by calls desc`,
  );
} finally {
  await sql.end({ timeout: 5 });
}
