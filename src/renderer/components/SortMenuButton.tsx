import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Icon, faArrowDownUp, faCheck } from './Icon'
import { useAnchoredMenu } from '../utils/use-anchored-menu'
import type { PaneSort } from '../utils/pane-sort'

interface SortChoice<S extends PaneSort> {
  /** The orders this pane offers. */
  sorts: readonly S[]
  sort: S
  onChange: (sort: S) => void
}

/** The orders as items of a menu, the current one ticked. */
export function SortMenuItems<S extends PaneSort>({ sorts, sort, onChange }: SortChoice<S>) {
  const { t } = useTranslation()
  const labels: Record<PaneSort, string> = {
    manual: t('paneSort.manual'),
    alphabetical: t('paneSort.alphabetical'),
    reverse: t('paneSort.reverse'),
    frequency: t('codes.sortFrequency')
  }
  return sorts.map((s) => (
    <div
      key={s}
      className="context-menu-item"
      role="menuitemradio"
      tabIndex={-1}
      aria-checked={s === sort}
      onClick={() => onChange(s)}
    >
      <span style={{ width: 12, flexShrink: 0, display: 'inline-flex' }}>
        {s === sort && <Icon icon={faCheck} size={12} />}
      </span>
      {labels[s]}
    </div>
  ))
}

/** The sort button in a pane's header, which opens a menu of the orders. */
export function SortMenuButton<S extends PaneSort>({ title, ...choice }: SortChoice<S> & { title: string }) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const handleDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      // A press on the button is left to its own click, which closes it.
      if (!target.closest('.context-menu') && !buttonRef.current?.contains(target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleDown)
    return () => document.removeEventListener('mousedown', handleDown)
  }, [open])

  return (
    <>
      <button
        ref={buttonRef}
        className="panel-header-sort"
        data-sorted={choice.sort === 'manual' ? undefined : ''}
        onClick={() => setOpen(!open)}
        title={title}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Icon icon={faArrowDownUp} />
      </button>
      {open && (
        <ButtonMenu title={title} buttonRef={buttonRef}>
          <SortMenuItems {...choice} onChange={(s) => { setOpen(false); choice.onChange(s) }} />
        </ButtonMenu>
      )}
    </>
  )
}

function ButtonMenu({ title, buttonRef, children }: {
  title: string
  buttonRef: React.RefObject<HTMLButtonElement>
  children: React.ReactNode
}) {
  const menuRef = useRef<HTMLDivElement>(null)
  const { left, top } = useAnchoredMenu(menuRef, buttonRef, 'below')
  return createPortal(
    <div ref={menuRef} className="context-menu" aria-label={title} style={{ left, top }}>{children}</div>,
    document.body
  )
}
