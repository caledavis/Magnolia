import type { Code } from '../models/types'
import { paneComparator, type PaneSort } from './pane-sort'

/** Every code in a code tree, depth first (each code before its children). */
export function flattenCodes(codes: Code[]): Code[] {
  const result: Code[] = []
  for (const code of codes) {
    result.push(code)
    result.push(...flattenCodes(code.children))
  }
  return result
}

/** As flattenCodes, with each code's depth (0 at the top level), for
 *  indented lists. */
export function flattenCodesWithDepth(codes: Code[], depth = 0): { code: Code; depth: number }[] {
  const result: { code: Code; depth: number }[] = []
  for (const code of codes) {
    result.push({ code, depth })
    result.push(...flattenCodesWithDepth(code.children, depth + 1))
  }
  return result
}

/** A code tree sorted at every level: subcodes stay under their parent,
 *  sorted among themselves. Frequency is each code's own count (not its
 *  subcodes'), highest first, and alphabetical where counts are equal. The
 *  same array if it was already in that order. */
export function sortCodeTree(codes: Code[], sort: PaneSort, counts: ReadonlyMap<string, number>): Code[] {
  return sortCodeList(
    mapChanged(codes, (c) => {
      const children = sortCodeTree(c.children, sort, counts)
      return children === c.children ? c : { ...c, children }
    }),
    sort,
    counts
  )
}

/** As sortCodeTree, but only the codes directly under `parentGuid`. */
export function sortSubcodes(codes: Code[], parentGuid: string, sort: PaneSort, counts: ReadonlyMap<string, number>): Code[] {
  return mapChanged(codes, (c) => {
    const children = c.guid === parentGuid
      ? sortCodeList(c.children, sort, counts)
      : sortSubcodes(c.children, parentGuid, sort, counts)
    return children === c.children ? c : { ...c, children }
  })
}

/** One level, its codes' own subcodes left as they are. */
function sortCodeList(codes: Code[], sort: PaneSort, counts: ReadonlyMap<string, number>): Code[] {
  return sameOr(codes, [...codes].sort(paneComparator<Code>(sort, (c) => counts.get(c.guid) ?? 0)))
}

const mapChanged = (codes: Code[], fn: (code: Code) => Code): Code[] => sameOr(codes, codes.map(fn))
const sameOr = (before: Code[], after: Code[]): Code[] => (after.every((c, i) => c === before[i]) ? before : after)

/** How far to indent each code's row in an analysis table: by the number
 *  of its ancestors that are rows there too, so a subcode whose parent
 *  isn't included isn't indented. */
export function codeRowDepths(
  codeGuids: string[],
  codeMap: Map<string, { parentGuid?: string }>
): number[] {
  const present = new Set(codeGuids)
  return codeGuids.map((cg) => {
    let depth = 0
    let parentGuid = codeMap.get(cg)?.parentGuid
    while (parentGuid) {
      if (present.has(parentGuid)) depth++
      parentGuid = codeMap.get(parentGuid)?.parentGuid
    }
    return depth
  })
}
