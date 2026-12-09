// One read of the vegvesen.no pass list through the temporary pilot source.
// Run on your own machine: npm run smoke:web (needs Playwright, see README).
import { loadWebPassRows, toWebPasses } from "../agent/lib/web-source";

const passes = toWebPasses(await loadWebPassRows());
const notOpen = passes.filter((p) => p.effect);
console.log(`${passes.length} passes read, ${notOpen.length} with something to report, ${passes.filter((p) => !p.roadId).length} with an unreadable road number.`);
for (const p of notOpen) console.log(`- ${p.roadId ?? p.road} ${p.name}: ${[p.status, ...p.notes].join(". ")}`);
console.log("Kilde: Statens vegvesen, vegvesen.no/trafikk");
