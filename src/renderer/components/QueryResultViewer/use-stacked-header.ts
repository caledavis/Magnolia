/**
 * Query Results' header (the pane's and the popped-out window's): the
 * title, its buttons, then the pop-out/in and close icons, on one row when
 * they fit. When the buttons don't fit beside the title, the header
 * stacks: the title and icons stay on top and the buttons go on a row of
 * their own beneath (wrapping, if even that's too narrow), each keeping
 * its label on one line. CSS can't tell when that is (it depends on the
 * language and on which buttons show), so this measures.
 */
import { useLayoutEffect, useState, type RefObject } from 'react'

/** Room the title keeps beside the buttons before the header stacks. */
const TITLE_ROOM = 160

/** `shown`: whether the buttons are there now (measured again when they come). */
export function useStackedHeader(header: RefObject<HTMLElement | null>, actions: RefObject<HTMLElement | null>, shown: boolean): boolean {
  const [stacked, setStacked] = useState(false)
  useLayoutEffect(() => {
    const h = header.current
    const a = actions.current
    if (!h || !a) { setStacked(false); return }
    const measure = (): void => {
      // The buttons' own widths (they never wrap their labels), whatever
      // the layout is now, so it doesn't flip back and forth.
      const buttons = [...a.children] as HTMLElement[]
      const need = buttons.reduce((w, b) => w + b.getBoundingClientRect().width, 0) + 4 * buttons.length
      const icons = [...h.querySelectorAll<HTMLElement>(':scope > .panel-header-popout, :scope > .panel-header-close')]
        .reduce((w, b) => w + b.getBoundingClientRect().width, 0)
      const cs = getComputedStyle(h)
      const room = h.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - icons
      setStacked(need + TITLE_ROOM > room)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(h)
    ro.observe(a)
    const mo = new MutationObserver(measure)
    mo.observe(a, { childList: true, subtree: true, characterData: true })
    return () => { ro.disconnect(); mo.disconnect() }
  }, [header, actions, shown])
  return stacked
}
