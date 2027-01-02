import { Trans } from 'react-i18next'
import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import type { AnalysisInitData, SurveyEntityRef } from '../../models/types'
import { Icon, faChartBar, faCircleInfo } from '../Icon'
import { type DocumentFilterState } from '../DocumentSelector/DocumentSelector'
import { DocumentsSection } from './DocumentsSection'
import { SegmentedControl } from './SegmentedControl'
import { CodeFrequencyChart } from './CodeFrequencyChart'
import { codeRowDepths } from '../../utils/code-tree'
import { chartCodes, chartSvg, chartValues, layoutChart, percentOfConfig, viewOfConfig, type FrequencyView, type PercentOf } from './code-frequency-chart'
import { documentFilterFromConfig } from './documents-filter'
import { truncate, codeFrequencyInSource, notCodedInSource, sizeEstimated, isAverageColumn, toCsv, filteredSourcesOf, applySurveyCellScope, cellScopeOf } from './analysis-helpers'
import { usePageSizes } from '../../utils/region-sizes'
import { useDocumentStore } from '../../stores/document-store'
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
import { useLiveAnalysisData } from './use-live-analysis-data'
import { EditableTitleSuffix } from '../EditableTitleSuffix'
import { renameSavedAnalysis } from '../../utils/rename-saved-analysis'
import { useToolDirtyState } from '../../hooks/use-tool-dirty-state'
import { useRegisterToolSave } from '../../hooks/use-register-tool-save'
import { useTranslation } from 'react-i18next'
import { formatPercent, t as tr } from '../../i18n'
import { draggedCodeGuids } from '../../utils/code-drag'
import type { CellScope } from '../../utils/narrow-query'
import { keyActivate, dropZone } from '../../utils/key-activate'
import { gridCell, useGridKeyboard } from '../../utils/use-grid-keyboard'
import { ZERO_CELL } from './zero-cell'
import { useColumnWindow } from '../../utils/use-column-window'
import { visualBoxColour } from '../../utils/code-colours'
import { reportExportFailure } from '../../utils/report-export-failure'

interface Props {
  data: AnalysisInitData
  savedConfig?: {
    codeGuids: string[]
    docFilter: DocumentFilterState
    groupByTags?: string[]
    groupBy?: GroupByEntry[]
    /** How the results are shown (see viewOfConfig). */
    view?: FrequencyView
    /** What 100% is (see percentOfConfig). */
    percentOf?: PercentOf
    /** Bars for subcodes go beneath their parent's. */
    nestSubcodes?: boolean
    /** Up to 1.9; now in docFilter (see documentFilterFromConfig). */
    questionScope?: QuestionScopeRef[]
    guid: string
    name: string
  }
  /** When set, the tool is hosted inside a Document Viewer tab instead of
   *  its own window. Save/Close go through the host instead of window.close. */
  inTab?: {
    onClose: () => void
    onSaved: (savedGuid: string, name: string) => void
    onDirtyChange?: (dirty: boolean) => void
    tabId?: string
  }
}

/** A column's heading: as percentages of the document, a column of several
 *  shows the average of theirs, and says so. The name is shortened to `max`
 *  characters, the "(average)" kept whole. */
function columnLabel(col: { label: string; sourceGuids: string[] }, percentOf: PercentOf, max?: number): string {
  const name = max ? truncate(col.label, max) : col.label
  return percentOf === 'document' && isAverageColumn(col) ? tr('codeFreq.averageLabel', { label: name }) : name
}

export function CodeFrequencies({ data: propData, savedConfig, inTab }: Props) {
  const { t } = useTranslation()
  const tableKeys = useGridKeyboard(t('tools.codeFrequencies.label'))
  const [docFilter, setDocFilter] = useState<DocumentFilterState>(documentFilterFromConfig(savedConfig))
  const [codeGuids, setCodeGuids] = useState<string[]>(savedConfig?.codeGuids ?? [])
  const [groupBy, setGroupBy] = useState<GroupByEntry[]>(
    () => savedConfig?.groupBy ?? migrateLegacyGroupBy(savedConfig?.groupByTags)
  )
  const [view, setView] = useState<FrequencyView>(viewOfConfig(savedConfig))
  /** The chart shown, if it's one: Table and Visual are both the table. */
  const chartView = view === 'table' || view === 'visual' ? null : view
  const [percentOf, setPercentOf] = useState<PercentOf>(percentOfConfig(savedConfig))
  const [nestSubcodes, setNestSubcodes] = useState(savedConfig?.nestSubcodes ?? false)
  // The document or group whose codes the chart shows; null for All.
  const [chartColumn, setChartColumn] = useState<string | null>(null)
  const live = useLiveAnalysisData()
  // Scope survey-cell selections to the tag filter so all metrics are
  // cell-precise (a survey tagged via one respondent counts only that
  // respondent's coded cells). No-op when no tag constraint is active.
  // The survey questions and respondents chosen in From these documents
  // narrow it further.
  // Image and page sizes, read from the files, measure box codings by area.
  const pageSizes = usePageSizes(useDocumentStore((s) => s.sources))
  const data = useMemo(() => {
    return applySurveyCellScope({ ...propData, ...live, pageSizes }, docFilter)
  }, [propData, live, pageSizes, docFilter])
  const [dropOver, setDropOver] = useState(false)
  const [tagDropOver, setTagDropOver] = useState(false)
  const [analysisGuid] = useState(savedConfig?.guid ?? generateGuid())
  const [analysisName, setAnalysisName] = useState(savedConfig?.name ?? '')
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const [showInfo, setShowInfo] = useState(false)
  // The info panel is placed against the window, not the Results box
  // (which would cut it off), and kept inside it.
  const infoButtonRef = useRef<HTMLButtonElement>(null)
  const [infoPlace, setInfoPlace] = useState<{ left: number; top: number; width: number; maxHeight: number } | null>(null)
  useEffect(() => {
    if (!showInfo || !infoButtonRef.current) return
    const update = () => {
      const r = infoButtonRef.current!.getBoundingClientRect()
      const width = Math.min(400, window.innerWidth - 32)
      const rtl = getComputedStyle(infoButtonRef.current!).direction === 'rtl'
      const left = rtl ? Math.min(r.left, window.innerWidth - width - 16) : Math.max(16, r.right - width)
      const top = r.bottom + 6
      setInfoPlace({ left, top, width, maxHeight: Math.max(160, window.innerHeight - top - 16) })
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [showInfo])
  const isExisting = !!savedConfig?.guid

  // Dirty tracking (see useToolDirtyState — baseline is the saved
  // config or empty defaults; refreshed on save, restored on discard).
  const currentConfig = useMemo(
    () => ({ codeGuids, docFilter, groupBy, view, percentOf, nestSubcodes }),
    [codeGuids, docFilter, groupBy, view, percentOf, nestSubcodes]
  )
  const [initialBaseline] = useState(() => ({
    codeGuids: savedConfig?.codeGuids ?? [],
    docFilter: documentFilterFromConfig(savedConfig),
    groupBy: savedConfig?.groupBy ?? migrateLegacyGroupBy(savedConfig?.groupByTags),
    view: viewOfConfig(savedConfig),
    percentOf: percentOfConfig(savedConfig),
    nestSubcodes: savedConfig?.nestSubcodes ?? false,
  }))
  const { dirty, baseline, setBaseline } = useToolDirtyState(currentConfig, initialBaseline, inTab)

  const handleDiscard = useCallback(() => {
    setCodeGuids(baseline.codeGuids)
    setDocFilter(baseline.docFilter)
    setGroupBy(baseline.groupBy)
    setView(baseline.view)
    setPercentOf(baseline.percentOf)
    setNestSubcodes(baseline.nestSubcodes)
  }, [baseline])

  const filteredSourceGuids = useMemo(
    () => filteredSourcesOf(data, docFilter),
    [data, docFilter]
  )

  // Survey-cell scope carried into a generated query so it re-runs
  // against the same subset: the survey questions and respondents
  // chosen in From these documents plus, for a
  // respondent / tagged column, that column's narrowing.
  const surveyScope = useCallback(
    (col?: { respondentRef?: SurveyEntityRef; tagScopeGuids?: string[] }): CellScope | undefined => cellScopeOf(docFilter, col),
    [docFilter]
  )

  // Auto-add a Group-by chip for each survey and notebook in scope.
  const dismissAutoGroup = useAutoGroupBy(filteredSourceGuids, data, savedConfig, setGroupBy)

  const codeMap = useMemo(() => new Map(data.codes.map((c) => [c.guid, c])), [data.codes])
  const rowDepths = useMemo(() => codeRowDepths(codeGuids, codeMap), [codeGuids, codeMap])

  const sourceMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const s of data.sources) m.set(s.guid, s.name)
    return m
  }, [data.sources])

  // Column build via the shared, survey-aware builder. Subtotals are
  // skipped because cells here are percentages, where a "sum" is a
  // misleading weighted average rather than a meaningful subtotal.
  const { columns, headerGroups, hasGroupedHeader } = useMemo(
    () => buildSurveyAwareColumns(groupBy, data, filteredSourceGuids, sourceMap, { includeSubtotals: false }),
    [filteredSourceGuids, groupBy, data, sourceMap]
  )

  // Documents whose size had to be estimated (an image or page that
  // couldn't be read, a recording of unknown length), for the note.
  const estimatedNames = useMemo(
    () => filteredSourceGuids.filter((g) => sizeEstimated(data, g)).map((g) => sourceMap.get(g) ?? ''),
    [filteredSourceGuids, data, sourceMap]
  )

  // Per-column survey-cell scope: a tag column counts only that tag's
  // cells; a respondent column counts only that respondent's cells.
  const colData = useMemo(() => {
    const colData = new Map<string, AnalysisInitData>()
    for (const col of columns) {
      colData.set(
        col.id,
        col.respondentRef
          ? applySurveyCellScope(data, { respondentScope: [col.respondentRef] })
          : col.tagScopeGuids
            ? applySurveyCellScope(data, { tagGuids: col.tagScopeGuids })
            : data
      )
    }
    return colData
  }, [columns, data])

  // Grid: percentage values
  const grid = useMemo(() => {
    return codeGuids.map((codeGuid) =>
      columns.map((col) => {
        if (col.sourceGuids.length === 0) return 0
        const cd = colData.get(col.id) || data
        const total = col.sourceGuids.reduce(
          (sum, sg) => sum + codeFrequencyInSource(cd, sg, codeGuid),
          0
        )
        return total / col.sourceGuids.length
      })
    )
  }, [codeGuids, columns, colData, data])

  // The percentages shown, of what 100% is: All's, which the charts have,
  // and then each column's. In All, every document counts equally, as in a
  // column of several.
  const values = useMemo(() => {
    const n = Math.max(1, filteredSourceGuids.length)
    return chartValues(codeGuids.map((code, i) => [filteredSourceGuids.reduce((sum, sg) => sum + codeFrequencyInSource(data, sg, code), 0) / n, ...grid[i]]), percentOf)
  }, [percentOf, codeGuids, data, filteredSourceGuids, grid])
  // Visual's boxes are sized against the highest percentage.
  const maxVal = useMemo(() => Math.max(1, ...values.map((row) => Math.max(0, ...row.slice(1)))), [values])

  // Per-column band membership + reusable tint constants. Replaces the
  // bracket-of-vertical-lines around the band with a faint background
  // tint so the grouped columns read as a unit.
  const inBand = useMemo(() => {
    const flags: boolean[] = new Array(columns.length).fill(false)
    let cursor = 0
    for (const g of headerGroups) {
      if (g.label !== null) {
        for (let i = 0; i < g.span; i++) flags[cursor + i] = true
      }
      cursor += g.span
    }
    return flags
  }, [columns, headerGroups])
  const BAND_TINT = 'color-mix(in srgb, var(--text-secondary) 4%, transparent)'

  // Only the table's columns in view are drawn (see use-column-window).
  const colWidths = useMemo(() => columns.map(() => 60), [columns])
  const win = useColumnWindow(colWidths)
  const shown = columns.slice(win.start, win.end)
  const spacer = (px: number) =>
    px > 0 ? <td aria-hidden="true" style={{ width: px, minWidth: px, maxWidth: px, padding: 0, borderBottom: '1px solid var(--border-color)' }} /> : null
  const shownGroups = useMemo(() => {
    const out: { g: (typeof headerGroups)[number]; span: number }[] = []
    let cursor = 0
    for (const g of headerGroups) {
      const span = Math.max(0, Math.min(cursor + g.span, win.end) - Math.max(cursor, win.start))
      if (span > 0) out.push({ g, span })
      cursor += g.span
    }
    return out
  }, [headerGroups, win.start, win.end])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    const guids = draggedCodeGuids(e)
    if (guids.length === 0) return
    setCodeGuids((prev) => {
      const existing = new Set(prev)
      return [...prev, ...guids.filter((g) => !existing.has(g))]
    })
  }, [])

  const removeCode = useCallback((guid: string) => setCodeGuids((prev) => prev.filter((g) => g !== guid)), [])

  const handleExportCsv = useCallback(() => {
    const colNames = columns.map((c) => columnLabel(c, percentOf))
    const rows: string[][] = [[t('analysis.code'), ...colNames]]
    for (let i = 0; i < codeGuids.length; i++) {
      rows.push([codeMap.get(codeGuids[i])?.name || '', ...values[i].slice(1).map((v) => v.toFixed(1) + '%')])
    }
    window.api.exportCsv(toCsv(rows), 'code-frequencies.csv').catch(reportExportFailure)
  }, [columns, percentOf, t, codeGuids, codeMap, values])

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
      toolType: 'code-frequencies',
      name,
      config: { codeGuids, docFilter, groupBy, view, percentOf, nestSubcodes }
    })
    setBaseline({ codeGuids, docFilter, groupBy, view, percentOf, nestSubcodes })
    if (inTab) inTab.onSaved(analysisGuid, name)
    else setTimeout(() => window.close(), 200)
  }, [analysisGuid, codeGuids, docFilter, groupBy, view, percentOf, nestSubcodes, inTab, setBaseline])

  useRegisterToolSave(inTab?.tabId, () => {
    if (isExisting) {
      handleSave(analysisName)
      return true
    }
    setShowSaveDialog(true)
    return false
  })

  const shownCodes = useMemo(
    () => chartCodes(codeGuids, codeMap, nestSubcodes),
    [codeGuids, codeMap, nestSubcodes]
  )
  const canNest = useMemo(() => chartCodes(codeGuids, codeMap, true).some((c) => c.parent), [codeGuids, codeMap])
  // The chart's list: all the documents chosen, then every column, under
  // its band's heading. As shares of the coding, there's no average to speak of.
  const chartColumns = useMemo(() => {
    const bands = headerGroups.flatMap((g) => new Array<string | null>(g.span).fill(g.label))
    const all = { sourceGuids: filteredSourceGuids, label: t('codeFreq.gridAll') }
    return [
      { ...all, id: 'all', label: columnLabel(all, percentOf), band: null, scope: surveyScope() },
      ...columns.map((col, j) => ({ id: col.id, sourceGuids: col.sourceGuids, label: columnLabel(col, percentOf), band: bands[j] ?? null, scope: surveyScope(col) }))
    ]
  }, [columns, headerGroups, filteredSourceGuids, surveyScope, percentOf, t])
  const chartAt = Math.max(0, chartColumns.findIndex((c) => c.id === chartColumn))

  // The Grid of a document has a block for what none of the codes cover.
  const notCoded = useMemo(() => {
    if (view !== 'grid' || percentOf !== 'document') return undefined
    const { id, sourceGuids } = chartColumns[chartAt]
    if (sourceGuids.length === 0) return undefined
    const cd = colData.get(id) ?? data
    return { name: t('codeFreq.notCoded'), value: sourceGuids.reduce((sum, sg) => sum + notCodedInSource(cd, sg, codeGuids), 0) / sourceGuids.length }
  }, [view, percentOf, chartColumns, chartAt, colData, data, codeGuids, t])

  const handleExportChart = useCallback(() => {
    if (!chartView) return
    const { band, label } = chartColumns[chartAt]
    const heading = t(percentOf === 'document' ? 'codeFreq.documentCaption' : 'codeFreq.gridCaption', { column: band ? `${band}, ${label}` : label })
    const chart = layoutChart(chartView, shownCodes, values.map((row) => row[chartAt]), 800, 480, document.documentElement.dir === 'rtl', { notCoded })
    window.api.exportSvg(chartSvg(chart, heading), chartView === 'grid' ? 'code-frequencies-grid.svg' : 'code-frequencies-chart.svg').catch(reportExportFailure)
  }, [chartColumns, chartAt, chartView, shownCodes, values, notCoded, percentOf, t])

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ padding: '14px 20px 6px', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)' }}>
          <Icon icon={faChartBar} className="analysis-header-icon" style={{ fontSize: 16 }} />
          {t('tools.codeFrequencies.label')}{isExisting ? ':' : ''}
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


        {/* Results Grid \u2014 entire section accepts code drops. */}
        <div
          className="analysis-section"
          style={{ marginBottom: 14, position: 'relative' }}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('application/x-magnolia-code') || e.dataTransfer.types.includes('application/x-magnolia-codes')) {
              e.preventDefault()
              setDropOver(true)
            }
          }}
          onDragLeave={() => setDropOver(false)}
          {...dropZone(t('analysis.results'))}
          onDrop={(e) => { setDropOver(false); handleDrop(e) }}
        >
          {/* Above the hint beneath, which the information would open under. */}
          <div className="results-toolbar" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 10, position: 'relative', zIndex: 2 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-secondary)', marginInlineEnd: 4 }}>{t('analysis.results')}</span>
              <SegmentedControl
                label={t('analysis.view')}
                value={view}
                onChange={setView}
                options={[
                  { value: 'table', label: t('analysis.viewTable'), title: t('analysis.viewTableTitle') },
                  { value: 'visual', label: t('analysis.viewVisual'), title: t('analysis.viewVisualTitle') },
                  { value: 'bars', label: t('words.barChart') },
                  { value: 'grid', label: t('codeFreq.grid') }
                ]}
              />
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span aria-hidden="true" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t('codeFreq.percentOf')}</span>
                <SegmentedControl
                  label={t('codeFreq.percentOf')}
                  value={percentOf}
                  onChange={setPercentOf}
                  options={[
                    { value: 'coding', label: t('codeFreq.codings'), title: t('codeFreq.codingTitle') },
                    { value: 'document', label: t('codeFreq.documentLength'), title: t('codeFreq.documentTitle') }
                  ]}
                />
              </span>
              {view === 'bars' && canNest && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={nestSubcodes} onChange={(e) => setNestSubcodes(e.target.checked)} style={{ margin: 0 }} />
                  {t('codeFreq.nestSubcodes')}
                </label>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, position: 'relative' }}>
              <button className="secondary" style={{ fontSize: 10, padding: '3px 8px' }} onClick={handleExportCsv} disabled={codeGuids.length === 0}>
                {t('analysis.exportCsv')}
              </button>
              {chartView && (
                <button className="secondary" style={{ fontSize: 10, padding: '3px 8px' }} onClick={handleExportChart} disabled={!values.some((row) => row[chartAt] > 0)}>
                  {t('analysis.exportSvg')}
                </button>
              )}
              <button
                ref={infoButtonRef}
                onClick={() => setShowInfo((v) => !v)}
                title={t('codeFreq.howCalculated')}
                aria-label={t('codeFreq.howCalculated')}
                style={{
                  background: 'none', border: 'none', padding: 2,
                  color: showInfo ? 'var(--accent)' : 'var(--text-muted)',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}
              >
                <Icon icon={faCircleInfo} style={{ fontSize: 14 }} />
              </button>
              {showInfo && infoPlace && (
                <>
                  {/* Click-outside dismiss */}
                  <div
                    style={{ position: 'fixed', inset: 0, zIndex: 99 }}
                    onClick={() => setShowInfo(false)}
                  />
                  <div
                    style={{
                      position: 'fixed', left: infoPlace.left, top: infoPlace.top,
                      width: infoPlace.width, maxHeight: infoPlace.maxHeight, overflow: 'auto', padding: '12px 14px',
                      background: 'var(--bg-panel)',
                      border: '1px solid var(--border-color)',
                      borderRadius: 'var(--radius-md)',
                      boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
                      fontSize: 11,
                      lineHeight: 1.5,
                      color: 'var(--text-primary)',
                      zIndex: 100
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 6 }}>{t('codeFreq.howHeading')}</div>
                    <div style={{ color: 'var(--text-secondary)', marginBottom: 8 }}>{t('codeFreq.howChart')}</div>
                    <div style={{ fontWeight: 600, marginBottom: 2 }}>{t('codeFreq.documentLength')}</div>
                    <div style={{ color: 'var(--text-secondary)', marginBottom: 8 }}>
                      {t('codeFreq.howIntro')}
                    </div>
                    <ul style={{ margin: '0 0 8px 16px', padding: 0, color: 'var(--text-secondary)' }}>
                      <li style={{ marginBottom: 4 }}><Trans i18nKey="codeFreq.howText" components={{ b: <strong /> }} /></li>
                      <li style={{ marginBottom: 4 }}><Trans i18nKey="codeFreq.howSurvey" components={{ b: <strong /> }} /></li>
                      <li style={{ marginBottom: 4 }}><Trans i18nKey="codeFreq.howMedia" components={{ b: <strong /> }} /></li>
                      <li style={{ marginBottom: 4 }}><Trans i18nKey="codeFreq.howPdfText" components={{ b: <strong /> }} /></li>
                      <li style={{ marginBottom: 4 }}><Trans i18nKey="codeFreq.howPdfRegion" components={{ b: <strong /> }} /></li>
                      <li style={{ marginBottom: 4 }}><Trans i18nKey="codeFreq.howPdfMixed" components={{ b: <strong /> }} /></li>
                      <li><Trans i18nKey="codeFreq.howImage" components={{ b: <strong /> }} /></li>
                    </ul>
                    <div style={{ color: 'var(--text-secondary)', marginBottom: 6 }}><Trans i18nKey="codeFreq.howGroups" components={{ b: <strong /> }} /></div>
                    <div style={{ color: 'var(--text-secondary)' }}>{t('codeFreq.howEstimated')}</div>
                  </div>
                </>
              )}
            </div>
          </div>

          {codeGuids.length === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', position: 'relative', zIndex: 1 }}>
              {t('analysis.buildGridHint')}
            </div>
          ) : chartView ? (
            <CodeFrequencyChart
              view={chartView}
              percentOf={percentOf}
              codes={shownCodes}
              columns={chartColumns}
              values={values}
              notCoded={notCoded}
              selected={chartAt}
              onSelect={(j) => setChartColumn(chartColumns[j].id)}
              onRemove={removeCode}
              // As in the table: the code in the column's cells.
              onOpen={(codeGuid, j) => window.api.sendAnalysisAction('run-code-in-doc-query', codeGuid, chartColumns[j].sourceGuids, filteredSourceGuids, chartColumns[j].scope)}
            />
          ) : (
            <div ref={win.ref} style={{ overflowX: 'auto' }} tabIndex={0} role="region" aria-label={t('tools.codeFrequencies.label')}>
              {/* Room at the end for the last column's slanted label, so the
                  scroll width is the same whether it's drawn or not. */}
              <table {...tableKeys} style={{ borderCollapse: 'collapse', fontSize: 11, marginInlineEnd: 140 }}>
                <thead>
                  {hasGroupedHeader && (
                    <tr>
                      <th style={{ padding: '0 6px 4px', borderBottom: '1px solid var(--border-color)' }} />
                      {spacer(win.before)}
                      {shownGroups.map(({ g, span }) => (
                        <th
                          key={`hg:${g.id}`}
                          colSpan={span}
                          style={{
                            padding: '4px 6px',
                            borderBottom: '1px solid var(--border-color)',
                            background: g.label !== null ? BAND_TINT : undefined,
                            textAlign: 'center',
                            fontSize: 10,
                            fontWeight: 700,
                            color: 'var(--text-secondary)',
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'
                          }}
                          title={g.label ?? undefined}
                        >
                          {g.label ?? ''}
                        </th>
                      ))}
                      {spacer(win.after)}
                    </tr>
                  )}
                  <tr>
                    <th style={{ padding: 4, borderBottom: '1px solid var(--border-color)', textAlign: 'start', minWidth: 100, verticalAlign: 'bottom' }}>{t('analysis.code')}</th>
                    {spacer(win.before)}
                    {shown.map((col, k) => { const j = win.start + k; return (
                      <th
                        key={col.id}
                        style={{
                          width: 60, minWidth: 60, maxWidth: 60,
                          borderBottom: '1px solid var(--border-color)',
                          background: inBand[j] ? BAND_TINT : undefined,
                          verticalAlign: 'bottom', height: 80, padding: 0, position: 'relative'
                        }}
                      >
                        <div
                          title={percentOf === 'document' && isAverageColumn(col) ? `${col.label}: ${t('codeFreq.averageTitle')}` : col.label}
                          style={{ position: 'absolute', bottom: 6, left: '50%', transformOrigin: 'bottom left', transform: 'rotate(-20deg)', whiteSpace: 'nowrap', fontSize: 10, overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 170 }}
                        >
                          {columnLabel(col, percentOf, 24)}
                        </div>
                      </th>
                    ) })}
                    {spacer(win.after)}
                  </tr>
                </thead>
                <tbody>
                  {codeGuids.map((codeGuid, i) => (
                    <tr key={codeGuid}>
                      <td style={{ padding: '4px 6px', paddingInlineStart: 6 + rowDepths[i] * 14, borderBottom: '1px solid var(--border-color)', fontWeight: 600, maxWidth: 150 + rowDepths[i] * 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: codeMap.get(codeGuid)?.color || '#888', marginInlineEnd: 4, verticalAlign: 'middle' }} />
                        {truncate(codeMap.get(codeGuid)?.name || '', 16)}
                        <span {...keyActivate({ label: t('common.remove') })} onClick={() => removeCode(codeGuid)} style={{ marginInlineStart: 4, fontSize: 9, color: 'var(--text-muted)', cursor: 'pointer' }}>x</span>
                      </td>
                      {spacer(win.before)}
                      {shown.map((col, k) => {
                        const j = win.start + k
                        const val = values[i][j + 1]
                        const ratio = val / maxVal
                        const box = val > 0 ? 5 + ratio * 15 : 3
                        return (
                          <td
                            key={col.id}
                            {...gridCell()}
                            style={{
                              padding: 0,
                              borderBottom: '1px solid var(--border-color)',
                              background: inBand[j] ? BAND_TINT : undefined,
                              // A zero recedes, still readable (zero-cell.ts).
                              ...(val === 0 ? ZERO_CELL : null),
                              cursor: val > 0 ? 'pointer' : undefined
                            }}
                            onClick={() => {
                              if (val > 0) {
                                window.api.sendAnalysisAction('run-code-in-doc-query', codeGuid, col.sourceGuids, filteredSourceGuids, surveyScope(col))
                              }
                            }}
                          >
                            {/* A set height, so that rows stay put from Table to Visual. */}
                            <div style={{ height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              {view === 'visual' ? (
                                <div role="img" aria-label={formatPercent(val)} title={formatPercent(val)} style={{ width: box, height: box, background: val > 0 ? visualBoxColour(ratio) : 'var(--bg-tertiary)', borderRadius: 2 }} />
                              ) : formatPercent(val)}
                            </div>
                          </td>
                        )
                      })}
                      {spacer(win.after)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {codeGuids.length > 0 && estimatedNames.length > 0 && (
            <div style={{ marginTop: 8, fontSize: 11, color: 'var(--text-muted)' }}>
              {t('codeFreq.estimatedNote', { names: estimatedNames.join(', ') })}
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
