import { paneComparator, type NameSort } from './pane-sort'

/** Documents, or folders, with those in each folder sorted by name.
 *  `folderOf` gives the folder each is in (null: the top level), or
 *  undefined for one to leave where it is. Each folder's items change places
 *  only among themselves. The same array if that changes nothing. */
export function sortWithinFolders<T extends { name: string }>(
  items: T[],
  folderOf: (item: T) => string | null | undefined,
  sort: NameSort
): T[] {
  const places = new Map<string | null, number[]>()
  items.forEach((item, i) => {
    const folder = folderOf(item)
    if (folder === undefined) return
    const group = places.get(folder)
    if (group) group.push(i)
    else places.set(folder, [i])
  })
  const result = [...items]
  for (const group of places.values()) {
    const sorted = group.map((i) => items[i]).sort(paneComparator<T>(sort))
    group.forEach((place, i) => { result[place] = sorted[i] })
  }
  return result.every((item, i) => item === items[i]) ? items : result
}
