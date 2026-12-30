import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { layoutChart, SCALE_FONT, SCALE_HEIGHT, type ChartCode, type ChartView, type PercentOf } from './code-frequency-chart'
import { SVG_FONT_FAMILY } from '../../utils/use-theme-svg-colors'

const HEIGHT = 420

/** A document or group of the results; `band` is the heading it's under. */
export interface ChartColumn { id: string; label: string; band: string | null }

interface Props {
  view: ChartView
  percentOf: PercentOf
  codes: ChartCode[]
  /** All, and then the table's columns. */
  columns: ChartColumn[]
  /** Percentages, by code and then column. */
  values: number[][]
  /** The column shown (its place in `columns`). */
  selected: number
  onSelect: (column: number) => void
  onOpen: (codeGuid: string, column: number) => void
}

/**
 * Code Frequencies' chart: the documents (or groups) of the results on one
 * side, and the chosen one's codes on the other, as bars or as a grid of
 * blocks.
 */
export function CodeFrequencyChart({ view, percentOf, codes, columns, values, selected, onSelect, onOpen }: Props) {
  const { t } = useTranslation()
  const boxRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const measure = () => setWidth(Math.floor(box.clientWidth))
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(box)
    return () => watch.disconnect()
  }, [])

  const column = columns[selected]
  const rtl = document.documentElement.dir === 'rtl'
  const chart = useMemo(
    () => layoutChart(view, codes, values.map((row) => row[selected] ?? 0), width, HEIGHT, rtl),
    [view, codes, values, selected, width, rtl]
  )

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
        style={{ width: 200, flexShrink: 0, height: HEIGHT, overflowY: 'auto' }}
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
      <div ref={boxRef} style={{ flex: 1, minWidth: 0, height: HEIGHT, overflowX: 'hidden', overflowY: view === 'bars' ? 'auto' : 'hidden' }}>
        {chart.items.length === 0 ? (
          <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' }}>
            {t('codeFreq.gridEmpty')}
          </div>
        ) : (
          <>
          <svg width={chart.width} height={chart.height} role="group" aria-label={column?.label} style={{ display: 'block' }}>
            {chart.ticks.map((k) => <line key={k.label} x1={k.x} y1={0} x2={k.x} y2={chart.height} stroke="var(--border-color)" opacity={0.5} />)}
            {chart.items.map((b) => {
              const { code, percent } = b
              const title = percentOf === 'document'
                ? t('codeFreq.barTitle', { code: code.name, value: percent, column: column?.label })
                : selected === 0
                  ? t('codeFreq.gridShareAll', { code: code.name, value: percent })
                  : t('codeFreq.gridShare', { code: code.name, value: percent, column: column?.label })
              // One there only to head its subcodes has no passages to open.
              const used = b.width > 0
              return (
                <g
                  key={code.guid}
                  role={used ? 'button' : 'img'}
                  tabIndex={used ? 0 : undefined}
                  aria-label={title}
                  className={used ? 'frequency-chart-item' : undefined}
                  onClick={used ? () => onOpen(code.guid, selected) : undefined}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return
                    e.preventDefault()
                    onOpen(code.guid, selected)
                  }}
                >
                  <title>{title}</title>
                  {/* A bar's whole row can be clicked. */}
                  {view === 'bars' && <rect className="row" x={0} y={b.y - 2} width={chart.width} height={b.height + 4} fill="transparent" />}
                  <rect className="mark" x={b.x} y={b.y} width={b.width} height={b.height} rx={b.radius} fill={b.fill} />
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
                      fontFamily={SVG_FONT_FAMILY}
                      fill={l.ink ?? 'var(--text-primary)'}
                    >
                      {l.text}
                    </text>
                  ))}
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
                  <text x={k.x} y={15} textAnchor="middle" fontSize={SCALE_FONT} fontFamily={SVG_FONT_FAMILY} fill="var(--text-muted)">{k.label}</text>
                </g>
              ))}
            </svg>
          )}
          </>
        )}
      </div>
    </div>
  )
}
