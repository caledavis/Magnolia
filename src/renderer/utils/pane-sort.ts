/**
 * The orders the Codes and Documents panes can be listed in. Sorting only
 * changes how a pane lists things: 'manual' is the project's own order, as
 * arranged by dragging, and no sort ever changes it.
 */
import { useCallback, useState } from 'react'
import { compareText } from '../i18n'

/** By name only: the Documents pane's. */
export const NAME_SORTS = ['manual', 'alphabetical', 'reverse'] as const
export type NameSort = (typeof NAME_SORTS)[number]
/** And by frequency: the Codes pane's. */
export const PANE_SORTS = [...NAME_SORTS, 'frequency'] as const
export type PaneSort = (typeof PANE_SORTS)[number]

/** Compares two things for a sort other than 'manual'. Frequency is highest
 *  first, and alphabetical where counts are equal. */
export function paneComparator<T extends { name: string }>(
  sort: Exclude<PaneSort, 'manual'>,
  countOf: (item: T) => number = () => 0
): (a: T, b: T) => number {
  return (a, b) => {
    if (sort === 'reverse') return compareText(b.name, a.name)
    return (sort === 'frequency' ? countOf(b) - countOf(a) : 0) || compareText(a.name, b.name)
  }
}

/** Parents (codes or folders, by guid) whose own children have been given an
 *  order of their own. */
export type ChildSorts<S extends PaneSort = PaneSort> = Readonly<Record<string, S>>

/** The order of the things directly under `parent` (null: the top level):
 *  its own if it has one, or else the pane's. */
export function sortUnder<S extends PaneSort>(parent: string | null, sort: S, childSorts: ChildSorts<S>): S {
  return (parent !== null && Object.hasOwn(childSorts, parent) ? childSorts[parent] : undefined) ?? sort
}

function read(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}
function write(key: string, value: string): void {
  try { localStorage.setItem(key, value) } catch { /* not kept */ }
}

/** A pane's chosen sorts, each one of `sorts`, kept on this computer (under
 *  `key`) rather than in the project: the whole pane's, and those of single
 *  parents' children. Choosing one for the whole pane applies to everything
 *  in it, so it clears the others. */
export function usePaneSort<S extends PaneSort>(key: string, sorts: readonly (S | 'manual')[]): {
  sort: S | 'manual'
  setSort: (sort: S | 'manual') => void
  childSorts: ChildSorts<S | 'manual'>
  setChildSort: (parent: string, sort: S | 'manual') => void
} {
  type Sort = S | 'manual'
  const childKey = `${key}-children`
  const [sort, setSortState] = useState<Sort>(() => {
    const stored = read(key)
    return sorts.find((s) => s === stored) ?? 'manual'
  })
  const [childSorts, setChildSorts] = useState<ChildSorts<Sort>>(() => {
    try {
      const stored = Object.entries(JSON.parse(read(childKey) ?? '{}') ?? {})
      return Object.fromEntries(stored.filter(([, s]) => (sorts as readonly unknown[]).includes(s))) as ChildSorts<Sort>
    } catch { return {} }
  })
  const setSort = useCallback((next: Sort) => {
    setSortState(next)
    setChildSorts({})
    write(key, next)
    write(childKey, '{}')
  }, [key, childKey])
  const setChildSort = useCallback((parent: string, next: Sort) => {
    const all = { ...childSorts, [parent]: next }
    setChildSorts(all)
    write(childKey, JSON.stringify(all))
  }, [childKey, childSorts])
  return { sort, setSort, childSorts, setChildSort }
}
