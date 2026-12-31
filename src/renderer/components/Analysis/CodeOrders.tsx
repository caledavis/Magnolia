import { useState, useMemo, useCallback, useRef } from 'react'
import { flushSync } from 'react-dom'
import { useVerticalView } from '../../utils/use-column-window'
import type { AnalysisInitData, SurveyEntityRef } from '../../models/types'
import { Icon, faBarsStaggered } from '../Icon'
import { type DocumentFilterState } from '../DocumentSelector/DocumentSelector'
import { DocumentsSection } from './DocumentsSection'
import { documentFilterFromConfig } from './documents-filter'
import { truncate, filteredSourcesOf, applySurveyCellScope, cellScopeOf } from './analysis-helpers'
import { generateGuid } from '../../utils/guid'
import {
  type GroupByEntry,
  parseGroupByDrop,
  isGroupByDrag,
  mergeGroupBy,
  groupByKey,
  migrateLegacyGroupBy,
  GroupByChips,
  useAutoGroupBy
} from './group-by'
import {
  buildSurveyAwareColumns,
  type QuestionScopeRef
} from './survey-grouping'
import { ORDERS, rowSegments, segmentBox, segmentTitle } from './code-orders-chart'
import { useLiveAnalysisData } from './use-live-analysis-data'
import { EditableTitleSuffix } from '../EditableTitleSuffix'
import { renameSavedAnalysis } from '../../utils/rename-saved-analysis'
import { useToolDirtyState } from '../../hooks/use-tool-dirty-state'
import { useRegisterToolSave } from '../../hooks/use-register-tool-save'
import { useChartFont, useThemeSvgColors, SVG_FONT_FAMILY } from '../../utils/use-theme-svg-colors'
import { useTranslation } from 'react-i18next'
import { isCodeDrag, draggedCodeGuids } from '../../utils/code-drag'
import type { CellScope } from '../../utils/narrow-query'
import { keyActivate, dropZone } from '../../utils/key-activate'
import { reportExportFailure } from '../../utils/report-export-failure'

interface Props {
  data: AnalysisInitData
  savedConfig?: {
    codeGuids: string[]
    docFilter: DocumentFilterState
    groupByTags?: string[]
    groupBy?: GroupByEntry[]
    /** Leave out what none of the codes are on, so the coded parts fill the stripes. */
    excludeUncoded?: boolean
    /** Up to 1.9; now in docFilter (see documentFilterFromConfig). */
    questionScope?: QuestionScopeRef[]
    guid: string
    name: string
  }
  inTab?: {
    onClose: () => void
    onSaved: (savedGuid: string, name: string) => void
    onDirtyChange?: (dirty: boolean) => void
    tabId?: string
  }
}


export function CodeOrders({ data: propData, savedConfig, inTab }: Props) {
  const { t } = useTranslation()
  const [docFilter, setDocFilter] = useState<DocumentFilterState>(documentFilterFromConfig(savedConfig))
  const [codeGuids, setCodeGuids] = useState<string[]>(savedConfig?.codeGuids ?? [])
  const [groupBy, setGroupBy] = useState<GroupByEntry[]>(
    () => savedConfig?.groupBy ?? migrateLegacyGroupBy(savedConfig?.groupByTags)
  )
  const [excludeUncoded, setExcludeUncoded] = useState(savedConfig?.excludeUncoded ?? false)
  const live = useLiveAnalysisData()
  const data = useMemo(() => {
    return applySurveyCellScope({ ...propData, ...live }, docFilter)
  }, [propData, live, docFilter])
  const [dropOver, setDropOver] = useState(false)
  const [tagDropOver, setTagDropOver] = useState(false)
  const [analysisGuid] = useState(savedConfig?.guid ?? generateGuid())
  const [analysisName, setAnalysisName] = useState(savedConfig?.name ?? '')
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const isExisting = !!savedConfig?.guid
  const svgRef = useRef<SVGSVGElement>(null)
  const themeColors = useThemeSvgColors()

  // Dirty tracking (see useToolDirtyState).
  const currentConfig = useMemo(
    () => ({ codeGuids, docFilter, groupBy, excludeUncoded }),
    [codeGuids, docFilter, groupBy, excludeUncoded]
  )
  const [initialBaseline] = useState(() => ({
    codeGuids: savedConfig?.codeGuids ?? [],
    docFilter: documentFilterFromConfig(savedConfig),
    groupBy: savedConfig?.groupBy ?? migrateLegacyGroupBy(savedConfig?.groupByTags),
    excludeUncoded: savedConfig?.excludeUncoded ?? false
  }))
  const { dirty, baseline, setBaseline } = useToolDirtyState(currentConfig, initialBaseline, inTab)

  const handleDiscard = useCallback(() => {
    setCodeGuids(baseline.codeGuids)
    setDocFilter(baseline.docFilter)
    setGroupBy(baseline.groupBy)
    setExcludeUncoded(baseline.excludeUncoded)
  }, [baseline])

  const filteredSourceGuids = useMemo(
    () => filteredSourcesOf(data, docFilter),
    [data, docFilter]
  )

  // Survey-cell scope carried into a generated query so it re-runs
  // against the same subset: the survey questions and respondents
  // chosen in From these documents plus, for a
  // respondent / tagged row, that row's narrowing.
  const surveyScope = useCallback(
    (col?: { respondentRef?: SurveyEntityRef; tagScopeGuids?: string[] }): CellScope | undefined => cellScopeOf(docFilter, col),
    [docFilter]
  )

  // Auto-add a Group-by chip for each survey and notebook in scope.
  const dismissAutoGroup = useAutoGroupBy(filteredSourceGuids, data, savedConfig, setGroupBy)

  const codeMap = useMemo(() => {
    const m = new Map<string, { name: string; color?: string }>()
    for (const c of data.codes) m.set(c.guid, { name: c.name, color: c.color })
    return m
  }, [data.codes])

  const sourceMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const s of data.sources) m.set(s.guid, s.name)
    return m
  }, [data.sources])

  // Row build via the shared, survey-aware builder (renamed columns →
  // rows, since group-by adds rows here). No subtotal slot — a
  // stripe-of-stripes adds no information; the category/folder/survey
  // name spans its child rows on the left of the SVG instead.
  const { columns: rows, headerGroups, hasGroupedHeader } = useMemo(
    () => buildSurveyAwareColumns(groupBy, data, filteredSourceGuids, sourceMap, { includeSubtotals: false }),
    [filteredSourceGuids, groupBy, data, sourceMap]
  )

  // Per-row metadata for the spanning category/folder label cell on the
  // left of each row group. Mirrors the rowLayout pattern used by
  // ResultsInDocuments after the grid was flipped.
  const rowLayout = useMemo(() => {
    const layout: { groupLabel: string | null; isGroupStart: boolean; groupSpan: number }[] = []
    for (const g of headerGroups) {
      for (let i = 0; i < g.span; i++) {
        layout.push({ groupLabel: g.label, isGroupStart: i === 0, groupSpan: g.span })
      }
    }
    while (layout.length < rows.length) {
      layout.push({ groupLabel: null, isGroupStart: true, groupSpan: 1 })
    }
    return layout
  }, [rows, headerGroups])

  const segments = useMemo(
    () => rows.map((row) => rowSegments(data, row, codeGuids, codeMap, excludeUncoded)),
    [rows, codeGuids, data, codeMap, excludeUncoded]
  )

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDropOver(false)
    const guids = draggedCodeGuids(e)
    if (guids.length > 0) {
      setCodeGuids((prev) => {
        const existing = new Set(prev)
        return [...prev, ...guids.filter((g) => !existing.has(g))]
      })
    }
  }, [])

  const handleTagDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setTagDropOver(false)
    const fresh = parseGroupByDrop(e)
    if (fresh.length > 0) setGroupBy((p) => mergeGroupBy(p, fresh))
  }, [])

  const handleRemoveGroupBy = useCallback((entry: GroupByEntry) => {
    dismissAutoGroup(entry)
    const key = groupByKey(entry)
    setGroupBy((p) => p.filter((e) => groupByKey(e) !== key))
  }, [dismissAutoGroup])

  const handleRename = useCallback((newName: string) => {
    setAnalysisName(newName)
    renameSavedAnalysis(analysisGuid, newName)
    if (inTab) inTab.onSaved('', newName)
  }, [analysisGuid, inTab])

  const handleSave = useCallback((name: string) => {
    setAnalysisName(name)
    setShowSaveDialog(false)
    window.api.sendAnalysisAction('save-analysis', {
      guid: analysisGuid,
      toolType: 'code-orders',
      name,
      config: { codeGuids, docFilter, groupBy, excludeUncoded }
    })
    setBaseline({ codeGuids, docFilter, groupBy, excludeUncoded })
    if (inTab) inTab.onSaved(analysisGuid, name)
    else setTimeout(() => window.close(), 200)
  }, [analysisGuid, codeGuids, docFilter, groupBy, excludeUncoded, inTab, setBaseline])

  useRegisterToolSave(inTab?.tabId, () => {
    if (isExisting) {
      handleSave(analysisName)
      return true
    }
    setShowSaveDialog(true)
    return false
  })

  // SVG dimensions. groupLabelW reserves space to the left of the
  // document label for the category/folder name when rows are grouped;
  // it stays at 0 (no extra space) when the table isn't grouped.
  const groupLabelW = hasGroupedHeader ? ORDERS.group : 0
  const { label: labelW, height: stripeH, gap: rowGap, stripe: stripeW } = ORDERS
  const svgW = groupLabelW + labelW + stripeW + 20
  const svgH = rows.length > 0 ? 10 + rows.length * (stripeH + rowGap) + 6 : 60

  // Only the rows in view are drawn (a survey's respondents can be a
  // thousand rows), except while the chart is exported.
  const { font, forExport } = useChartFont()
  const [drawAllRows, setDrawAllRows] = useState(false)
  const windowed = rows.length > 100 && !drawAllRows
  const vview = useVerticalView(svgRef, rows.length > 100)
  const pitch = stripeH + rowGap
  const firstRow = windowed ? Math.max(0, Math.floor((vview.view.top - vview.margin - 10) / pitch)) : 0
  const lastRow = windowed ? Math.min(rows.length, Math.ceil((vview.view.bottom + vview.margin - 10) / pitch)) : rows.length
  // Each category/folder band's label, drawn while any of the band shows.
  const bands = useMemo(() => {
    const out: { ri: number; span: number; label: string }[] = []
    rowLayout.forEach((l, ri) => { if (l.isGroupStart && l.groupLabel !== null) out.push({ ri, span: l.groupSpan, label: l.groupLabel }) })
    return out
  }, [rowLayout])

  const handleExportSvg = useCallback(() => {
    if (!svgRef.current) return

    // Build a colour key (one swatch + code name per included code)
    // and prepend it to the export. Wrapped horizontal layout, same
    // pattern as the Code Frequencies legend so the two tools'
    // exports feel consistent.
    const SWATCH = 10
    const SWATCH_GAP = 4
    const ITEM_GAP = 12
    const FONT_SIZE = 10
    const LINE_HEIGHT = 18
    const PADDING_X = 10
    const PADDING_Y = 8
    const CHAR_W = 5.5

    const items = codeGuids.map((guid) => {
      const info = codeMap.get(guid)
      const label = (info?.name || '').slice(0, 28)
      return {
        color: info?.color || '#888',
        label,
        width: SWATCH + SWATCH_GAP + label.length * CHAR_W
      }
    }).filter((it) => it.label.length > 0)

    const maxRowWidth = svgW - PADDING_X * 2
    const rows: (typeof items)[] = [[]]
    let rowWidth = 0
    for (const item of items) {
      const sep = rowWidth > 0 ? ITEM_GAP : 0
      if (rowWidth > 0 && rowWidth + sep + item.width > maxRowWidth) {
        rows.push([item])
        rowWidth = item.width
      } else {
        rows[rows.length - 1].push(item)
        rowWidth += sep + item.width
      }
    }
    const legendH = items.length === 0 ? 0 : rows.length * LINE_HEIGHT + PADDING_Y * 2

    const escapeXml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    const fontFamilyAttr = SVG_FONT_FAMILY.replace(/"/g, '&quot;')

    const legendParts: string[] = []
    for (let r = 0; r < rows.length; r++) {
      const yBase = PADDING_Y + r * LINE_HEIGHT
      const swatchY = yBase + (LINE_HEIGHT - SWATCH) / 2
      const textY = yBase + LINE_HEIGHT * 0.7
      let x = PADDING_X
      for (const item of rows[r]) {
        legendParts.push(
          `<rect x="${x.toFixed(1)}" y="${swatchY.toFixed(1)}" width="${SWATCH}" height="${SWATCH}" rx="2" fill="${item.color}"/>`
        )
        legendParts.push(
          `<text x="${(x + SWATCH + SWATCH_GAP).toFixed(1)}" y="${textY.toFixed(1)}" font-size="${FONT_SIZE}" font-family="${fontFamilyAttr}" fill="${themeColors.textPrimary}">${escapeXml(item.label)}</text>`
        )
        x += item.width + ITEM_GAP
      }
    }

    const totalH = legendH + svgH
    // Every row, not just those in view.
    flushSync(() => setDrawAllRows(true))
    const chartHtml = forExport(() => svgRef.current!.outerHTML)
    setDrawAllRows(false)
    const combined = `<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${totalH}" viewBox="0 0 ${svgW} ${totalH}"><rect width="${svgW}" height="${totalH}" fill="#ffffff"/>${legendParts.join('')}<g transform="translate(0, ${legendH})">${chartHtml}</g></svg>`

    window.api.exportSvg(combined, 'code-orders.svg').catch(reportExportFailure)
  }, [codeGuids, codeMap, themeColors, svgW, svgH, forExport])

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ padding: '14px 20px 6px', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)' }}>
          <Icon icon={faBarsStaggered} className="analysis-header-icon" style={{ fontSize: 16 }} />
          {t('tools.codeOrders.label')}{isExisting ? ':' : ''}
          {isExisting && <EditableTitleSuffix name={analysisName} onRename={handleRename} />}
        </h2>
        <div style={{ flex: 1 }} />
        <button className="secondary" style={{ fontSize: 11, padding: '4px 14px' }} onClick={() => inTab ? inTab.onClose() : window.close()}>
          {t('common.close')}
        </button>
        {isExisting && dirty && (
          <button className="secondary" style={{ fontSize: 11, padding: '4px 14px' }} onClick={handleDiscard}>
            {t('common.discardChanges')}
          </button>
        )}
        {isExisting ? (
          <button
            style={{ fontSize: 11, padding: '4px 14px' }}
            disabled={!dirty}
            onClick={() => { handleSave(analysisName) }}
          >
            {dirty ? t('analysis.update') : t('analysis.saved')}
          </button>
        ) : (
          <button style={{ fontSize: 11, padding: '4px 14px' }} onClick={() => setShowSaveDialog(true)}>
            {t('analysis.save')}
          </button>
        )}
        {/* Clearance for the floating MemoFab. */}
        <div style={{ width: 36, flexShrink: 0 }} />
      </div>

      {showSaveDialog && (
        <div className="modal-overlay">
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{t('analysis.save')}</h2>
            <input
              autoFocus
              type="text"
              defaultValue={analysisName}
              placeholder={t('analysis.namePlaceholder')}
              style={{ width: '100%' }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave((e.target as HTMLInputElement).value.trim() || t('common.untitled'))
                if (e.key === 'Escape') setShowSaveDialog(false)
              }}
            />
            <div className="modal-actions">
              <button className="secondary" onClick={() => setShowSaveDialog(false)}>{t('common.cancel')}</button>
              <button onClick={(e) => {
                const input = (e.target as HTMLElement).parentElement!.parentElement!.querySelector('input') as HTMLInputElement
                handleSave(input.value.trim() || t('common.untitled'))
              }}>{t('common.save')}</button>
            </div>
          </div>
        </div>
      )}

      <div style={{ flex: 1, overflow: 'auto', padding: '14px 20px' }}>
        <DocumentsSection data={data} filter={docFilter} onChange={setDocFilter} filteredSourceGuids={filteredSourceGuids} />

        {/* Group by \u2014 entire section is the drop target. */}
        <div
          className="analysis-section"
          style={{ marginBottom: 14, position: 'relative' }}
          onDragOver={(e) => {
            if (isGroupByDrag(e)) {
              e.preventDefault()
              e.dataTransfer.dropEffect = 'copy'
              setTagDropOver(true)
            }
          }}
          onDragLeave={() => setTagDropOver(false)}
          {...dropZone(t('analysis.groupedBy'))}
          onDrop={handleTagDrop}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: groupBy.length > 0 ? 8 : 0, position: 'relative', zIndex: 1 }}>
            <span style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-secondary)' }}>{t('analysis.groupedBy')}</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {t('analysis.dragGroupHint')}
            </span>
          </div>
          <div style={{ position: 'relative', zIndex: 1 }}>
            <GroupByChips
              groupBy={groupBy}
              data={data}
              candidateSourceGuids={filteredSourceGuids}
              onRemove={handleRemoveGroupBy}
            />
          </div>
          {tagDropOver && (
            <div style={{
              position: 'absolute', inset: 0,
              background: 'color-mix(in srgb, var(--accent) 8%, transparent)',
              border: '2px dashed var(--accent)',
              borderRadius: 'var(--radius-md)',
              pointerEvents: 'none'
            }} />
          )}
        </div>

        {/* Visualisation \u2014 entire section accepts code drops. */}
        <div
          className="analysis-section"
          style={{ marginBottom: 14, position: 'relative' }}
          onDragOver={(e) => {
            if (isCodeDrag(e)) {
              e.preventDefault()
              setDropOver(true)
            }
          }}
          onDragLeave={() => setDropOver(false)}
          {...dropZone(t('analysis.results'))}
          onDrop={handleDrop}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, position: 'relative', zIndex: 1 }}>
            <span style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-secondary)' }}>{t('analysis.results')}</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input type="checkbox" checked={excludeUncoded} onChange={(e) => setExcludeUncoded(e.target.checked)} style={{ margin: 0 }} />
                {t('codeOrders.excludeUncoded')}
              </label>
              <button className="secondary" style={{ fontSize: 10, padding: '3px 8px' }} onClick={handleExportSvg} disabled={codeGuids.length === 0 || rows.length === 0}>
                {t('analysis.exportSvg')}
              </button>
            </div>
          </div>

          {/* Code pills for removal */}
          {codeGuids.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
              {codeGuids.map((guid) => {
                const info = codeMap.get(guid)
                return (
                  <span key={guid} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, background: 'var(--bg-tertiary)', padding: '2px 8px', borderRadius: 'var(--radius-sm)' }}>
                    <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: info?.color || '#888' }} />
                    {info?.name || guid}
                    <span {...keyActivate({ label: t('common.remove') })} onClick={() => setCodeGuids((p) => p.filter((g) => g !== guid))} style={{ fontSize: 9, color: 'var(--text-muted)', cursor: 'pointer' }}>&times;</span>
                  </span>
                )
              })}
            </div>
          )}

          {codeGuids.length === 0 || rows.length === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', position: 'relative', zIndex: 1 }}>
              {codeGuids.length === 0
                ? t('codeOrders.dragCodes')
                : t('codeOrders.selectDocuments')}
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <svg ref={svgRef} width={svgW} height={svgH} style={{ background: 'var(--bg-primary)', borderRadius: 'var(--radius-sm)', display: 'block' }}>
                {hasGroupedHeader && bands.filter((b) => b.ri < lastRow && b.ri + b.span > firstRow).map((b) => {
                  const y = 10 + b.ri * pitch
                  const bandTotalH = b.span * stripeH + (b.span - 1) * rowGap
                  return (
                    <g key={'band-' + b.ri}>
                      <text
                        x={4}
                        y={y + bandTotalH / 2 + 3}
                        fontSize={10}
                        fontWeight={700}
                        fontFamily={font}
                        fill={themeColors.textSecondary}
                        style={{ dominantBaseline: 'middle' } as any}
                      >
                        {truncate(b.label, ORDERS.groupChars)}
                      </text>
                      <line
                        x1={groupLabelW - 4}
                        y1={y - 2}
                        x2={groupLabelW - 4}
                        y2={y + bandTotalH + 2}
                        stroke={themeColors.borderColor}
                        strokeWidth={1}
                      />
                    </g>
                  )
                })}
                {rows.slice(firstRow, lastRow).map((row, k) => {
                  const ri = firstRow + k
                  const y = 10 + ri * (stripeH + rowGap)
                  return (
                    <g key={row.id}>
                      {/* Document label */}
                      <text
                        x={groupLabelW + 4}
                        y={y + stripeH / 2 + 3}
                        fontSize={10}
                        fontFamily={font}
                        fill={themeColors.textPrimary}
                        style={{ dominantBaseline: 'middle' } as any}
                      >
                        {truncate(row.label, ORDERS.labelChars)}
                      </text>

                      {/* Background stripe */}
                      <rect
                        x={groupLabelW + labelW}
                        y={y}
                        width={stripeW}
                        height={stripeH}
                        rx={2}
                        fill={themeColors.bgTertiary}
                        stroke={themeColors.borderColor}
                        strokeWidth={0.5}
                      />

                      {/* Code segments */}
                      {segments[ri].map((seg, si) => {
                        const box = segmentBox(seg, stripeW, excludeUncoded)
                        return (
                          <rect
                            key={si}
                            x={groupLabelW + labelW + box.x}
                            y={y + 1}
                            width={box.width}
                            height={stripeH - 2}
                            fill={seg.color}
                            opacity={0.8}
                            rx={1}
                            style={{ cursor: 'pointer' }}
                            onClick={() => {
                              // Always run the query against the row's
                              // actual sourceGuids; works for tags,
                              // category/folder children, and "Other".
                              window.api.sendAnalysisAction('run-code-in-doc-query', seg.codeGuid, row.sourceGuids, filteredSourceGuids, surveyScope(row))
                            }}
                          >
                            <title>{segmentTitle(seg)}</title>
                          </rect>
                        )
                      })}
                    </g>
                  )
                })}
              </svg>
            </div>
          )}
          {dropOver && (
            <div style={{
              position: 'absolute', inset: 0,
              background: 'color-mix(in srgb, var(--accent) 8%, transparent)',
              border: '2px dashed var(--accent)',
              borderRadius: 'var(--radius-md)',
              pointerEvents: 'none'
            }} />
          )}
        </div>

      </div>

    </div>
  )
}
