import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, faChevronRight } from './Icon'
import { useAnchoredMenu } from '../utils/use-anchored-menu'
import { pointerAtRest } from '../utils/resting-pointer'

/** How long the submenu stays when the pointer, on its way there, stops on
 *  another item. */
const LINGER_MS = 200
/** How many of the pointer's last positions say where it's heading. */
const TRAIL = 4
/** How far above or below the submenu still counts as heading for it. */
const MARGIN = 16

interface Point { x: number; y: number }

/** Sent to an item when the submenu that was open beside it gives way to it:
 *  if it has a submenu of its own, that opens. */
const TAKE_OVER = 'magnolia-submenu-take-over'

/** Whether a pointer going from one point to another is on its way to a box
 *  beside it: carried on, its path meets the box's near edge. */
export function headingFor(from: Point, to: Point, box: { left: number; right: number; top: number; bottom: number }): boolean {
  const onRight = (box.left + box.right) / 2 > from.x
  const dx = onRight ? to.x - from.x : from.x - to.x
  if (dx <= 0) return false
  const distance = Math.max(0, onRight ? box.left - from.x : from.x - box.right)
  const y = from.y + ((to.y - from.y) / dx) * distance
  return y >= box.top - MARGIN && y <= box.bottom + MARGIN
}

/**
 * An item of a right-click menu that opens a submenu beside it: when the
 * pointer reaches it, when it's clicked, or with the arrow key that points
 * at the submenu (→, or ← in a right-to-left interface), Enter or Space. The
 * opposite arrow, or Escape, closes just the submenu. The keys within it are
 * every menu's (utils/keyboard-access.ts). Going to another item closes it at
 * once, unless the pointer is only crossing that item on its way to the
 * submenu. A menu can hold several of these; only one is open at a time.
 *
 * `children` are the submenu's `.context-menu-item`s; choosing one should
 * close the menu this item is in, which takes the submenu with it.
 */
export function Submenu({ label, children }: { label: string; children: React.ReactNode }) {
  const itemRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  /** The pointer is crossing another item, which is then the marked one. */
  const [crossing, setCrossing] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  /** Opened from the keyboard: the focus goes into it. */
  const enterRef = useRef(false)

  const focusFirst = () => menuRef.current?.querySelector<HTMLElement>('.context-menu-item')?.focus({ preventScroll: true })
  const enter = () => {
    if (open) { focusFirst(); return }
    enterRef.current = true
    setOpen(true)
  }
  const pointsIn = (key: string) =>
    key === (getComputedStyle(itemRef.current!).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight')

  useEffect(() => {
    const item = itemRef.current
    const takeOver = () => setOpen(true)
    item?.addEventListener(TAKE_OVER, takeOver)
    return () => item?.removeEventListener(TAKE_OVER, takeOver)
  }, [])

  /** Another submenu of the same menu is open, and will give way (or not, if
   *  the pointer is only passing). */
  const besideOpen = () =>
    [...(itemRef.current?.closest('.context-menu')?.querySelectorAll('[aria-expanded="true"]') ?? [])].some((el) => el !== itemRef.current)

  const onItem = () => { if (!open && !pointerAtRest() && !besideOpen()) setOpen(true) }

  useEffect(() => {
    if (!open) return
    if (enterRef.current) {
      enterRef.current = false
      focusFirst()
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    let trail: Point[] = []
    const close = () => setOpen(false)
    /** The item an event is on, if it's another item of this menu. */
    const onAnother = (target: EventTarget | null): Element | null => {
      const item = (target as Element | null)?.closest?.('.context-menu-item')
      return item && item !== itemRef.current && !menuRef.current?.contains(item) ? item : null
    }
    const giveWay = (item: Element) => {
      close()
      item.dispatchEvent(new CustomEvent(TAKE_OVER))
    }
    const onPointer = (e: MouseEvent) => {
      if (pointerAtRest()) return
      const at = { x: e.clientX, y: e.clientY }
      clearTimeout(timer)
      const another = onAnother(e.target)
      if (another) {
        const box = menuRef.current?.getBoundingClientRect()
        if (!box || !trail.length || !headingFor(trail[0], at, box)) { giveWay(another); return }
        timer = setTimeout(() => giveWay(another), LINGER_MS)
      }
      setCrossing(!!another)
      if (e.type === 'mousemove') trail = [...trail, at].slice(-TRAIL)
    }
    // The pointer moves the focus too, but is dealt with above.
    const onFocusIn = (e: FocusEvent) => { if (pointerAtRest() && onAnother(e.target)) close() }
    document.addEventListener('mouseover', onPointer)
    document.addEventListener('mousemove', onPointer)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      clearTimeout(timer)
      setCrossing(false)
      document.removeEventListener('mouseover', onPointer)
      document.removeEventListener('mousemove', onPointer)
      document.removeEventListener('focusin', onFocusIn)
    }
  }, [open])

  return (
    <>
      <div
        ref={itemRef}
        className="context-menu-item"
        role="menuitem"
        tabIndex={-1}
        aria-haspopup="menu"
        aria-expanded={open}
        data-submenu-open={open && !crossing ? '' : undefined}
        onMouseEnter={onItem}
        // For a pointer that was lying on it, and is moved within it.
        onMouseMove={onItem}
        // A click from the keyboard (Enter, Space) has no detail.
        onClick={(e) => (e.detail === 0 ? enter() : setOpen(true))}
        onKeyDown={(e) => {
          if (!pointsIn(e.key)) return
          e.preventDefault()
          enter()
        }}
      >
        {label}
        {/* Mirrored in a right-to-left interface (global.css). */}
        <Icon icon={faChevronRight} size={12} style={{ marginInlineStart: 'auto', opacity: 0.6 }} />
      </div>
      {open && (
        <SubmenuPanel
          label={label}
          itemRef={itemRef}
          menuRef={menuRef}
          onKeyDown={(e) => {
            const back = e.key === 'Escape' || ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !pointsIn(e.key))
            if (!back) return
            e.preventDefault()
            e.stopPropagation()
            itemRef.current?.focus({ preventScroll: true })
            setOpen(false)
          }}
        >
          {children}
        </SubmenuPanel>
      )}
    </>
  )
}

function SubmenuPanel({ label, itemRef, menuRef, onKeyDown, children }: {
  label: string
  itemRef: React.RefObject<HTMLDivElement>
  menuRef: React.RefObject<HTMLDivElement>
  onKeyDown: (e: React.KeyboardEvent) => void
  children: React.ReactNode
}) {
  const { left, top } = useAnchoredMenu(menuRef, itemRef, 'beside')
  return createPortal(
    <div
      ref={menuRef}
      className="context-menu"
      data-submenu=""
      role="menu"
      aria-label={label}
      style={{ left, top, zIndex: 1001 }}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>,
    document.body
  )
}
