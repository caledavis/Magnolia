import type { DocumentFolder, TextSource } from '../models/types'

/** What the Documents pane lists, and where. Documents are in the order of
 *  `sources` and folders in that of `folders`; a folder's `docsAbove` says
 *  where it goes among the documents beside it. */
export interface DocumentTree {
  sources: TextSource[]
  folders: DocumentFolder[]
  sourceFolder: Record<string, string>
}

export type PaneRow = { source: TextSource; folder?: undefined } | { folder: DocumentFolder; source?: undefined }
export const rowGuid = (row: PaneRow): string => (row.folder ?? row.source).guid

/** The rows directly inside each folder (null: the top level), in order. */
export function rowsByFolder({ sources, folders, sourceFolder }: DocumentTree): Map<string | null, PaneRow[]> {
  const docs = groupBy(sources, (s) => sourceFolder[s.guid] ?? null)
  const inside = groupBy(folders, (f) => f.parentGuid)
  const result = new Map<string | null, PaneRow[]>()
  for (const parent of new Set([...docs.keys(), ...inside.keys()])) {
    const own = docs.get(parent) ?? []
    // Stable: folders at the same place stay in their own order.
    const placed = [...(inside.get(parent) ?? [])].sort((a, b) => (a.docsAbove ?? 0) - (b.docsAbove ?? 0))
    const rows: PaneRow[] = []
    let next = 0
    own.forEach((source, i) => {
      while (next < placed.length && (placed[next].docsAbove ?? 0) <= i) rows.push({ folder: placed[next++] })
      rows.push({ source })
    })
    while (next < placed.length) rows.push({ folder: placed[next++] })
    result.set(parent, rows)
  }
  return result
}

function groupBy<T>(items: T[], keyOf: (item: T) => string | null): Map<string | null, T[]> {
  const groups = new Map<string | null, T[]>()
  for (const item of items) {
    const group = groups.get(keyOf(item))
    if (group) group.push(item)
    else groups.set(keyOf(item), [item])
  }
  return groups
}

/** A folder with this many documents above it. */
export function withDocsAbove(folder: DocumentFolder, docsAbove: number): DocumentFolder {
  if ((folder.docsAbove ?? 0) === docsAbove) return folder
  const { docsAbove: _was, ...rest } = folder
  void _was
  return docsAbove > 0 ? { ...rest, docsAbove } : rest
}

/** `after`, in which documents have been removed or changed folder, with
 *  each folder still below the documents it was below in `before`. */
export function keepingPlaces(before: DocumentTree, after: DocumentTree): DocumentTree {
  const parentOf = new Map(after.folders.map((f) => [f.guid, f.parentGuid]))
  const docsNow = groupBy(after.sources, (s) => after.sourceFolder[s.guid] ?? null)
  const places = new Map<string, number>()
  for (const [parent, rows] of rowsByFolder(before)) {
    const now = new Map((docsNow.get(parent) ?? []).map((s, i) => [s.guid, i]))
    let docsAbove = 0
    for (const row of rows) {
      if (row.source) docsAbove = Math.max(docsAbove, (now.get(row.source.guid) ?? -1) + 1)
      else if (parentOf.get(row.folder.guid) === parent) places.set(row.folder.guid, docsAbove)
    }
  }
  const folders = after.folders.map((f) => withDocsAbove(f, places.get(f.guid) ?? 0))
  return { ...after, folders: folders.every((f, i) => f === after.folders[i]) ? after.folders : folders }
}

/** The tree with a document or folder moved to just before or after another,
 *  into whichever folder that's in. Whether it may go there is the caller's
 *  to check. */
export function placeNear(tree: DocumentTree, guid: string, siblingGuid: string, position: 'before' | 'after'): DocumentTree {
  const sibling = tree.folders.find((f) => f.guid === siblingGuid)
  const parent = sibling ? sibling.parentGuid : tree.sourceFolder[siblingGuid] ?? null
  let moved: DocumentTree
  if (tree.folders.some((f) => f.guid === guid)) {
    moved = { ...tree, folders: tree.folders.map((f) => (f.guid === guid ? { ...f, parentGuid: parent } : f)) }
  } else {
    const { [guid]: _was, ...sourceFolder } = tree.sourceFolder
    void _was
    if (parent) sourceFolder[guid] = parent
    moved = keepingPlaces(tree, { ...tree, sourceFolder })
  }
  const all = rowsByFolder(moved).get(parent) ?? []
  const row = all.find((r) => rowGuid(r) === guid)
  const rows = all.filter((r) => r !== row)
  const at = rows.findIndex((r) => rowGuid(r) === siblingGuid)
  if (!row || at < 0) return tree
  rows.splice(position === 'before' ? at : at + 1, 0, row)

  // Those beside each other swap places in the project's lists; everything
  // else in them stays where it is.
  let docsAbove = 0
  const docs: TextSource[] = []
  const folders: DocumentFolder[] = []
  for (const r of rows) {
    if (r.source) { docs.push(r.source); docsAbove++ } else folders.push(withDocsAbove(r.folder, docsAbove))
  }
  return {
    sources: refill(moved.sources, docs),
    folders: refill(moved.folders, folders),
    sourceFolder: moved.sourceFolder
  }
}

/** `list` with the places `items` hold in it filled by them in their order. */
function refill<T extends { guid: string }>(list: T[], items: T[]): T[] {
  const guids = new Set(items.map((i) => i.guid))
  let next = 0
  return list.map((x) => (guids.has(x.guid) ? items[next++] : x))
}
