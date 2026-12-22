import type { Code } from '../models/types'
import { paneComparator, sortUnder, type ChildSorts, type PaneSort } from './pane-sort'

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

/** A code tree in the order asked for, for display: the project's own order
 *  isn't touched. Subcodes stay under their parent, sorted among themselves
 *  (in their parent's own order, if it has one in `childSorts`). Frequency is
 *  each code's own count (not its subcodes'), highest first, and
 *  alphabetical where counts are equal. */
export function sortCodeTree(codes: Code[], sort: PaneSort, counts: Map<string, number>, childSorts: ChildSorts = {}): Code[] {
  if (sort === 'manual' && Object.keys(childSorts).length === 0) return codes
  const sorted = (list: Code[], parent: string | null): Code[] => {
    const own = sortUnder(parent, sort, childSorts)
    const result = list.map((c) => (c.children.length > 0 ? { ...c, children: sorted(c.children, c.guid) } : c))
    return own === 'manual' ? result : result.sort(paneComparator<Code>(own, (c) => counts.get(c.guid) ?? 0))
  }
  return sorted(codes, null)
}

/** The guid of the code a code is directly under, null at the top level (or
 *  if it isn't there). */
export function parentGuidOf(codes: Code[], guid: string): string | null {
  return flattenCodes(codes).find((c) => c.children.some((child) => child.guid === guid))?.guid ?? null
}
