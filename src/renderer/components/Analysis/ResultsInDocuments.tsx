import { useState, useMemo, useCallback } from 'react'
import type { AnalysisInitData, Query, QueryResult, SurveyEntityRef, SurveyCellScopeArgs } from '../../models/types'
import { Icon, faFileSearchCorner, faXmark } from '../Icon'
import { runQueryLive } from '../../stores/query-store'
import { truncate, toCsv, pctOfTotal, csvPctOfTotal, binarizeGrid, resultsInColumn, resultRowTotal } from './analysis-helpers'
import { generateGuid } from '../../utils/guid'
import {
  parseGroupByDrop,
  mergeGroupBy,
  groupByKey,
  GroupByChips,
  useAutoGroupBy
} from './group-by'
import {
  buildSurveyAwareColumns,
  type QuestionScopeRef
} from './survey-grouping'
import { useLiveAnalysisData } from './use-live-analysis-data'
import { SankeyView } from './SankeyView'
import { QueriesMap } from '../Geo/QueriesMap'
import { mapGroupsOf, type QueriesMapSeries } from '../Geo/queries-map-data'
import { SegmentedControl, type GridView } from './SegmentedControl'
import { useCodeColourPresets, visualBoxColour } from '../../utils/code-colours'
import { EditableTitleSuffix } from '../EditableTitleSuffix'
import { renameSavedAnalysis } from '../../utils/rename-saved-analysis'
import { useToolDirtyState } from '../../hooks/use-tool-dirty-state'
import { useRegisterToolSave } from '../../hooks/use-register-tool-save'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '../../i18n'
import { cellOfColumns } from '../../utils/narrow-query'
import { gridCell, useGridKeyboard } from '../../utils/use-grid-keyboard'
import { keyActivate, dropZone } from '../../utils/key-activate'
import { ZERO_CELL } from './zero-cell'
import { reportExportFailure } from '../../utils/report-export-failure'

/** Each "Group by" entry is one of:
 *   - a single tag → one row in the grid;
 *   - a category → one row per child tag, with a spanning category
 *     header and a subtotal row at the bottom of the band;
 *   - a folder → one row per descendant document, with a spanning
 *     folder header and a subtotal row.
 *  Sub-folders are flattened into the same band; if the user wants a
 *  per-sub-folder breakdown, they can drop those sub-folders separately. */
type GroupByEntry =
  | { kind: 'tag'; tagGuid: string }
  | { kind: 'category'; categoryGuid: string }
  | { kind: 'folder'; folderGuid: string }
  // Per survey: present shows the survey as one total, absent as a
  // band of its respondents (see buildSurveyAwareColumns).
  | { kind: 'respondents'; surveyGuid?: string; name?: string }

interface Props {
  data: AnalysisInitData
  savedConfig?: {
    queryGuids: string[]
    /** New shape — tags or categories, in user-chosen order. */
    groupBy?: GroupByEntry[]
    /** Legacy shape, pre-category support. Migrated on load. */
    groupByTags?: string[]
    /** Survey questions the analysis is scoped to (empty = all). Set
     *  in a Questions box up to 1.9; questions are now chosen in each
     *  query's From these documents, so this can only be removed. */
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

function parseQueryDrag(e: React.DragEvent): { guid: string; name: string }[] {
  const json = e.dataTransfer.getData('application/x-magnolia-query')
  if (!json) return []
  try {
    const parsed = JSON.parse(json)
    return Array.isArray(parsed) ? parsed : [parsed]
  } catch { return [] }
}

function isQueryDrag(e: React.DragEvent): boolean {
  return e.dataTransfer.types.includes('application/x-magnolia-query')
}

/** Each saved query's results, run as the Query Results pane runs them
 *  (runQueryLive), so the counts here match what clicking the query
 *  shows. Questions chosen in an older version's Questions box narrow a
 *  survey's results to those questions. Shared with the report. */
export function runResultsQueries(
  queryGuids: string[],
  queries: Map<string, { query?: Query }>,
  questionScope: SurveyEntityRef[]
): { queryResults: Map<string, QueryResult[]>; missingDocCount: number } {
  const scoped = new Map<string, Set<string>>()
  for (const q of questionScope) {
    if (!scoped.has(q.sourceGuid)) scoped.set(q.sourceGuid, new Set())
    scoped.get(q.sourceGuid)!.add(q.id)
  }
  const inScope = (r: QueryResult) => {
    const questions = r.surveyCell && scoped.get(r.sourceGuid)
    return !questions || questions.has(r.surveyCell!.questionId)
  }
  const queryResults = new Map<string, QueryResult[]>()
  let missingDocCount = 0
  for (const qGuid of queryGuids) {
    const query = queries.get(qGuid)?.query
    if (!query) continue
    const { results, missingDocuments } = runQueryLive(query)
    queryResults.set(qGuid, scoped.size > 0 ? results.filter(inScope) : results)
    missingDocCount += missingDocuments.length
  }
  return { queryResults, missingDocCount }
}

export function ResultsInDocuments({ data: propData, savedConfig, inTab }: Props) {
  const { t } = useTranslation()
  const tableKeys = useGridKeyboard(t('tools.resultsInDocuments.label'))
  const live = useLiveAnalysisData()
  const [questionScope, setQuestionScope] = useState<QuestionScopeRef[]>(savedConfig?.questionScope ?? [])
  const data = useMemo(() => ({ ...propData, ...live }), [propData, live])
  // Once the user removes the auto-added Respondents grouping, don't
  // re-seed it (they can drag it back from the Document Browser).
  const [queryGuids, setQueryGuids] = useState<string[]>(savedConfig?.queryGuids ?? [])
  // Initial group-by state. Prefer the new `groupBy` if present, else
  // migrate the legacy `groupByTags` (string[] of tag guids) into the
  // tagged-union shape. Saved analyses created before category support
  // still load correctly; new saves only write `groupBy`.
  const [groupBy, setGroupBy] = useState<GroupByEntry[]>(() => {
    if (savedConfig?.groupBy) return savedConfig.groupBy
    if (savedConfig?.groupByTags) {
      return savedConfig.groupByTags.map((tagGuid) => ({ kind: 'tag', tagGuid }) as const)
    }
    return []
  })
  const [view, setView] = useState<GridView>('table')
  const visualMode = view === 'visual'
  const sankeyMode = view === 'sankey'
  const mapMode = view === 'map'
  const [binaryMode, setBinaryMode] = useState(false)
  const [dropOver, setDropOver] = useState(false)
  const [tagDropOver, setTagDropOver] = useState(false)
  const [analysisGuid] = useState(savedConfig?.guid ?? generateGuid())
  const [analysisName, setAnalysisName] = useState(savedConfig?.name ?? '')
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const isExisting = !!savedConfig?.guid

  // Dirty tracking (see useToolDirtyState).
  const currentConfig = useMemo(
    () => ({ queryGuids, groupBy, questionScope }),
    [queryGuids, groupBy, questionScope]
  )
  const [initialBaseline] = useState(() => {
    let initialGroupBy: GroupByEntry[] = []
    if (savedConfig?.groupBy) initialGroupBy = savedConfig.groupBy
    else if (savedConfig?.groupByTags) {
      initialGroupBy = savedConfig.groupByTags.map((tagGuid) => ({ kind: 'tag' as const, tagGuid }))
    }
    return {
      queryGuids: savedConfig?.queryGuids ?? [],
      groupBy: initialGroupBy,
      questionScope: savedConfig?.questionScope ?? []
    }
  })
  const { dirty, baseline, setBaseline } = useToolDirtyState(currentConfig, initialBaseline, inTab)

  const handleDiscard = useCallback(() => {
    setQueryGuids(baseline.queryGuids)
    setGroupBy(baseline.groupBy)
    setQuestionScope(baseline.questionScope ?? [])
  }, [baseline])

  // Map saved query guids to their definitions
  const queryMap = useMemo(() => {
    const m = new Map<string, { name: string; query?: Query }>()
    for (const sq of data.savedQueries || []) {
      m.set(sq.guid, { name: sq.name, query: sq.query })
    }
    return m
  }, [data.savedQueries])

  const sourceMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const s of data.sources) m.set(s.guid, s.name)
    return m
  }, [data.sources])

  // Run each query exactly as the Query Results pane does. `data` is a
  // dependency so results refresh when the project changes.
  const { queryResults, missingDocCount } = useMemo(
    () => runResultsQueries(queryGuids, queryMap, questionScope),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryGuids, queryMap, questionScope, data]
  )

  // Columns: union of all documents that appear in any query's results
  const resultSourceGuids = useMemo(() => {
    const guids = new Set<string>()
    for (const results of queryResults.values()) {
      for (const r of results) guids.add(r.sourceGuid)
    }
    return Array.from(guids)
  }, [queryResults])

  // Distinct documents with at least one result in any query — shown in
  // the Total row. Counts documents, not rows: grouping by tags can list a
  // document under several rows, and survey respondents share one source.
  const resultDocCount = resultSourceGuids.length
  const resultDocLabel = t('resultsInDocs.docCount', { count: resultDocCount })

  // Column build via the shared, survey-aware builder. Candidate sources
  // are the documents that appear in any query's results; surveys among
  // them expand into per-respondent bands when "Respondents" is active.
  const { columns, headerGroups, hasGroupedHeader } = useMemo(
    () => buildSurveyAwareColumns(groupBy, data, resultSourceGuids, sourceMap),
    [resultSourceGuids, groupBy, data, sourceMap]
  )

  // Auto-add a Group-by chip for each survey and notebook in scope.
  const dismissAutoGroup = useAutoGroupBy(resultSourceGuids, data, savedConfig, setGroupBy)

  // Grid: queryGuids.length rows × columns.length cols. A respondent
  // column counts only the results from that respondent's cells (query
  // results carry surveyCell.respondentId); other columns match by
  // source guid as before.
  const grid = useMemo(() => {
    return queryGuids.map((qGuid) => {
      const results = queryResults.get(qGuid) || []
      // A tag column holds only the survey cells the tag covers.
      return columns.map((col) => resultsInColumn(results, col, data).length)
    })
  }, [queryGuids, queryResults, columns, data])

  // Row totals count each result once: not the subtotal columns (which
  // repeat their parts), and not twice for a document in two of the
  // groups shown.
  const rowTotals = useMemo(
    () => queryGuids.map((qGuid) => resultRowTotal(queryResults.get(qGuid) || [], columns, data)),
    [queryGuids, queryResults, columns, data]
  )
  const colTotals = useMemo(() => {
    if (grid.length === 0) return columns.map(() => 0)
    return columns.map((_, j) => grid.reduce((sum, row) => sum + row[j], 0))
  }, [grid, columns])
  const grandTotal = useMemo(() => rowTotals.reduce((a, b) => a + b, 0), [rowTotals])
  // Heatmap intensity is calibrated to the tag-cell range so that
  // subtotals (which are typically much larger) don't drown out the
  // individual tag colours.
  const maxVal = useMemo(() => {
    let m = 1
    for (let i = 0; i < grid.length; i++) {
      for (let j = 0; j < grid[i].length; j++) {
        if (columns[j].isSubtotal) continue
        if (grid[i][j] > m) m = grid[i][j]
      }
    }
    return m
  }, [grid, columns])

  // Binary (incidence) view: each cell shows 1 if the query returned
  // any hits in that document/group, else 0; the margins re-sum those
  // 0/1s (so a query total reads as "matched in N documents").
  // Recomputed with the same reducers as the count totals above —
  // including the subtotal-column exclusion from row totals.
  const binaryGrid = useMemo(() => binarizeGrid(grid), [grid])
  const binaryRowTotals = useMemo(
    () => binaryGrid.map((row) => row.reduce((sum, val, j) => (columns[j].isSubtotal ? sum : sum + val), 0)),
    [binaryGrid, columns]
  )
  const binaryColTotals = useMemo(
    () => (binaryGrid.length === 0 ? columns.map(() => 0) : columns.map((_, j) => binaryGrid.reduce((sum, row) => sum + row[j], 0))),
    [binaryGrid, columns]
  )
  const binaryGrandTotal = useMemo(() => binaryRowTotals.reduce((a, b) => a + b, 0), [binaryRowTotals])

  const showGrid = binaryMode ? binaryGrid : grid
  const showRowTotals = binaryMode ? binaryRowTotals : rowTotals
  const showColTotals = binaryMode ? binaryColTotals : colTotals
  const showGrandTotal = binaryMode ? binaryGrandTotal : grandTotal
  const showMaxVal = binaryMode ? 1 : maxVal

  // Per-row metadata for the flipped table layout. Each entry mirrors a
  // column-spec but tells the renderer whether to draw the spanning
  // category-name cell on the left for that row (only for the first row
  // of each category band) and how many rows the band covers.
  const rowLayout = useMemo(() => {
    const layout: { groupLabel: string | null; isGroupStart: boolean; groupSpan: number }[] = []
    for (const g of headerGroups) {
      for (let i = 0; i < g.span; i++) {
        layout.push({ groupLabel: g.label, isGroupStart: i === 0, groupSpan: g.span })
      }
    }
    while (layout.length < columns.length) {
      layout.push({ groupLabel: null, isGroupStart: true, groupSpan: 1 })
    }
    return layout
  }, [columns, headerGroups])

  const addQueries = useCallback((items: { guid: string }[]) => {
    setQueryGuids((prev) => {
      const existing = new Set(prev)
      return [...prev, ...items.map((q) => q.guid).filter((g) => !existing.has(g))]
    })
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDropOver(false)
    const items = parseQueryDrag(e)
    if (items.length > 0) addQueries(items)
  }, [addQueries])

  // Survey-cell scope carried into a generated query: any questions an
  // older analysis chose plus, for a respondent / tagged item column, that
  // column's narrowing. Items are the table's columns here (the layout
  // is transposed), so `col` is an item column.
  const surveyScope = useCallback((col?: { respondentRef?: SurveyEntityRef; tagScopeGuids?: string[] }): SurveyCellScopeArgs | undefined => {
    const s: SurveyCellScopeArgs = {}
    if (questionScope.length > 0) s.questionScope = questionScope.map((q) => ({ sourceGuid: q.sourceGuid, id: q.id }))
    if (col?.respondentRef) s.respondentScope = [col.respondentRef]
    if (col?.tagScopeGuids?.length) s.tagGuids = col.tagScopeGuids
    return s.questionScope || s.respondentScope || s.tagGuids ? s : undefined
  }, [questionScope])

  const handleCellClick = useCallback((rowIdx: number, colIdx: number) => {
    const val = grid[rowIdx][colIdx]
    if (val === 0) return
    const qGuid = queryGuids[rowIdx]
    const sq = queryMap.get(qGuid)
    if (!sq?.query) return
    const col = columns[colIdx]
    // Send the original query + the column's source GUIDs to the main window
    window.api.sendAnalysisAction('run-query-in-docs', sq.query, col.sourceGuids, surveyScope(col))
  }, [grid, queryGuids, queryMap, columns, surveyScope])

  // A total's drill-down shows what it adds up: its columns' cells (not
  // every document with results, which can hold cells no column covers).
  const membership = useMemo(() => ({
    sourceMembersByTag: data.tagMembers,
    respondentMembersByTag: data.respondentTagMembers ?? {},
    questionMembersByTag: data.questionTagMembers ?? {}
  }), [data.tagMembers, data.respondentTagMembers, data.questionTagMembers])
  const allColumnsCell = useMemo(
    () => cellOfColumns(columns, surveyScope()?.questionScope, membership),
    [columns, surveyScope, membership]
  )

  // Several queries' totals drill down to one query that finds what any
  // of them does: possible when they share their document filter (and
  // `within`). Otherwise there's no one query to show, and those totals
  // aren't clickable.
  const combinedQuery = useMemo((): Query | null => {
    const queries = queryGuids.map((g) => queryMap.get(g)?.query).filter((q): q is Query => !!q)
    if (queries.length === 0) return null
    if (queries.length === 1) return queries[0]
    const shared = (q: Query) => JSON.stringify({ documentFilter: q.documentFilter, within: q.within ?? null })
    if (queries.some((q) => shared(q) !== shared(queries[0]))) return null
    return { ...queries[0], codeCondition: { type: 'or', conditions: queries.map((q) => q.codeCondition) } }
  }, [queryGuids, queryMap])

  const handleRowTotalClick = useCallback((rowIdx: number) => {
    if (rowTotals[rowIdx] === 0) return
    const sq = queryMap.get(queryGuids[rowIdx])
    if (!sq?.query) return
    window.api.sendAnalysisAction('run-query-in-docs', sq.query, allColumnsCell.sourceGuids, allColumnsCell.scope)
  }, [rowTotals, queryGuids, queryMap, allColumnsCell])

  const handleColTotalClick = useCallback((colIdx: number) => {
    if (colTotals[colIdx] === 0 || !combinedQuery) return
    const col = columns[colIdx]
    window.api.sendAnalysisAction('run-query-in-docs', combinedQuery, col.sourceGuids, surveyScope(col))
  }, [colTotals, columns, combinedQuery, surveyScope])

  const handleGrandTotalClick = useCallback(() => {
    if (grandTotal === 0 || !combinedQuery) return
    window.api.sendAnalysisAction('run-query-in-docs', combinedQuery, allColumnsCell.sourceGuids, allColumnsCell.scope)
  }, [grandTotal, combinedQuery, allColumnsCell])

  // Sankey view: queries flow into document columns. Queries have no
  // colour of their own, so they walk the code colour presets. Subtotal
  // columns are left out — they would double-count their children.
  const colourPresets = useCodeColourPresets()
  const sankeyLeft = useMemo(
    () => queryGuids.map((g, i) => ({ id: g, label: queryMap.get(g)?.name || t('analysis.query'), color: colourPresets[i % colourPresets.length] })),
    [queryGuids, queryMap, t, colourPresets]
  )
  const sankeyRight = useMemo(() => columns.map((c) => ({ id: c.id, label: c.label })), [columns])

  // Map view: each query's documents where they come from, in the query's
  // Sankey colour. Built only while the map is shown.
  const mapSeries = useMemo((): QueriesMapSeries[] => {
    if (!mapMode) return []
    return sankeyLeft.map((q) => {
      const counts = new Map<string, number>()
      for (const r of queryResults.get(q.id) || []) counts.set(r.sourceGuid, (counts.get(r.sourceGuid) ?? 0) + 1)
      return { id: q.id, label: q.label, colour: q.color, documents: [...counts].map(([guid, count]) => ({ guid, count })) }
    })
  }, [mapMode, sankeyLeft, queryResults])
  const mapGroups = useMemo(() => (mapMode ? mapGroupsOf(columns, headerGroups) : []), [mapMode, columns, headerGroups])
  // A document in the map's list: that query's results in it.
  const handleMapDocument = useCallback((qGuid: string, docGuid: string) => {
    const sq = queryMap.get(qGuid)
    if (!sq?.query) return
    window.api.sendAnalysisAction('run-query-in-docs', sq.query, [docGuid], surveyScope())
  }, [queryMap, surveyScope])
  const sankeyExclude = useMemo(
    () => new Set(columns.map((c, j) => (c.isSubtotal ? j : -1)).filter((j) => j >= 0)),
    [columns]
  )

  const handleExportCsv = useCallback(() => {
    // CSV mirrors the on-screen orientation: items down the rows,
    // queries across the columns. With a category in play, the leading
    // column carries the category name (repeated across its rows so a
    // spreadsheet can pivot/group on it).
    const queryNames = queryGuids.map((g) => queryMap.get(g)?.name || '')
    const headerRow: string[] = []
    if (hasGroupedHeader) headerRow.push(t('analysis.category'))
    headerRow.push(t('analysis.item'), ...queryNames, t('analysis.total'), t('analysis.pctOfTotal'))
    const rows: string[][] = [headerRow]
    for (let j = 0; j < columns.length; j++) {
      const col = columns[j]
      const layout = rowLayout[j]
      const row: string[] = []
      if (hasGroupedHeader) row.push(layout.groupLabel ?? '')
      row.push(col.label)
      for (let i = 0; i < queryGuids.length; i++) row.push(String(showGrid[i][j]))
      row.push(String(showColTotals[j]), csvPctOfTotal(showColTotals[j], showGrandTotal))
      rows.push(row)
    }
    const totalRow: string[] = []
    if (hasGroupedHeader) totalRow.push('')
    totalRow.push(t('resultsInDocs.totalWithDocs', { docs: resultDocLabel }), ...showRowTotals.map(String), String(showGrandTotal), csvPctOfTotal(showGrandTotal, showGrandTotal))
    rows.push(totalRow)
    window.api.exportCsv(toCsv(rows), 'results-in-documents.csv').catch(reportExportFailure)
  }, [queryGuids, hasGroupedHeader, t, resultDocLabel, showRowTotals, showGrandTotal, queryMap, columns, rowLayout, showColTotals, showGrid])

  const handleTagDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setTagDropOver(false)
    // Shared parser + merge so all tools handle tag/category/folder/
    // respondents drops identically.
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
      toolType: 'results-in-documents',
      name,
      config: { queryGuids, groupBy, questionScope }
    })
    setBaseline({ queryGuids, groupBy, questionScope })
    if (inTab) inTab.onSaved(analysisGuid, name)
    else setTimeout(() => window.close(), 200)
  }, [analysisGuid, queryGuids, groupBy, questionScope, inTab, setBaseline])

  useRegisterToolSave(inTab?.tabId, () => {
    if (isExisting) {
      handleSave(analysisName)
      return true
    }
    setShowSaveDialog(true)
    return false
  })

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ padding: '14px 20px 6px', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)' }}>
          <Icon icon={faFileSearchCorner} className="analysis-header-icon" style={{ fontSize: 16 }} />
          {t('tools.resultsInDocuments.label')}{isExisting ? ':' : ''}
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
        {/* Group by \u2014 entire section is the drop target. */}
        <div
          className="analysis-section"
          style={{ marginBottom: 14, position: 'relative' }}
          onDragOver={(e) => {
            const types = e.dataTransfer.types
            if (
              types.includes('application/x-magnolia-tag') ||
              types.includes('application/x-magnolia-category') ||
              types.includes('application/x-magnolia-folder')
            ) {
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
          {tagDropOver && (
            <div style={{
              position: 'absolute', inset: 0,
              background: 'color-mix(in srgb, var(--accent) 8%, transparent)',
              border: '2px dashed var(--accent)',
              borderRadius: 'var(--radius-md)',
              pointerEvents: 'none'
            }} />
          )}
          <div style={{ position: 'relative', zIndex: 1 }}>
            <GroupByChips
              groupBy={groupBy}
              data={data}
              candidateSourceGuids={resultSourceGuids}
              onRemove={handleRemoveGroupBy}
            />
          </div>
        </div>

        {/* Questions chosen in the Questions box of an older version. */}
        {questionScope.length > 0 && (
          <div className="analysis-section" style={{ marginBottom: 14, display: 'flex', alignItems: 'center', gap: 12, fontSize: 11, color: 'var(--text-secondary)' }}>
            <span style={{ flex: 1 }}>
              {t('resultsInDocs.legacyQuestions', { count: questionScope.length })}
            </span>
            <button className="secondary" style={{ fontSize: 10, padding: '3px 8px', flexShrink: 0 }} onClick={() => setQuestionScope([])}>
              {t('resultsInDocs.countAllQuestions')}
            </button>
          </div>
        )}

        {/* Missing documents warning */}
        {missingDocCount > 0 && (
          <div
            style={{
              padding: '8px 12px',
              marginBottom: 14,
              borderRadius: 'var(--radius-md)',
              background: 'color-mix(in srgb, #e0a020 12%, transparent)',
              border: '1px solid color-mix(in srgb, #e0a020 30%, transparent)',
              fontSize: 'var(--font-size-sm)',
              color: 'var(--text-secondary)'
            }}
          >
            {t('resultsInDocs.missingDocs', { count: missingDocCount })}
          </div>
        )}

        {/* Results Grid \u2014 entire section accepts query drops. */}
        <div
          className="analysis-section"
          style={{ position: 'relative' }}
          onDragOver={(e) => { if (isQueryDrag(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setDropOver(true) } }}
          onDragLeave={() => setDropOver(false)}
          {...dropZone(t('analysis.results'))}
          onDrop={handleDrop}
        >
          <div className="results-toolbar" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, position: 'relative', zIndex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-secondary)', marginInlineEnd: 4 }}>{t('analysis.results')}</span>
              <SegmentedControl
                label={t('analysis.view')}
                value={view}
                onChange={setView}
                options={[
                  { value: 'table', label: t('analysis.viewTable'), title: t('analysis.viewTableTitle') },
                  { value: 'visual', label: t('analysis.viewVisual'), title: t('analysis.viewVisualTitle') },
                  { value: 'sankey', label: t('analysis.viewSankey'), title: t('resultsInDocs.sankeyTitle') },
                  { value: 'map', label: t('analysis.viewMap'), title: t('resultsInDocs.mapTitle') }
                ]}
              />
              {!mapMode && <SegmentedControl
                label={t('analysis.values')}
                value={binaryMode ? 'binary' : 'counts'}
                onChange={(v) => setBinaryMode(v === 'binary')}
                options={[
                  { value: 'counts', label: t('analysis.valuesCounts'), title: t('analysis.valuesCountsTitle') },
                  { value: 'binary', label: t('analysis.valuesBinary'), title: t('resultsInDocs.binaryTitle') }
                ]}
              />}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="secondary" style={{ fontSize: 10, padding: '3px 8px' }} onClick={handleExportCsv} disabled={queryGuids.length === 0}>
                {t('analysis.exportCsv')}
              </button>
            </div>
          </div>

          {queryGuids.length === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', position: 'relative', zIndex: 1 }}>
              {t('resultsInDocs.dropHint')}
            </div>
          ) : mapMode ? (
            <QueriesMap series={mapSeries} sources={data.sources} groups={mapGroups} onDocumentClick={handleMapDocument} />
          ) : sankeyMode ? (
            <div style={{ overflowX: 'auto' }}>
              <SankeyView
                left={sankeyLeft}
                right={sankeyRight}
                values={showGrid}
                leftTitle={t('analysis.queries')}
                rightTitle={t('analysis.documents')}
                excludeRight={sankeyExclude}
                onLinkClick={handleCellClick}
                onLeftClick={handleRowTotalClick}
                onRightClick={handleColTotalClick}
              />
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table {...tableKeys} style={{ borderCollapse: 'collapse', fontSize: 11 }}>
                <thead>
                  <tr>
                    {/* Empty cells above the left-side label column(s).
                        With grouping, two label columns: outer (category)
                        + inner (tag/subtotal label). Without grouping,
                        one label column. */}
                    <th
                      colSpan={hasGroupedHeader ? 2 : 1}
                      style={{
                        padding: 4,
                        borderBottom: '1px solid var(--border-color)',
                        textAlign: 'start',
                        minWidth: hasGroupedHeader ? 240 : 140
                      }}
                    />
                    {queryGuids.map((qGuid) => (
                      <th
                        key={qGuid}
                        style={{
                          width: 50, minWidth: 50, maxWidth: 50,
                          borderBottom: '1px solid var(--border-color)',
                          verticalAlign: 'bottom', height: 80, padding: 0, position: 'relative'
                        }}
                      >
                        {/* Remove button anchored top-right so it doesn't
                            collide with the rotated label at the bottom. */}
                        <span
                          {...keyActivate({ label: t('common.remove') })}
                          onClick={() => setQueryGuids((p) => p.filter((g) => g !== qGuid))}
                          title={t('resultsInDocs.removeQuery')}
                          style={{
                            position: 'absolute', top: 2, insetInlineEnd: 2,
                            fontSize: 9, color: 'var(--text-muted)',
                            cursor: 'pointer', padding: '0 3px',
                            opacity: 0.5,
                            transition: 'opacity 0.1s'
                          }}
                          onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
                          onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.5')}
                        >
                          <Icon icon={faXmark} />
                        </span>
                        <div style={{
                          position: 'absolute', bottom: 6, left: '50%',
                          transformOrigin: 'bottom left', transform: 'rotate(-20deg)',
                          whiteSpace: 'nowrap', fontSize: 10,
                          overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 130
                        }}>
                          {truncate(queryMap.get(qGuid)?.name || t('analysis.query'), 24)}
                        </div>
                      </th>
                    ))}
                    <th style={{ width: 50, minWidth: 50, maxWidth: 50, borderBottom: '1px solid var(--border-color)', verticalAlign: 'bottom', height: 80, padding: 0, position: 'relative' }}>
                      <div style={{ position: 'absolute', bottom: 6, left: '50%', transformOrigin: 'bottom left', transform: 'rotate(-20deg)', whiteSpace: 'nowrap', fontSize: 10, fontWeight: 700 }}>{t('analysis.total')}</div>
                    </th>
                    <th title={t('analysis.rowTotalPct')} style={{ width: 50, minWidth: 50, maxWidth: 50, background: 'color-mix(in srgb, var(--text-secondary) 6%, transparent)', borderBottom: '1px solid var(--border-color)', verticalAlign: 'bottom', height: 80, padding: 0, position: 'relative' }}>
                      <div style={{ position: 'absolute', bottom: 6, left: '50%', transformOrigin: 'bottom left', transform: 'rotate(-20deg)', whiteSpace: 'nowrap', fontSize: 10, fontWeight: 700, fontStyle: 'italic', color: 'var(--text-secondary)' }}>{t('analysis.pctOfTotal')}</div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {columns.map((col, j) => {
                    const layout = rowLayout[j]
                    return (
                      <tr key={col.id}>
                        {/* Left label cell(s). When grouped, the outer cell
                            holds the category name and rowSpans across all
                            of its children + subtotal; standalone tag rows
                            merge the two label columns with colSpan. */}
                        {hasGroupedHeader ? (
                          layout.isGroupStart ? (
                            layout.groupLabel === null ? (
                              <td
                                colSpan={2}
                                style={{
                                  padding: '4px 6px',
                                  borderBottom: '1px solid var(--border-color)',
                                  fontWeight: 600,
                                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                                  maxWidth: 240,
                                  fontStyle: col.isSubtotal ? 'italic' : undefined,
                                  color: col.isSubtotal ? 'var(--text-secondary)' : undefined
                                }}
                              >
                                {truncate(col.label, 36)}
                              </td>
                            ) : (
                              <>
                                <td
                                  rowSpan={layout.groupSpan}
                                  style={{
                                    padding: '4px 6px',
                                    borderBottom: '1px solid var(--border-color)',
                                    borderInlineEnd: '1px solid var(--border-color)',
                                    fontWeight: 700,
                                    fontSize: 10,
                                    color: 'var(--text-secondary)',
                                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                                    maxWidth: 140,
                                    verticalAlign: 'top'
                                  }}
                                  title={layout.groupLabel}
                                >
                                  {layout.groupLabel}
                                </td>
                                <td style={{
                                  padding: '4px 6px',
                                  borderBottom: '1px solid var(--border-color)',
                                  borderTop: col.isSubtotal ? '1px solid var(--border-color)' : undefined,
                                  fontWeight: col.isSubtotal ? 700 : 500,
                                  fontStyle: col.isSubtotal ? 'italic' : undefined,
                                  color: col.isSubtotal ? 'var(--text-secondary)' : undefined,
                                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                                  maxWidth: 140
                                }}>
                                  {truncate(col.label, 22)}
                                </td>
                              </>
                            )
                          ) : (
                            <td style={{
                              padding: '4px 6px',
                              borderBottom: '1px solid var(--border-color)',
                              borderTop: col.isSubtotal ? '1px solid var(--border-color)' : undefined,
                              fontWeight: col.isSubtotal ? 700 : 500,
                              fontStyle: col.isSubtotal ? 'italic' : undefined,
                              color: col.isSubtotal ? 'var(--text-secondary)' : undefined,
                              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                              maxWidth: 140
                            }}>
                              {truncate(col.label, 22)}
                            </td>
                          )
                        ) : (
                          <td style={{
                            padding: '4px 6px',
                            borderBottom: '1px solid var(--border-color)',
                            fontWeight: 600,
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                            maxWidth: 200
                          }}>
                            {truncate(col.label, 28)}
                          </td>
                        )}
                        {/* One cell per query column */}
                        {queryGuids.map((qGuid, i) => {
                          const val = showGrid[i][j]
                          // Clamp the ratio at 1: subtotal cells exceed
                          // maxVal (which deliberately excludes subtotals
                          // so the heatmap isn't dominated by them), and
                          // an unclamped ratio would push the box past
                          // the cell height and stretch the row.
                          const ratio = val > 0 ? Math.min(1, val / showMaxVal) : 0
                          // Max box size = cell height (32) − vertical
                          // padding (2 × 4 px), with a small breathing
                          // gap so visual-mode rows match numeric-mode
                          // rows exactly (no anti-aliasing / line-box jump).
                          const boxSize = val > 0 ? 6 + ratio * 18 : 3
                          const boxColor = val > 0 ? visualBoxColour(ratio) : 'var(--bg-tertiary)'
                          return (
                            <td {...gridCell()} key={qGuid} onClick={() => handleCellClick(i, j)} style={{
                              width: 50, minWidth: 50, maxWidth: 50, padding: 0,
                              borderBottom: '1px solid var(--border-color)',
                              // Subtotal rows: bold, faint band background,
                              // top border marking the aggregate row at the
                              // bottom of the category band.
                              borderTop: col.isSubtotal ? '1px solid var(--border-color)' : undefined,
                              background: col.isSubtotal ? 'color-mix(in srgb, var(--text-secondary) 6%, transparent)' : undefined,
                              fontWeight: col.isSubtotal ? 700 : undefined,
                              cursor: val > 0 ? 'pointer' : 'default',
                              ...(val === 0 ? ZERO_CELL : null)
                            }}>
                              {/* Fixed-height inner box pins the cell to
                                  32 px in both modes — see CodesInDocs. */}
                              <div style={{ height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                {visualMode ? (
                                  <div style={{ width: boxSize, height: boxSize, background: boxColor, borderRadius: 2 }} title={formatNumber(val)} />
                                ) : formatNumber(val)}
                              </div>
                            </td>
                          )
                        })}
                        {/* Per-row total (across queries) */}
                        <td {...gridCell()} onClick={() => handleColTotalClick(j)} style={{
                          width: 50, minWidth: 50, maxWidth: 50, height: 32,
                          borderBottom: '1px solid var(--border-color)',
                          borderInlineStart: '2px solid var(--border-color)',
                          borderTop: col.isSubtotal ? '1px solid var(--border-color)' : undefined,
                          background: col.isSubtotal ? 'color-mix(in srgb, var(--text-secondary) 6%, transparent)' : undefined,
                          textAlign: 'center',
                          fontWeight: 700,
                          cursor: showColTotals[j] > 0 && combinedQuery ? 'pointer' : 'default',
                          ...(showColTotals[j] === 0 ? ZERO_CELL : null)
                        }}>
                          {formatNumber(showColTotals[j])}
                        </td>
                        {/* Row total as % of grand total */}
                        <td style={{
                          width: 50, minWidth: 50, maxWidth: 50, height: 32,
                          borderBottom: '1px solid var(--border-color)',
                          borderTop: col.isSubtotal ? '1px solid var(--border-color)' : undefined,
                          background: 'color-mix(in srgb, var(--text-secondary) 6%, transparent)',
                          textAlign: 'center', fontStyle: 'italic', fontWeight: 600, fontSize: 10,
                          color: 'var(--text-secondary)'
                        }}>
                          {pctOfTotal(showColTotals[j], showGrandTotal) || '–'}
                        </td>
                      </tr>
                    )
                  })}
                  {/* Total row: per-query totals across rows + grand total */}
                  <tr>
                    <td
                      colSpan={hasGroupedHeader ? 2 : 1}
                      style={{ padding: '4px 6px', borderTop: '2px solid var(--border-color)', fontWeight: 700 }}
                    >
                      {t('analysis.total')}
                      <span style={{ marginInlineStart: 6, fontWeight: 400, fontSize: 11, color: 'var(--text-secondary)' }}>
                        ({resultDocLabel})
                      </span>
                    </td>
                    {showRowTotals.map((rt, i) => (
                      <td {...gridCell()} key={queryGuids[i]} onClick={() => handleRowTotalClick(i)} style={{
                        width: 50, minWidth: 50, maxWidth: 50, height: 32,
                        borderTop: '2px solid var(--border-color)',
                        textAlign: 'center',
                        fontWeight: 700,
                        cursor: rt > 0 ? 'pointer' : 'default',
                        ...(rt === 0 ? ZERO_CELL : null)
                      }}>
                        {formatNumber(rt)}
                      </td>
                    ))}
                    <td {...gridCell()} onClick={handleGrandTotalClick} style={{
                      width: 50, minWidth: 50, maxWidth: 50, height: 32,
                      borderTop: '2px solid var(--border-color)',
                      borderInlineStart: '2px solid var(--border-color)',
                      textAlign: 'center',
                      fontWeight: 700,
                      cursor: showGrandTotal > 0 && combinedQuery ? 'pointer' : 'default',
                      ...(showGrandTotal === 0 ? ZERO_CELL : null)
                    }}>
                      {formatNumber(showGrandTotal)}
                    </td>
                    <td style={{
                      width: 50, minWidth: 50, maxWidth: 50, height: 32,
                      borderTop: '2px solid var(--border-color)',
                      background: 'color-mix(in srgb, var(--text-secondary) 6%, transparent)',
                      textAlign: 'center', fontStyle: 'italic', fontWeight: 600, fontSize: 10,
                      color: 'var(--text-secondary)'
                    }}>
                      {pctOfTotal(showGrandTotal, showGrandTotal) || '–'}
                    </td>
                  </tr>
                </tbody>
              </table>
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
