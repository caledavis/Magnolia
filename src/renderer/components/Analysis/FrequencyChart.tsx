/**
 * The charts of Code Frequencies and Word Frequencies: the documents (or
 * groups) of the results in a list on one side, and the chosen one's chart
 * on the other.
 */
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { chartShades, paintOf, shadeId, REMOVE_SIZE, SCALE_FONT, SCALE_HEIGHT, type Chart, type ChartItem } from './code-frequency-chart'

export const CHART_HEIGHT = 420

/** A document or group of the results; `band` is the heading it's under. */
export interface ChartColumn { id: string; label: string; band: string | null }

/** How wide the box of `ref` is, as it changes. */
export function useBoxWidth(): [RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () => setWidth(Math.floor(box.clientWidth))
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(box)
    return () => watch.disconnect()
  }, [])
  return [ref, width]
}

interface FrameProps {
  columns: ChartColumn[]
  /** The column shown (its place in `columns`). */
  selected: number
  onSelect: (column: number) => void
  /** The chart's box (see useBoxWidth), and whether what's in it can be taller. */
  boxRef: RefObject<HTMLDivElement>
  scrolls: boolean
  /** Shown in place of a chart with nothing in it. */
  empty: string | null
  children: ReactNode
}

/** The list, and the box beside it that the chart goes in. */
export function ChartFrame({ columns, selected, onSelect, boxRef, scrolls, empty, children }: FrameProps) {
  const { t } = useTranslation()
  const listRef = useRef<HTMLDivElement>(null)
  const go = (to: number) => {
    const at = Math.min(columns.length - 1, Math.max(0, to))
    onSelect(at)
    listRef.current?.querySelectorAll<HTMLElement>('[role="option"]')[at]?.focus()
  }
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'stretch' }}>
      <div
        ref={listRef}
        role="listbox"
        aria-label={t('analysis.documents')}
        className="frequency-chart-list"
        style={{ width: 200, flexShrink: 0, height: CHART_HEIGHT, overflowY: 'auto' }}
        onKeyDown={(e) => {
          const to = { ArrowDown: selected + 1, ArrowUp: selected - 1, Home: 0, End: columns.length - 1 }[e.key]
          if (to === undefined) return
          e.preventDefault()
          go(to)
        }}
      >
        {columns.map((col, j) => (
          <div key={col.id} role="presentation">
            {col.band !== null && col.band !== (columns[j - 1]?.band ?? null) && (
              <div role="presentation" className="frequency-chart-band" title={col.band}>{col.band}</div>
            )}
            <div
              role="option"
              aria-selected={j === selected}
              tabIndex={j === selected ? 0 : -1}
              className="frequency-chart-option"
              title={col.label}
              onClick={() => onSelect(j)}
            >
              {col.label}
            </div>
          </div>
        ))}
      </div>
      <div ref={boxRef} style={{ flex: 1, minWidth: 0, height: CHART_HEIGHT, overflowX: 'hidden', overflowY: scrolls ? 'auto' : 'hidden' }}>
        {empty !== null ? (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' }}>
            {empty}
          </div>
        ) : children}
      </div>
    </div>
  )
}

interface DrawingProps {
  chart: Chart
  /** What `chart` was laid out in. */
  font: string
  label: string | undefined
  titleOf: (item: ChartItem) => string
  onOpen: (guid: string) => void
  /** For the items with a button to remove them. */
  onRemove?: (guid: string) => void
}

/** The bars, with their scale, or the blocks. */
export function ChartDrawing({ chart, font, label, titleOf, onOpen, onRemove }: DrawingProps) {
  const { t } = useTranslation()
  // (Without the colons of React's ids, which url(#…) may not take.)
  const shades = `chart-shade-${useId().replace(/[^\w-]/g, '')}`
  return (
    <>
      <svg width={chart.width} height={chart.height} role="group" aria-label={label} style={{ display: 'block' }}>
        <defs>
          {chartShades(chart.items).map(({ fill, shade }) => (
            <linearGradient key={fill} id={shadeId(shades, fill)} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={shade[0]} />
              <stop offset="1" stopColor={shade[1]} />
            </linearGradient>
          ))}
        </defs>
        {chart.ticks.map((k) => <line key={k.label} x1={k.x} y1={0} x2={k.x} y2={chart.height} stroke="var(--border-color)" opacity={0.5} />)}
        {chart.items.map((b) => {
          const { code } = b
          const title = titleOf(b)
          // One that isn't used here has no passages to open; nor has what isn't coded.
          const used = b.width > 0 && !b.notCoded
          const remove = onRemove && b.remove
          const removeName = t('docSelector.removeDoc', { name: code.name })
          // (The button is beside the item, not in it: one can't hold another.)
          return (
            <g key={code.guid} className="frequency-chart-row">
              <g
                role={used ? 'button' : 'img'}
                tabIndex={used ? 0 : undefined}
                aria-label={title}
                className={used ? 'frequency-chart-item' : undefined}
                onClick={used ? () => onOpen(code.guid) : undefined}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  onOpen(code.guid)
                }}
              >
                <title>{title}</title>
                {/* A bar's whole row can be clicked. */}
                {chart.ticks.length > 0 && <rect className="row" x={0} y={b.y - 2} width={chart.width} height={b.height + 4} fill="transparent" />}
                <rect className="mark" x={b.x} y={b.y} width={b.width} height={b.height} rx={b.radius} fill={b.notCoded ? 'color-mix(in srgb, var(--text-primary) 10%, var(--bg-panel))' : paintOf(shades, b)} />
                {b.texts.map((l, i) => l.clear && <rect key={`clear-${i}`} x={l.clear.x} y={b.y} width={l.clear.width} height={b.height} fill="var(--bg-panel)" />)}
                {b.texts.map((l, i) => (
                  <text
                    key={i}
                    x={l.x}
                    y={l.y}
                    direction={l.direction}
                    textAnchor={l.anchor}
                    fontSize={l.size}
                    fontWeight={l.bold ? 600 : 400}
                    fontFamily={font}
                    fill={l.ink ?? 'var(--text-primary)'}
                  >
                    {l.text}
                  </text>
                ))}
              </g>
              {remove && (
                <g
                  role="button"
                  tabIndex={0}
                  aria-label={removeName}
                  className={chart.ticks.length > 0 || !used ? 'frequency-chart-remove' : 'frequency-chart-remove on-block'}
                  transform={`translate(${remove.x}, ${remove.y})`}
                  onClick={() => onRemove(code.guid)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return
                    e.preventDefault()
                    onRemove(code.guid)
                  }}
                >
                  <title>{removeName}</title>
                  <rect x={-REMOVE_SIZE / 2} y={-REMOVE_SIZE / 2} width={REMOVE_SIZE} height={REMOVE_SIZE} rx={3} />
                  <path d="M-2.5 -2.5 L2.5 2.5 M2.5 -2.5 L-2.5 2.5" />
                </g>
              )}
            </g>
          )
        })}
      </svg>
      {/* The bars' scale, in sight however far down they go. */}
      {chart.ticks.length > 0 && (
        <svg aria-hidden="true" className="frequency-chart-scale" width={chart.width} height={SCALE_HEIGHT} style={{ display: 'block', position: 'sticky', bottom: 0, background: 'var(--bg-panel)' }}>
          {chart.ticks.map((k) => (
            <g key={k.label}>
              <line x1={k.x} y1={0} x2={k.x} y2={4} stroke="var(--border-color)" opacity={0.5} />
              <text x={k.x} y={15} textAnchor="middle" fontSize={SCALE_FONT} fontFamily={font} fill="var(--text-muted)">{k.label}</text>
            </g>
          ))}
        </svg>
      )}
    </>
  )
}
