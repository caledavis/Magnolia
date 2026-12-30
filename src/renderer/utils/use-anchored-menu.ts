import { useLayoutEffect, useState } from 'react'
import { markPlaced } from './install-context-menu-clamp'

const EDGE = 4

/**
 * Places an open menu against the element it belongs to: 'below' a button,
 * lined up with the edge its text starts from, or 'beside' a menu item (a
 * submenu), after it in the reading direction. So a submenu opens to the
 * right, or to the left in a right-to-left interface, and on the other side
 * where there isn't room.
 *
 * It's measured and placed before anything is painted.
 */
export function useAnchoredMenu(
  menuRef: React.RefObject<HTMLElement>,
  anchorRef: React.RefObject<HTMLElement>,
  side: 'below' | 'beside'
): { left: number; top: number } {
  const [at, setAt] = useState({ left: 0, top: 0 })
  useLayoutEffect(() => {
    const anchor = anchorRef.current
    const menu = menuRef.current
    if (!anchor || !menu) return
    markPlaced(menu)
    const a = anchor.getBoundingClientRect()
    const { width, height } = menu.getBoundingClientRect()
    const rtl = getComputedStyle(anchor).direction === 'rtl'
    const fits = (x: number) => x >= EDGE && x + width <= window.innerWidth - EDGE
    // Each side, the preferred one first.
    const sides = side === 'below' ? [a.left, a.right - width] : [a.right, a.left - width]
    if (rtl) sides.reverse()
    const left = sides.find(fits) ?? sides[0]
    // A submenu's first item is level with the item it belongs to.
    const top = side === 'below' ? a.bottom + 2 : a.top - (menu.clientTop + parseFloat(getComputedStyle(menu).paddingTop))
    const within = (v: number, size: number, room: number) => Math.max(EDGE, Math.min(v, room - size - EDGE))
    setAt({ left: within(left, width, window.innerWidth), top: within(top, height, window.innerHeight) })
  }, [menuRef, anchorRef, side])
  return at
}
