import { useState, useMemo, useCallback } from 'react'
import type { AnalysisInitData, SurveyEntityRef } from '../../models/types'
import { Icon, faFont } from '../Icon'
import { type DocumentFilterState } from '../DocumentSelector/DocumentSelector'
import { DocumentsSection } from './DocumentsSection'
import { documentFilterFromConfig } from './documents-filter'
import { toCsv, truncate, filteredSourcesOf, applySurveyCellScope, columnData, cellScopeOf } from './analysis-helpers'
import { stopWordsText } from './stop-words'
import { StopWordsPicker } from './StopWordsPicker'
import { countWords, sourceTexts, codedPassageTexts, queryPassageTexts, wordFilter, type WordQueryCodes } from './word-counts'
import {
  type TextSource,
  useCodeSets,
  allCodes,
  useQueryRuns,
  allResults,
  CountWordsIn,
  CodesSection,
  QueriesSection
} from './word-sources'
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
  type AnalysisColumn,
  type QuestionScopeRef
} from './survey-grouping'
import { useLiveAnalysisData } from './use-live-analysis-data'
import { EditableTitleSuffix } from '../EditableTitleSuffix'
import { renameSavedAnalysis } from '../../utils/rename-saved-analysis'
import { useColumnWindow } from '../../utils/use-column-window'
import { chartSvg } from './code-frequency-chart'
import { WordFrequencyChart } from './WordFrequencyChart'
import { cloudSvg, layoutWordBars, PAPER_ACCENT, topWords } from './word-frequency-chart'
import { ZERO_CELL } from './zero-cell'
import { useToolDirtyState } from '../../hooks/use-tool-dirty-state'
import { useRegisterToolSave } from '../../hooks/use-register-tool-save'
import { SegmentedControl } from './SegmentedControl'
import { useTranslation } from 'react-i18next'
import { formatNumber, currentLanguage } from '../../i18n'
import type { CellScope } from '../../utils/narrow-query'
import { gridCell, useGridKeyboard } from '../../utils/use-grid-keyboard'
import { dropZone } from '../../utils/key-activate'
import { reportExportFailure } from '../../utils/report-export-failure'

interface Props {
  data: AnalysisInitData
  savedConfig?: {
    docFilter: DocumentFilterState
    includeWords: string
    excludeWords: string
    wordCount: number
    /** None in those saved before there was a choice. */
    view?: WordView
    groupByTags?: string[]
    groupBy?: GroupByEntry[]
    /** Up to 1.9; now in docFilter (see documentFilterFromConfig). */
    questionScope?: QuestionScopeRef[]
    textSource?: TextSource
    codeGuids?: string[]
    includeSubcodes?: boolean
    queryGuids?: string[]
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

/** How the results are shown. */
type WordView = 'table' | 'bars' | 'cloud'

/** A column of the results: a document or group, one code's passages, or
 *  one saved query's results. */
type Series = AnalysisColumn & { codeGuid?: string; queryGuid?: string }

const BAND_TINT = 'color-mix(in srgb, var(--text-secondary) 4%, transparent)'
const cellStyle: React.CSSProperties = { height: 24, padding: '0 6px', borderBottom: '1px solid var(--border-color)', textAlign: 'center' }

export function WordFrequencies({ data: propData, savedConfig, inTab }: Props) {
  const { t } = useTranslation()
  const tableKeys = useGridKeyboard(t('tools.wordFrequencies.label'))
  const [docFilter, setDocFilter] = useState<DocumentFilterState>(documentFilterFromConfig(savedConfig))
  const [groupBy, setGroupBy] = useState<GroupByEntry[]>(
    () => savedConfig?.groupBy ?? migrateLegacyGroupBy(savedConfig?.groupByTags)
  )
  const [textSource, setTextSource] = useState<TextSource>(savedConfig?.textSource ?? 'documents')
  const [codeGuids, setCodeGuids] = useState<string[]>(savedConfig?.codeGuids ?? [])
  const [includeSubcodes, setIncludeSubcodes] = useState(savedConfig?.includeSubcodes ?? true)
  const [queryGuids, setQueryGuids] = useState<string[]>(savedConfig?.queryGuids ?? [])
  const coded = textSource === 'coded'
  // Saved queries choose their own documents and survey cells, so the
  // Document Selector's scope doesn't apply to them.
  const byQuery = textSource === 'query'
  const live = useLiveAnalysisData()
  const data = useMemo(() => {
    return applySurveyCellScope({ ...propData, ...live }, byQuery ? {} : docFilter)
  }, [propData, live, docFilter, byQuery])
  const [tagDropOver, setTagDropOver] = useState(false)
  const [includeWords, setIncludeWords] = useState(savedConfig?.includeWords ?? '')
  const [excludeWords, setExcludeWords] = useState(savedConfig?.excludeWords ?? stopWordsText(currentLanguage()))
  const [view, setView] = useState<WordView>(savedConfig?.view ?? 'table')
  // The document or group the charts show; null for All.
  const [chartColumn, setChartColumn] = useState<string | null>(null)
  const [wordCount, setWordCount] = useState(savedConfig?.wordCount ?? 30)
  const [analysisGuid] = useState(savedConfig?.guid ?? generateGuid())
  const [analysisName, setAnalysisName] = useState(savedConfig?.name ?? '')
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const isExisting = !!savedConfig?.guid

  // Dirty tracking (see useToolDirtyState).
  const currentConfig = useMemo(
    () => ({ docFilter, includeWords, excludeWords, wordCount, view, groupBy, textSource, codeGuids, includeSubcodes, queryGuids }),
    [docFilter, includeWords, excludeWords, wordCount, view, groupBy, textSource, codeGuids, includeSubcodes, queryGuids]
  )
  const [initialBaseline] = useState(() => ({
    docFilter: documentFilterFromConfig(savedConfig),
    includeWords: savedConfig?.includeWords ?? '',
    excludeWords: savedConfig?.excludeWords ?? stopWordsText(currentLanguage()),
    wordCount: savedConfig?.wordCount ?? 30,
    view: savedConfig?.view ?? 'table' as WordView,
    groupBy: savedConfig?.groupBy ?? migrateLegacyGroupBy(savedConfig?.groupByTags),
    textSource: savedConfig?.textSource ?? 'documents',
    codeGuids: savedConfig?.codeGuids ?? [],
    includeSubcodes: savedConfig?.includeSubcodes ?? true,
    queryGuids: savedConfig?.queryGuids ?? []
  }))
  const { dirty, baseline, setBaseline } = useToolDirtyState(currentConfig, initialBaseline, inTab)

  const handleDiscard = useCallback(() => {
    setDocFilter(baseline.docFilter)
    setIncludeWords(baseline.includeWords)
    setExcludeWords(baseline.excludeWords)
    setWordCount(baseline.wordCount)
    setView(baseline.view)
    setGroupBy(baseline.groupBy)
    setTextSource(baseline.textSource)
    setCodeGuids(baseline.codeGuids)
    setIncludeSubcodes(baseline.includeSubcodes)
    setQueryGuids(baseline.queryGuids)
  }, [baseline])

  const filteredSourceGuids = useMemo(
    () => filteredSourcesOf(data, docFilter),
    [data, docFilter]
  )

  // Survey-cell scope carried into a generated word query: the survey
  // questions and respondents chosen in From these documents plus, for a
  // respondent / tagged series, that series'
  // narrowing.
  const surveyScope = useCallback(
    (col?: { respondentRef?: SurveyEntityRef; tagScopeGuids?: string[] }): CellScope | undefined => cellScopeOf(docFilter, col),
    [docFilter]
  )

  // Auto-add a Group-by chip for each survey and notebook in scope.
  const dismissAutoGroup = useAutoGroupBy(filteredSourceGuids, data, savedConfig, setGroupBy)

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

  const filter = useMemo(() => wordFilter(includeWords, excludeWords), [includeWords, excludeWords])

  const sourceMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const s of data.sources) m.set(s.guid, s.name)
    return m
  }, [data.sources])

  const codeMap = useMemo(() => new Map(data.codes.map((c) => [c.guid, c])), [data.codes])

  const codeSets = useCodeSets(data.codes, codeGuids, includeSubcodes)
  const queryRuns = useQueryRuns(data, queryGuids, byQuery)

  // The columns: one per code when counting coded passages, and one per
  // query when counting query results. Otherwise the documents, or what
  // they're grouped by, from the shared, survey-aware builder.
  const { series, seriesGroups } = useMemo(() => {
    if (coded) {
      const perCode: Series[] = [...codeSets.keys()].map((g) => ({
        id: g, label: codeMap.get(g)!.name, sourceGuids: filteredSourceGuids, codeGuid: g
      }))
      return { series: perCode, seriesGroups: [] as { id: string; label: string | null; span: number }[] }
    }
    if (byQuery) {
      const perQuery: Series[] = [...queryRuns].map(([g, run]) => ({ id: g, label: run.name, sourceGuids: [], queryGuid: g }))
      return { series: perQuery, seriesGroups: [] as { id: string; label: string | null; span: number }[] }
    }
    const built = buildSurveyAwareColumns(groupBy, data, filteredSourceGuids, sourceMap, { includeSubtotals: true })
    return { series: built.columns as Series[], seriesGroups: built.headerGroups }
  }, [coded, byQuery, groupBy, data, filteredSourceGuids, sourceMap, codeSets, codeMap, queryRuns])

  // Per-series frequency maps. A code series counts its coded passages;
  // a respondent series counts only that respondent's codable cells, and
  // a tag series only the cells the tag covers (surveyCodableCells scoped
  // first); other series read the shared data directly.
  const seriesFreqs = useMemo(() => {
    return series.map((s) => {
      if (s.codeGuid) return countWords(codedPassageTexts(data, s.sourceGuids, codeSets.get(s.codeGuid)!).passages.map((p) => p.text), filter)
      if (s.queryGuid) return countWords(queryPassageTexts(data, queryRuns.get(s.queryGuid)!.results).passages.map((p) => p.text), filter)
      // A tag series holds only the survey cells the tag covers.
      const sd = columnData(s, data)
      return countWords(s.sourceGuids.flatMap((g) => sourceTexts(sd, g)), filter)
    })
  }, [series, data, codeSets, queryRuns, filter])

  // Every passage coded with any chosen code, or every result of the
  // chosen queries, overlaps merged.
  const allCodedPassages = useMemo(() => {
    if (coded) return codedPassageTexts(data, filteredSourceGuids, allCodes(codeSets))
    if (byQuery) return queryPassageTexts(data, allResults(queryRuns))
    return null
  }, [coded, codeSets, byQuery, queryRuns, data, filteredSourceGuids])

  // Overall word frequencies for ranking + table, counted once over the
  // filtered sources (or once over all the chosen codes' passages).
  // Summing the series instead would count words twice: subtotal series
  // repeat their parts, a document tagged into two columns appears in
  // both, an expanded survey has a whole-survey subtotal beside its
  // respondents, and a passage can carry two of the chosen codes.
  const totalFreq = useMemo(
    () => allCodedPassages
      ? countWords(allCodedPassages.passages.map((p) => p.text), filter)
      : countWords(filteredSourceGuids.flatMap((g) => sourceTexts(data, g)), filter),
    [allCodedPassages, data, filteredSourceGuids, filter]
  )
  const wordFreqs = useMemo(() => topWords(totalFreq), [totalFreq])
  const displayWords = useMemo(() => wordFreqs.slice(0, wordCount), [wordFreqs, wordCount])

  // The charts' list: everything counted, then every column, under its
  // band's heading.
  const bands = useMemo(() => seriesGroups.flatMap((g) => new Array<string | null>(g.span).fill(g.label)), [seriesGroups])
  const chartColumns = useMemo(
    () => [{ id: 'all', label: t('words.all'), band: null }, ...series.map((s, j) => ({ id: s.id, label: s.label, band: bands[j] ?? null }))],
    [series, bands, t]
  )
  const chartAt = Math.max(0, chartColumns.findIndex((c) => c.id === chartColumn))
  /** The chosen column's own most frequent words. */
  const chartWords = useMemo(
    () => (view === 'table' ? [] : topWords(chartAt === 0 ? totalFreq : seriesFreqs[chartAt - 1], wordCount)),
    [view, chartAt, totalFreq, seriesFreqs, wordCount]
  )
  // Only the table's columns in view are drawn (see use-column-window).
  const colWidths = useMemo(() => series.map(() => 60), [series])
  const win = useColumnWindow(colWidths)
  const shown = series.slice(win.start, win.end)
  const shownGroups = useMemo(() => {
    let cursor = 0
    return seriesGroups.flatMap((g) => {
      const span = Math.max(0, Math.min(cursor + g.span, win.end) - Math.max(cursor, win.start))
      cursor += g.span
      return span > 0 ? [{ g, span }] : []
    })
  }, [seriesGroups, win.start, win.end])
  const hasBands = bands.some((b) => b !== null)
  const spacer = (px: number) =>
    px > 0 ? <td aria-hidden="true" style={{ width: px, minWidth: px, maxWidth: px, padding: 0, borderBottom: '1px solid var(--border-color)' }} /> : null

  const handleExportCsv = useCallback(() => {
    const rows: string[][] = [[t('words.word'), t('words.all'), ...series.map((s, j) => (bands[j] ? `${bands[j]}: ${s.label}` : s.label))]]
    for (const [word, count] of wordFreqs) {
      rows.push([word, String(count), ...seriesFreqs.map((f) => String(f.get(word) ?? 0))])
    }
    window.api.exportCsv(toCsv(rows), 'word-frequencies.csv').catch(reportExportFailure)
  }, [t, wordFreqs, series, bands, seriesFreqs])

  const handleExportChart = useCallback(() => {
    const { band, label } = chartColumns[chartAt]
    const heading = band ? `${band}, ${label}` : label
    const svg = view === 'cloud' ? cloudSvg(chartWords, 800, 480, heading) : chartSvg(layoutWordBars(chartWords, 800, PAPER_ACCENT, document.documentElement.dir === 'rtl'), heading)
    window.api.exportSvg(svg, view === 'cloud' ? 'word-frequencies-cloud.svg' : 'word-frequencies-bar.svg').catch(reportExportFailure)
  }, [chartColumns, chartAt, view, chartWords])

  // Search for a word: in a column's documents and passages when given,
  // otherwise across everything the tool counted.
  const handleWordClick = useCallback((word: string, s?: Series) => {
    const queryCodes = (guids: string[]): WordQueryCodes => ({ codeGuids: guids, includeSubcodes })
    if (s?.queryGuid) {
      window.api.sendAnalysisAction('run-word-query', word, [], undefined, undefined, [s.queryGuid])
    } else if (byQuery) {
      window.api.sendAnalysisAction('run-word-query', word, [], undefined, undefined, [...queryRuns.keys()])
    } else if (s?.codeGuid) {
      window.api.sendAnalysisAction('run-word-query', word, s.sourceGuids, surveyScope(), queryCodes([s.codeGuid]))
    } else if (coded) {
      window.api.sendAnalysisAction('run-word-query', word, filteredSourceGuids, surveyScope(), queryCodes([...codeSets.keys()]))
    } else if (s && s.id !== '__other') {
      window.api.sendAnalysisAction('run-word-query', word, s.sourceGuids, surveyScope(s))
    } else {
      window.api.sendAnalysisAction('run-word-query', word, filteredSourceGuids, surveyScope())
    }
  }, [coded, codeSets, includeSubcodes, byQuery, queryRuns, filteredSourceGuids, surveyScope])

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
      toolType: 'word-frequencies',
      name,
      config: { docFilter, includeWords, excludeWords, wordCount, view, groupBy, textSource, codeGuids, includeSubcodes, queryGuids }
    })
    setBaseline({ docFilter, includeWords, excludeWords, wordCount, view, groupBy, textSource, codeGuids, includeSubcodes, queryGuids })
    if (inTab) inTab.onSaved(analysisGuid, name)
    else setTimeout(() => window.close(), 200)
  }, [analysisGuid, docFilter, includeWords, excludeWords, wordCount, view, groupBy, textSource, codeGuids, includeSubcodes, queryGuids, inTab, setBaseline])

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
          <Icon icon={faFont} className="analysis-header-icon" style={{ fontSize: 16 }} />
          {t('tools.wordFrequencies.label')}{isExisting ? ':' : ''}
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
        <CountWordsIn
          value={textSource}
          onChange={setTextSource}
          codedTitle={t('words.freqCodedTitle')}
          queryTitle={t('words.freqQueryTitle')}
        />

        {byQuery ? (
          <QueriesSection runs={queryRuns} onChangeQueries={setQueryGuids} boxCount={allCodedPassages?.boxCount ?? 0} />
        ) : (
          <DocumentsSection data={data} filter={docFilter} onChange={setDocFilter} filteredSourceGuids={filteredSourceGuids} />
        )}

        {coded ? (
          <CodesSection
            codes={data.codes}
            codeSets={codeSets}
            onChangeCodes={setCodeGuids}
            includeSubcodes={includeSubcodes}
            onChangeIncludeSubcodes={setIncludeSubcodes}
            boxCount={allCodedPassages?.boxCount ?? 0}
          />
        ) : byQuery ? null : (
          /* Group by \u2014 entire section is the drop target. */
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
        )}

        {/* Include/Exclude words */}
        <div style={{ display: 'flex', gap: 14, marginBottom: 14 }}>
          <div className="analysis-section" style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>{t('analysis.onlyTheseWords')}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6 }}>{t('words.onlyHint')}</div>
            <textarea aria-label={t('analysis.onlyTheseWords')}
              value={includeWords}
              onChange={(e) => setIncludeWords(e.target.value)}
              placeholder={t('analysis.wordsPlaceholder')}
              style={{ width: '100%', height: 60, resize: 'vertical' }}
            />
          </div>
          <div className="analysis-section" style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>{t('analysis.leaveOutWords')}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6 }}>{t('words.stopWordsHint')}</div>
            <StopWordsPicker value={excludeWords} onChange={setExcludeWords} />
            <textarea aria-label={t('analysis.leaveOutWords')}
              value={excludeWords}
              onChange={(e) => setExcludeWords(e.target.value)}
              style={{ width: '100%', height: 60, resize: 'vertical' }}
            />
          </div>
        </div>

        {/* Results */}
        <div className="analysis-section" style={{ marginBottom: 14 }}>
          <div className="results-toolbar" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-secondary)', marginInlineEnd: 4 }}>{t('analysis.results')}</span>
              <SegmentedControl
                label={t('analysis.view')}
                value={view}
                onChange={setView}
                options={[
                  { value: 'table', label: t('analysis.viewTable'), title: t('analysis.viewTableTitle') },
                  { value: 'bars', label: t('words.barChart') },
                  { value: 'cloud', label: t('words.wordCloud') }
                ]}
              />
              <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t('words.showCount')}
                <input type="number" min={5} max={200} value={wordCount} onChange={(e) => setWordCount(Number(e.target.value))}
                  style={{ width: 50, marginInlineStart: 4 }}
                />
              </label>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t('words.wordsCount', { count: wordFreqs.length })}</span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="secondary" style={{ fontSize: 10, padding: '3px 8px' }} onClick={handleExportCsv} disabled={wordFreqs.length === 0}>{t('analysis.exportCsv')}</button>
              {view !== 'table' && (
                <button className="secondary" style={{ fontSize: 10, padding: '3px 8px' }} onClick={handleExportChart} disabled={chartWords.length === 0}>{t('analysis.exportSvg')}</button>
              )}
            </div>
          </div>

          {displayWords.length === 0 ? (
            <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' }}>
              {coded && codeSets.size === 0
                ? t('words.freqDragCodes')
                : byQuery && queryRuns.size === 0
                  ? t('words.freqDragQueries')
                  : t('words.noWords')}
            </div>
          ) : view !== 'table' ? (
            <WordFrequencyChart
              view={view}
              columns={chartColumns}
              selected={chartAt}
              words={chartWords}
              onSelect={(j) => setChartColumn(chartColumns[j].id)}
              onOpen={(word) => handleWordClick(word, series[chartAt - 1])}
            />
          ) : (
            <div ref={win.ref} style={{ overflowX: 'auto' }} tabIndex={0} role="region" aria-label={t('tools.wordFrequencies.label')}>
              {/* Room at the end for the last column's slanted label. */}
              <table {...tableKeys} style={{ borderCollapse: 'collapse', fontSize: 11, marginInlineEnd: 140 }}>
                <thead>
                  {hasBands && (
                    <tr>
                      <th colSpan={2} style={{ borderBottom: '1px solid var(--border-color)' }} />
                      {spacer(win.before)}
                      {shownGroups.map(({ g, span }) => (
                        <th
                          key={g.id}
                          colSpan={span}
                          title={g.label ?? undefined}
                          style={{ padding: '4px 6px', borderBottom: '1px solid var(--border-color)', background: g.label !== null ? BAND_TINT : undefined, textAlign: 'center', fontSize: 10, fontWeight: 700, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: span * 60 }}
                        >
                          {g.label ?? ''}
                        </th>
                      ))}
                      {spacer(win.after)}
                    </tr>
                  )}
                  <tr>
                    <th style={{ padding: '4px 6px', borderBottom: '1px solid var(--border-color)', textAlign: 'start', minWidth: 100, verticalAlign: 'bottom' }}>{t('words.word')}</th>
                    <th style={{ padding: '4px 6px', borderBottom: '1px solid var(--border-color)', width: 60, minWidth: 60, verticalAlign: 'bottom' }}>{t('words.all')}</th>
                    {spacer(win.before)}
                    {shown.map((s, k) => (
                      <th
                        key={s.id}
                        style={{ width: 60, minWidth: 60, maxWidth: 60, height: 80, padding: 0, position: 'relative', borderBottom: '1px solid var(--border-color)', background: bands[win.start + k] ? BAND_TINT : undefined }}
                      >
                        <div
                          title={s.label}
                          style={{ position: 'absolute', bottom: 6, left: '50%', transformOrigin: 'bottom left', transform: 'rotate(-20deg)', whiteSpace: 'nowrap', fontSize: 10, fontStyle: s.isSubtotal ? 'italic' : undefined, overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 170 }}
                        >
                          {truncate(s.label, 24)}
                        </div>
                      </th>
                    ))}
                    {spacer(win.after)}
                  </tr>
                </thead>
                <tbody>
                  {displayWords.map(([word, count]) => {
                    const everywhere = coded ? t('words.searchCoded', { word }) : byQuery ? t('words.searchQuery', { word }) : t('words.search', { word })
                    return (
                      <tr key={word}>
                        <td title={word} style={{ padding: '4px 6px', borderBottom: '1px solid var(--border-color)', fontWeight: 600, maxWidth: 180, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{word}</td>
                        <td {...gridCell()} title={everywhere} onClick={() => handleWordClick(word)} style={{ ...cellStyle, fontWeight: 600, cursor: 'pointer' }}>{formatNumber(count)}</td>
                        {spacer(win.before)}
                        {shown.map((s, k) => {
                          const j = win.start + k
                          const n = seriesFreqs[j].get(word) ?? 0
                          return (
                            <td
                              key={s.id}
                              {...gridCell()}
                              title={t('words.barTitleSeries', { word, count: formatNumber(n), series: s.label })}
                              onClick={() => { if (n > 0) handleWordClick(word, s) }}
                              // A zero recedes, still readable (zero-cell.ts).
                              style={{ ...cellStyle, background: bands[j] ? BAND_TINT : undefined, ...(n === 0 ? ZERO_CELL : { cursor: 'pointer' }) }}
                            >
                              {formatNumber(n)}
                            </td>
                          )
                        })}
                        {spacer(win.after)}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

    </div>
  )
}
