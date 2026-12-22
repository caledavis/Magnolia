import { paneComparator, sortUnder, type ChildSorts, type NameSort } from './pane-sort'

/** Documents, or folders, so that those in each folder are in the order the
 *  Documents pane lists them. `folderOf` gives the folder each is in (null:
 *  the top level). (A notebook's notes aren't sorted: they're always newest
 *  first.) */
export function sortForPane<T extends { name: string }>(
  items: T[],
  folderOf: (item: T) => string | null,
  sort: NameSort,
  childSorts: ChildSorts<NameSort>
): T[] {
  const groups = new Map<string | null, T[]>()
  for (const item of items) {
    const folder = folderOf(item)
    const group = groups.get(folder)
    if (group) group.push(item)
    else groups.set(folder, [item])
  }
  return [...groups].flatMap(([folder, group]) => {
    const own = sortUnder(folder, sort, childSorts)
    return own === 'manual' ? group : group.sort(paneComparator<T>(own))
  })
}
