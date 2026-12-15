// What the share cards need beyond the counts (lib/stats-cards.ts): each pass's and tunnel's road
// number, for its sign, and the height profile of the passes a card draws, for its graph.
import { PASSES } from "../../../agent/lib/passes";
import type { Stats } from "./stats";
import { listItems } from "./roads";
import { profileNames, type CardContext } from "./stats-cards";

type Profile = NonNullable<ReturnType<NonNullable<CardContext["profileOf"]>>>;

/**
 * Road numbers come from the change log (the same names the counts use) and the curated pass
 * list. Profiles come from `loadProfile`, one call per pass a card draws, run side by side; a pass
 * without one keeps the plain ridge.
 */
export async function cardContext(stats: Stats, loadProfile: (name: string) => Promise<Profile | undefined>): Promise<CardContext> {
  const [passes, tunnels, profiles] = await Promise.all([
    listItems("pass"),
    listItems("tunnel"),
    Promise.all(profileNames(stats).map(async (name) => [name, await loadProfile(name).catch(() => undefined)] as const)),
  ]);
  const roads = new Map<string, string>();
  for (const p of PASSES) roads.set(`pass|${p.name}`, p.road);
  for (const i of [...passes, ...tunnels]) if (i.road) roads.set(`${i.kind}|${i.name}`, i.road);
  const byName = new Map(profiles.filter((e): e is readonly [string, Profile] => !!e[1]));
  return { roadOf: (kind, name) => roads.get(`${kind}|${name}`), profileOf: (name) => byName.get(name) };
}
