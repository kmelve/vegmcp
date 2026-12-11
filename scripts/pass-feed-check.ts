// Live check of Statens vegvesen's DATEX II 3.6 mountain pass feed.
// Needs DATEX_USERNAME and DATEX_PASSWORD; with BLOB_READ_WRITE_TOKEN too, it
// also counts how many of the pilot's passes the feed covers.
export {};
process.env.VEGMCP_PASS_SOURCE = "datex";
const { getMessages } = await import("../agent/lib/datex");

const snap = await getMessages();
const feed = snap.passFeed;
if (!feed) throw new Error("The DATEX pass feed wasn't read. Check DATEX_USERNAME and DATEX_PASSWORD.");
if ("error" in feed) throw new Error(`The DATEX pass feed failed: ${feed.error}`);
const passes = snap.web?.passes ?? [];
const fromFeed = passes.filter((p) => p.source === "datex");
const fromPilot = passes.filter((p) => p.source !== "datex");
console.log(`read at ${new Date(feed.fetchedAt).toISOString()}`);
console.log(`passes from the DATEX feed: ${fromFeed.length}`);
console.log(`passes only the pilot has: ${fromPilot.length}`);
if (fromPilot.length) console.log(" ", fromPilot.map((p) => p.name).sort().join(", "));
console.table(fromFeed.map((p) => ({ pass: p.name, road: p.road, status: p.status, heavy: p.heavyVehicles ?? "", closure6h: p.forecast?.closureRiskPercent ?? "" })));
