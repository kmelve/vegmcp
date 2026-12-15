// The order of the pass list on the 404 page before the visitor shares a position: a fixed
// selection of well-known mountain passes first (spread over the south, west and north, so the
// list isn't all one region), then the rest by name. It is only a selection, not a ranking: the
// page doesn't say they are the most used.

export const LOST_SELECTION = [
  "Haukelifjell",
  "Hardangervidda",
  "Filefjell",
  "Hemsedalsfjellet",
  "Strynefjellet",
  "Saltfjellet",
];

const key = (name: string) => name.toLocaleLowerCase("nb");

export function orderForLost<T extends { name: string }>(items: T[]): T[] {
  const rank = (name: string) => {
    const i = LOST_SELECTION.findIndex((s) => key(name).startsWith(key(s)));
    return i === -1 ? LOST_SELECTION.length : i;
  };
  return [...items].sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name, "nb"));
}
