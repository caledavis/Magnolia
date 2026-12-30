/**
 * The orders the Codes and Documents panes can be put in. Sorting is a
 * one-off change to the project's own order, just as dragging is: nothing
 * stays sorted afterwards, and Undo takes it back.
 */
import { compareText } from '../i18n'

/** By name only: the Documents pane's. */
export const NAME_SORTS = ['alphabetical', 'reverse'] as const
export type NameSort = (typeof NAME_SORTS)[number]
/** And by frequency: the Codes pane's. */
export const PANE_SORTS = [...NAME_SORTS, 'frequency'] as const
export type PaneSort = (typeof PANE_SORTS)[number]

/** Compares two things for a sort. Frequency is highest first, and
 *  alphabetical where counts are equal. */
export function paneComparator<T extends { name: string }>(
  sort: PaneSort,
  countOf: (item: T) => number = () => 0
): (a: T, b: T) => number {
  return (a, b) => {
    if (sort === 'reverse') return compareText(b.name, a.name)
    return (sort === 'frequency' ? countOf(b) - countOf(a) : 0) || compareText(a.name, b.name)
  }
}
