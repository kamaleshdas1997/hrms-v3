/** Each person's manager, by id. Missing or null means nobody is above them. */
export type ManagerOf = ReadonlyMap<string, string | null>;

/** Returns the people in a loop of managers, or null when there is none. */
export function findLoop(managerOf: ManagerOf): string[] | null {
  const safe = new Set<string>();
  for (const start of managerOf.keys()) {
    const path: string[] = [];
    let current: string | null | undefined = start;
    while (current && !safe.has(current)) {
      const seenAt = path.indexOf(current);
      if (seenAt >= 0) return path.slice(seenAt);
      path.push(current);
      current = managerOf.get(current);
    }
    for (const id of path) safe.add(id);
  }
  return null;
}
