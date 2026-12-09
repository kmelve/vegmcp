// Live check against Statens vegvesen. Needs DATEX_USERNAME and DATEX_PASSWORD.
// Prints what the parser found, so you can see whether the DATEX layout
// matches what this code expects before you deploy.
import { getMessages } from "../agent/lib/datex";
import { passStatus } from "../agent/lib/queries";

const snap = await getMessages();
const byType = new Map<string, number>();
const byEffect = new Map<string, number>();
let withRoad = 0, withPoints = 0, withText = 0;
for (const m of snap.messages) {
  byType.set(m.recordType, (byType.get(m.recordType) ?? 0) + 1);
  byEffect.set(m.effect, (byEffect.get(m.effect) ?? 0) + 1);
  if (m.roads.length) withRoad++;
  if (m.points.length) withPoints++;
  if (m.text) withText++;
}
const n = snap.messages.length || 1;
console.log(`records: ${snap.messages.length}`);
console.log(`with road number: ${Math.round((withRoad / n) * 100)}%, with coordinates: ${Math.round((withPoints / n) * 100)}%, with Norwegian text: ${Math.round((withText / n) * 100)}%`);
console.log("record types:", Object.fromEntries(byType));
console.log("effects:", Object.fromEntries(byEffect));
const passes = await passStatus({});
console.table(passes.passes.map((p) => ({ pass: p.name, road: p.road, state: p.state, messages: p.messages.length })));
console.log("sample:", JSON.stringify(snap.messages.find((m) => m.effect === "convoy") ?? snap.messages[0], null, 2));
