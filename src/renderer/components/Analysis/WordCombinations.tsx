/**
 * Word Combinations — which words go together. Three views over the same
 * text (the selected documents, the passages coded with chosen codes, or
 * the results of chosen saved queries):
 *   - Phrases: sequences of two to five words that repeat, as a list or
 *     as a network of the words that follow each other in them (see
 *     phrase-network.ts);
 *   - Associations: the words that share sentences with a focus word more
 *     often than chance would explain, scored by log-likelihood (G²); and
 *   - Word Tree: the words that come before and after the focus word,
 *     merged into branches (see word-tree.ts).
 */
import { useState, useMemo, useCallback, useRef } from 'react'
import type { AnalysisInitData } from '../../models/types'
import { Icon, faWholeWord } from '../Icon'
import {
  emptyDocumentFilter,
  type DocumentFilterState
} from '../DocumentSelector/DocumentSelector'
import { DocumentsSection } from './DocumentsSection'
import { toCsv, filteredSourcesOf, applySurveyCellScope, cellScopeOf } from './analysis-helpers'
import { stopWordsText } from './stop-words'
import { StopWordsPicker } from './StopWordsPicker'
import {
  countWords,
  sourceTexts,
  codedPassageTexts,
  queryPassageTexts,
  countPhrases,
  wordAssociations,
  wordFilter,
  type SourceText,
  type WordQueryCodes
} from './word-counts'
import {
  type TextSource,
  type QueryRun,
  useCodeSets,
  allCodes,
  useQueryRuns,
  allResults,
  CountWordsIn,
  CodesSection,
  QueriesSection
} from './word-sources'
import { generateGuid } from '../../utils/guid'
import { useLiveAnalysisData } from './use-live-analysis-data'
import { EditableTitleSuffix } from '../EditableTitleSuffix'
import { renameSavedAnalysis } from '../../utils/rename-saved-analysis'
import { useToolDirtyState } from '../../hooks/use-tool-dirty-state'
import { useRegisterToolSave } from '../../hooks/use-register-tool-save'
import { SegmentedControl } from './SegmentedControl'
import { buildWordTree, connectedNodes, flattenWordTree, layoutWordTree, svgTextDirection, type TreeLayout } from './word-tree'
import { useChartFont, useThemeSvgColors } from '../../utils/use-theme-svg-colors'
import { buildPhraseNetwork, layoutPhraseNetwork, linkTitle, neighbours, LABEL_GAP, type NetworkLayout } from './phrase-network'
import { useTranslation } from 'react-i18next'
import { formatPercent, formatFixed, formatNumber, currentLanguage } from '../../i18n'
import type { CellScope } from '../../utils/narrow-query'
import { gridCell, useGridKeyboard } from '../../utils/use-grid-keyboard'
import { reportExportFailure } from '../../utils/report-export-failure'

export type CombinationsView = 'phrases' | 'associations' | 'tree'
/** How Phrases are shown. */
export type PhraseDisplay = 'list' | 'network'

export interface WordCombinationsConfig {
  docFilter: DocumentFilterState
  textSource: TextSource
  codeGuids: string[]
  includeSubcodes: boolean
  /** Saved queries whose results are read when textSource is 'query'. */
  queryGuids: string[]
  includeWords: string
  excludeWords: string
  view: CombinationsView
  phraseLength: PhraseLength
  phraseDisplay: PhraseDisplay
  minCount: number
  /** Empty uses the most frequent word. */
  focusWord: string
  minTogether: number
}

/** How many words a phrase has. */
export type PhraseLength = 2 | 3 | 4 | 5
const PHRASE_LENGTHS: PhraseLength[] = [2, 3, 4, 5]

/** A saved phrase length, or 2 if it isn't one the tool offers. */
export function phraseLengthOf(n: unknown): PhraseLength {
  return PHRASE_LENGTHS.includes(n as PhraseLength) ? (n as PhraseLength) : 2
}

export function defaultCombinationsConfig(): WordCombinationsConfig {
  return {
    docFilter: emptyDocumentFilter(),
    textSource: 'documents',
    codeGuids: [],
    includeSubcodes: true,
    queryGuids: [],
    includeWords: '',
    excludeWords: stopWordsText(currentLanguage()),
    view: 'phrases',
    phraseLength: 2,
    phraseDisplay: 'list',
    minCount: 2,
    focusWord: '',
    minTogether: 3
  }
}

/** The passages a Word Combinations analysis reads, for the tool and its
 *  report section alike. */
export function combinationsPassages(
  data: AnalysisInitData,
  sourceGuids: string[],
  textSource: TextSource,
  codeSets: Map<string, Set<string>>,
  queryRuns: Map<string, QueryRun>
): { passages: SourceText[]; boxCount: number } {
  if (textSource === 'coded') return codedPassageTexts(data, sourceGuids, allCodes(codeSets))
  if (textSource === 'query') return queryPassageTexts(data, allResults(queryRuns))
  return { passages: sourceGuids.flatMap((g) => sourceTexts(data, g).map((text) => ({ sourceGuid: g, text }))), boxCount: 0 }
}

/** The focus word: the one typed, or else the most frequent word. */
export function effectiveFocus(focusWord: string, passages: SourceText[], filter: ReturnType<typeof wordFilter>): string {
  const typed = focusWord.trim().toLowerCase()
  if (typed) return typed
  let best = ''
  let bestCount = 0
  for (const [w, c] of countWords(passages.map((p) => p.text), filter)) {
    if (c > bestCount) { best = w; bestCount = c }
  }
  return best
}

const PHRASE_ROWS = 200
const ASSOCIATION_ROWS = 50

interface Props {
  data: AnalysisInitData
  savedConfig?: Partial<WordCombinationsConfig> & { guid: string; name: string }
  inTab?: {
    onClose: () => void
    onSaved: (savedGuid: string, name: string) => void
    onDirtyChange?: (dirty: boolean) => void
    tabId?: string
  }
}

/** The word tree, with each branch searchable. Hovering a branch
 *  highlights the sentences running through it, on both sides. */
function WordTreeChart({ layout, font, svgRef, onSearch }: {
  layout: TreeLayout
  font: string
  svgRef: React.Ref<SVGSVGElement>
  onSearch: (phrase: string) => void
}) {
  const { t } = useTranslation()
  const colors = useThemeSvgColors()
  const [hovered, setHovered] = useState<number | null>(null)
  const lit = useMemo(() => (hovered === null ? null : connectedNodes(layout, hovered)), [layout, hovered])
  const litEdges = useMemo(() => new Set(lit ? [...lit].map((i) => layout.nodes[i].edge) : []), [layout, lit])
  return (
    <svg ref={svgRef} viewBox={`0 0 ${layout.width} ${layout.height}`} width={layout.width} height={layout.height} fontFamily={font} style={{ display: 'block' }}>
      {layout.edges.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={litEdges.has(i) ? colors.accent : colors.borderColor} strokeWidth={litEdges.has(i) ? 1.5 : 1} />
      ))}
      {layout.nodes.map((n, i) => {
        const b = n.branch
        const phrase = b ? b.phrase : n.text
        const { anchor, direction } = svgTextDirection(layout, n)
        return (
          <text
            key={i}
            x={n.x}
            y={n.y}
            textAnchor={anchor}
            direction={direction}
            dominantBaseline="middle"
            fontSize={n.fontSize}
            fontWeight={n.fontWeight}
            fill={lit?.has(i) ? colors.accent : colors.textPrimary}
            style={{ cursor: 'pointer' }}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSearch(phrase)}
          >
            <title>{b ? t('combos.phraseTimes', { phrase, count: b.count }) : t('combos.phraseEvery', { phrase })}</title>
            {n.text}
          </text>
        )
      })}
    </svg>
  )
}

/** The phrase network. Hovering a word lights up the words it's joined
 *  to; clicking a line searches for its phrase, and clicking a word
 *  opens it in the Word Tree. */
function PhraseNetworkChart({ layout, font, svgRef, onSearch, onWord }: {
  layout: NetworkLayout
  font: string
  svgRef: React.Ref<SVGSVGElement>
  onSearch: (phrase: string) => void
  onWord: (word: string) => void
}) {
  const { t } = useTranslation()
  const colors = useThemeSvgColors()
  const [hovered, setHovered] = useState<{ node: number } | { link: number } | null>(null)
  const lit = useMemo(() => {
    if (!hovered) return null
    if ('node' in hovered) return neighbours(layout, hovered.node)
    const l = layout.links[hovered.link]
    return new Set([l.source, l.target])
  }, [layout, hovered])
  const linkLit = (i: number) => {
    if (!hovered) return false
    if ('link' in hovered) return hovered.link === i
    const l = layout.links[i]
    return l.source === hovered.node || l.target === hovered.node
  }
  return (
    <svg ref={svgRef} viewBox={`0 0 ${layout.width} ${layout.height}`} width={layout.width} height={layout.height} fontFamily={font} style={{ display: 'block' }}>
      {layout.links.map((l, i) => {
        const s = layout.nodes[l.source], e = layout.nodes[l.target]
        const on = linkLit(i)
        return (
          <g key={i} style={{ cursor: 'pointer' }}
            onMouseEnter={() => setHovered({ link: i })}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onSearch(l.phrases[0].phrase)}
          >
            <title>{`${linkTitle(l)}\n${t('combos.linkClick', { phrase: l.phrases[0].phrase })}`}</title>
            <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke={on ? colors.accent : colors.borderColor} strokeWidth={l.strokeWidth} strokeLinecap="round" opacity={hovered && !on ? 0.4 : 1} />
            {/* A wider invisible line, so thin lines are easy to hover. */}
            <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke="transparent" strokeWidth={Math.max(8, l.strokeWidth)} />
          </g>
        )
      })}
      {layout.nodes.map((n, i) => {
        const on = lit?.has(i)
        return (
          <g key={n.word} style={{ cursor: 'pointer' }}
            opacity={lit && !on ? 0.35 : 1}
            onMouseEnter={() => setHovered({ node: i })}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onWord(n.word)}
          >
            <title>{t('combos.nodeTimes', { word: n.word, count: n.count })}</title>
            <circle cx={n.x} cy={n.y} r={n.r} fill={colors.accent} />
            {/* Outlined in the background colour, so lines pass behind the words. */}
            <text x={n.x} y={n.y + n.r + LABEL_GAP} textAnchor="middle" dominantBaseline="hanging" fontSize={n.fontSize} fill={on ? colors.accent : colors.textPrimary}
              stroke={colors.bgPanel} strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">{n.word}</text>
          </g>
        )
      })}
    </svg>
  )
}

const thStyle: React.CSSProperties = { padding: '3px 6px', borderBottom: '1px solid var(--border-color)', textAlign: 'start' }
const tdStyle: React.CSSProperties = { padding: '2px 6px', borderBottom: '1px solid var(--border-color)' }

export function WordCombinations({ data: propData, savedConfig, inTab }: Props) {
  const { t } = useTranslation()
  const phraseGrid = useGridKeyboard(t('tools.wordCombinations.label'))
  const wordGrid = useGridKeyboard(t('tools.wordCombinations.label'))
  const [initial] = useState((): WordCombinationsConfig => {
    const { guid: _guid, name: _name, ...saved } = savedConfig ?? { guid: '', name: '' }
    return { ...defaultCombinationsConfig(), ...saved }
  })
  const [docFilter, setDocFilter] = useState<DocumentFilterState>(initial.docFilter)
  const [textSource, setTextSource] = useState<TextSource>(initial.textSource)
  const [codeGuids, setCodeGuids] = useState<string[]>(initial.codeGuids)
  const [includeSubcodes, setIncludeSubcodes] = useState(initial.includeSubcodes)
  const [queryGuids, setQueryGuids] = useState<string[]>(initial.queryGuids)
  const [includeWords, setIncludeWords] = useState(initial.includeWords)
  const [excludeWords, setExcludeWords] = useState(initial.excludeWords)
  const [view, setView] = useState<CombinationsView>(initial.view)
  const [phraseLength, setPhraseLength] = useState<PhraseLength>(phraseLengthOf(initial.phraseLength))
  const [phraseDisplay, setPhraseDisplay] = useState<PhraseDisplay>(initial.phraseDisplay === 'network' ? 'network' : 'list')
  const [minCount, setMinCount] = useState(initial.minCount)
  const [focusWord, setFocusWord] = useState(initial.focusWord)
  const [minTogether, setMinTogether] = useState(initial.minTogether)
  const live = useLiveAnalysisData()
  // Saved queries choose their own documents and survey cells, so the
  // Document Selector's scope doesn't apply to them.
  const byQuery = textSource === 'query'
  const data = useMemo(() => {
    return applySurveyCellScope({ ...propData, ...live }, byQuery ? {} : docFilter)
  }, [propData, live, docFilter, byQuery])
  const [analysisGuid] = useState(savedConfig?.guid ?? generateGuid())
  const [analysisName, setAnalysisName] = useState(savedConfig?.name ?? '')
  const [showSaveDialog, setShowSaveDialog] = useState(false)
  const isExisting = !!savedConfig?.guid
  const coded = textSource === 'coded'

  // Dirty tracking (see useToolDirtyState).
  const currentConfig: WordCombinationsConfig = useMemo(
    () => ({ docFilter, textSource, codeGuids, includeSubcodes, queryGuids, includeWords, excludeWords, view, phraseLength, phraseDisplay, minCount, focusWord, minTogether }),
    [docFilter, textSource, codeGuids, includeSubcodes, queryGuids, includeWords, excludeWords, view, phraseLength, phraseDisplay, minCount, focusWord, minTogether]
  )
  const { dirty, baseline, setBaseline } = useToolDirtyState(currentConfig, initial, inTab)

  const handleDiscard = useCallback(() => {
    setDocFilter(baseline.docFilter)
    setTextSource(baseline.textSource)
    setCodeGuids(baseline.codeGuids)
    setIncludeSubcodes(baseline.includeSubcodes)
    setQueryGuids(baseline.queryGuids)
    setIncludeWords(baseline.includeWords)
    setExcludeWords(baseline.excludeWords)
    setView(baseline.view)
    setPhraseLength(baseline.phraseLength)
    setPhraseDisplay(baseline.phraseDisplay)
    setMinCount(baseline.minCount)
    setFocusWord(baseline.focusWord)
    setMinTogether(baseline.minTogether)
  }, [baseline])

  const filteredSourceGuids = useMemo(
    () => filteredSourcesOf(data, docFilter),
    [data, docFilter]
  )
  const codeSets = useCodeSets(data.codes, codeGuids, includeSubcodes)
  const queryRuns = useQueryRuns(data, queryGuids, byQuery)
  const filter = useMemo(() => wordFilter(includeWords, excludeWords), [includeWords, excludeWords])

  const { passages, boxCount } = useMemo(
    () => combinationsPassages(data, filteredSourceGuids, textSource, codeSets, queryRuns),
    [data, filteredSourceGuids, textSource, codeSets, queryRuns]
  )
  const texts = useMemo(() => passages.map((p) => p.text), [passages])

  const phrases = useMemo(
    () => (view === 'phrases' ? countPhrases(texts, phraseLength, filter, Math.max(1, minCount)) : []),
    [view, texts, phraseLength, filter, minCount]
  )

  const networkShown = view === 'phrases' && phraseDisplay === 'network'
  const network = useMemo(
    () => (networkShown ? buildPhraseNetwork(phrases, filter.exclude) : null),
    [networkShown, phrases, filter]
  )
  const networkLayout = useMemo(() => (network && network.links.length > 0 ? layoutPhraseNetwork(network) : null), [network])
  const { font, forExport } = useChartFont()
  const networkRef = useRef<SVGSVGElement>(null)

  // A word clicked in the network opens in the Word Tree.
  const showInTree = useCallback((word: string) => {
    setFocusWord(word)
    setView('tree')
  }, [])

  const focus = useMemo(
    () => (view !== 'phrases' ? effectiveFocus(focusWord, passages, filter) : ''),
    [view, focusWord, passages, filter]
  )
  const associations = useMemo(
    () => (view === 'associations' && focus ? wordAssociations(texts, focus, filter, Math.max(1, minTogether)) : null),
    [view, focus, texts, filter, minTogether]
  )
  const tree = useMemo(
    () => (view === 'tree' && focus ? buildWordTree(passages, focus) : null),
    [view, focus, passages]
  )
  const treeLayout = useMemo(() => (tree && tree.count > 0 ? layoutWordTree(tree, undefined, font) : null), [tree, font])
  const treeRef = useRef<SVGSVGElement>(null)

  // Searches run in the same documents, survey questions and (when
  // counting coded passages) codes as the analysis, or inside the chosen
  // queries' results, which carry their own documents.
  // Counting within saved queries' results, those queries are the limit.
  const surveyScope = useCallback((): CellScope | undefined => (byQuery ? undefined : cellScopeOf(docFilter)), [docFilter, byQuery])
  const queryCodes = useCallback((): WordQueryCodes | undefined => (
    coded ? { codeGuids: [...codeSets.keys()], includeSubcodes } : undefined
  ), [coded, codeSets, includeSubcodes])
  const searchSources = useMemo(() => (byQuery ? [] : filteredSourceGuids), [byQuery, filteredSourceGuids])
  const withinGuids = useMemo(() => (byQuery ? [...queryRuns.keys()] : undefined), [byQuery, queryRuns])

  const searchFor = useCallback((text: string) => {
    window.api.sendAnalysisAction('run-word-query', text, searchSources, surveyScope(), queryCodes(), withinGuids)
  }, [searchSources, surveyScope, queryCodes, withinGuids])

  // The sentences where the focus word and an associated word appear together.
  const searchSentences = useCallback((word: string) => {
    window.api.sendAnalysisAction('run-sentence-query', focus, word, searchSources, surveyScope(), queryCodes(), withinGuids)
  }, [focus, searchSources, surveyScope, queryCodes, withinGuids])

  const handleExportCsv = useCallback(() => {
    if (view === 'phrases') {
      const rows = [[t('combos.phrase'), t('words.count')], ...phrases.map((p) => [p.phrase, String(p.count)])]
      window.api.exportCsv(toCsv(rows), 'word-combinations-phrases.csv').catch(reportExportFailure)
    } else if (view === 'tree') {
      if (!tree) return
      const rows = [
        [t('combos.side'), t('combos.branch'), t('words.count')],
        ...flattenWordTree(tree).map(({ side, branch }) => [side === 'before' ? t('combos.before') : t('combos.after'), branch.phrase, String(branch.count)])
      ]
      window.api.exportCsv(toCsv(rows), `word-tree-${focus}.csv`).catch(reportExportFailure)
    } else if (associations) {
      const rows = [
        [t('words.word'), t('combos.sentencesWith', { word: focus }), t('combos.pctSentences', { word: focus }), 'G2'],
        ...associations.rows.map((r) => [r.word, String(r.together), (r.share * 100).toFixed(1), r.g2.toFixed(2)])
      ]
      window.api.exportCsv(toCsv(rows), `word-combinations-${focus}.csv`).catch(reportExportFailure)
    }
  }, [view, associations, t, phrases, tree, focus])

  const handleExportSvg = useCallback(() => {
    if (networkShown) {
      if (networkRef.current) window.api.exportSvg(forExport(() => networkRef.current!.outerHTML), `phrase-network-${phraseLength}-words.svg`).catch(reportExportFailure)
      return
    }
    if (!treeRef.current) return
    window.api.exportSvg(forExport(() => treeRef.current!.outerHTML), `word-tree-${focus}.svg`).catch(reportExportFailure)
  }, [focus, networkShown, phraseLength, forExport])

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
      toolType: 'word-combinations',
      name,
      config: currentConfig
    })
    setBaseline(currentConfig)
    if (inTab) inTab.onSaved(analysisGuid, name)
    else setTimeout(() => window.close(), 200)
  }, [analysisGuid, currentConfig, inTab, setBaseline])

  useRegisterToolSave(inTab?.tabId, () => {
    if (isExisting) {
      handleSave(analysisName)
      return true
    }
    setShowSaveDialog(true)
    return false
  })

  const readingWhat = coded ? t('combos.reading.coded') : byQuery ? t('combos.reading.query') : t('combos.reading.documents')
  const emptyMessage = coded && codeSets.size === 0
    ? t('combos.dragCodes')
    : byQuery && queryRuns.size === 0
      ? t('combos.dragQueries')
      : view === 'phrases'
      ? t('combos.noRepeats')
      : t('combos.noWords')

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ padding: '14px 20px 6px', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)' }}>
          <Icon icon={faWholeWord} className="analysis-header-icon" style={{ fontSize: 16 }} />
          {t('tools.wordCombinations.label')}{isExisting ? ':' : ''}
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
          codedTitle={t('combos.codedTitle')}
          queryTitle={t('combos.queryTitle')}
        />
        {byQuery ? (
          <QueriesSection runs={queryRuns} onChangeQueries={setQueryGuids} boxCount={boxCount} />
        ) : (
          <DocumentsSection data={data} filter={docFilter} onChange={setDocFilter} filteredSourceGuids={filteredSourceGuids} />
        )}
        {coded && (
          <CodesSection
            codes={data.codes}
            codeSets={codeSets}
            onChangeCodes={setCodeGuids}
            includeSubcodes={includeSubcodes}
            onChangeIncludeSubcodes={setIncludeSubcodes}
            boxCount={boxCount}
          />
        )}

        {/* Include/Exclude words. Hidden for the word tree, which shows
            every word so its branches read as sentences. */}
        {view !== 'tree' && <div style={{ display: 'flex', gap: 14, marginBottom: 14 }}>
          <div className="analysis-section" style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>{t('analysis.onlyTheseWords')}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6 }}>{t('combos.onlyHint')}</div>
            <textarea aria-label={t('analysis.onlyTheseWords')}
              value={includeWords}
              onChange={(e) => setIncludeWords(e.target.value)}
              placeholder={t('analysis.wordsPlaceholder')}
              style={{ width: '100%', height: 60, resize: 'vertical' }}
            />
          </div>
          <div className="analysis-section" style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, color: 'var(--text-secondary)' }}>{t('analysis.leaveOutWords')}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6 }}>{t('combos.leaveOutHint')}</div>
            <StopWordsPicker value={excludeWords} onChange={setExcludeWords} />
            <textarea aria-label={t('analysis.leaveOutWords')}
              value={excludeWords}
              onChange={(e) => setExcludeWords(e.target.value)}
              style={{ width: '100%', height: 60, resize: 'vertical' }}
            />
          </div>
        </div>}

        {/* Results */}
        <div className="analysis-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 'var(--font-size-lg)', fontWeight: 600, color: 'var(--text-secondary)' }}>{t('analysis.results')}</span>
              <SegmentedControl
                label={t('analysis.view')}
                value={view}
                onChange={setView}
                options={[
                  { value: 'phrases', label: t('combos.viewPhrases'), title: t('combos.viewPhrasesTitle') },
                  { value: 'associations', label: t('combos.viewAssociations'), title: t('combos.viewAssociationsTitle') },
                  { value: 'tree', label: t('combos.viewTree'), title: t('combos.viewTreeTitle') }
                ]}
              />
              {view === 'phrases' ? (
                <>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--text-muted)' }}>
                    {t('combos.phraseLength')}
                    <SegmentedControl
                      label={t('combos.phraseLengthLabel')}
                      value={String(phraseLength)}
                      onChange={(v) => setPhraseLength(phraseLengthOf(Number(v)))}
                      options={PHRASE_LENGTHS.map((n) => ({ value: String(n), label: String(n), title: t('combos.phraseLengthTitle', { n }) }))}
                    />
                    {t('combos.phraseLengthWords', { count: phraseLength })}
                  </span>
                  <SegmentedControl
                    label={t('combos.showAs')}
                    value={phraseDisplay}
                    onChange={setPhraseDisplay}
                    options={[
                      { value: 'list', label: t('combos.list'), title: t('combos.listTitle') },
                      { value: 'network', label: t('combos.network'), title: t('combos.networkTitle') }
                    ]}
                  />
                  <label style={{ fontSize: 10, color: 'var(--text-muted)' }} title={t('combos.appearsAtLeastTitle')}>{t('combos.appearsAtLeast')}
                    <input type="number" min={1} max={1000} value={minCount} onChange={(e) => setMinCount(Number(e.target.value))}
                      style={{ width: 50, margin: '0 4px' }}
                    />
                    {t('combos.appearsAtLeastTimes', { count: minCount })}
                  </label>
                </>
              ) : (
                <>
                  <label style={{ fontSize: 10, color: 'var(--text-muted)' }}>{t('combos.word')}
                    <input type="text" value={focusWord} onChange={(e) => setFocusWord(e.target.value)}
                      placeholder={focus && !focusWord.trim() ? focus : t('combos.wordPlaceholder')}
                      style={{ width: 120, marginInlineStart: 4 }}
                    />
                  </label>
                  {view === 'associations' && (
                    <label style={{ fontSize: 10, color: 'var(--text-muted)' }} title={t('combos.minTogetherTitle')}>{t('combos.minTogether')}
                      <input type="number" min={1} max={100} value={minTogether} onChange={(e) => setMinTogether(Number(e.target.value))}
                        style={{ width: 50, marginInlineStart: 4 }}
                      />
                    </label>
                  )}
                </>
              )}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="secondary" style={{ fontSize: 10, padding: '3px 8px' }} onClick={handleExportCsv}>{t('analysis.exportCsv')}</button>
              {((view === 'tree' && treeLayout) || (networkShown && networkLayout)) && (
                <button className="secondary" style={{ fontSize: 10, padding: '3px 8px' }} onClick={handleExportSvg}>{t('analysis.exportSvg')}</button>
              )}
            </div>
          </div>

          {networkShown ? (
            !networkLayout || !network ? (
              <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' }}>
                {phrases.length === 0 ? emptyMessage : t('combos.allLeftOut')}
              </div>
            ) : (
              <>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                  {network.phraseCount === phrases.length ? t('combos.phraseCount', { count: phrases.length }) : t('combos.commonestOf', { n: network.phraseCount, count: phrases.length })}
                </div>
                <div style={{ maxHeight: 620, overflow: 'auto' }}>
                  <PhraseNetworkChart layout={networkLayout} font={font} svgRef={networkRef} onSearch={searchFor} onWord={showInTree} />
                </div>
              </>
            )
          ) : view === 'phrases' ? (
            phrases.length === 0 ? (
              <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' }}>{emptyMessage}</div>
            ) : (
              <>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                  {t('combos.phraseCount', { count: phrases.length })}{phrases.length > PHRASE_ROWS ? ` ${t('combos.showingTop', { n: PHRASE_ROWS })}` : ''}
                </div>
                <div style={{ maxHeight: 420, overflowY: 'auto' }}>
                  <table {...phraseGrid} style={{ borderCollapse: 'collapse', fontSize: 11, width: '100%', maxWidth: 520 }}>
                    <thead>
                      <tr>
                        <th style={thStyle}>{t('combos.phrase')}</th>
                        <th style={{ ...thStyle, textAlign: 'end' }}>{t('words.count')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {phrases.slice(0, PHRASE_ROWS).map(({ phrase, count }) => (
                        <tr {...gridCell()} key={phrase} onClick={() => searchFor(phrase)} style={{ cursor: 'pointer' }} title={t('words.search', { word: phrase })}>
                          <td style={tdStyle}>{phrase}</td>
                          <td style={{ ...tdStyle, textAlign: 'end' }}>{formatNumber(count)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )
          ) : view === 'tree' ? (
            !tree || !treeLayout ? (
              <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' }}>
                {tree ? t('combos.notInReading', { word: focus, reading: readingWhat }) : emptyMessage}
              </div>
            ) : (
              <>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                  {t('combos.appearsTimes', { word: focus, count: tree.count })}
                </div>
                <div style={{ maxHeight: 560, overflow: 'auto' }}>
                  <WordTreeChart layout={treeLayout} font={font} svgRef={treeRef} onSearch={(phrase) => searchFor(phrase)} />
                </div>
              </>
            )
          ) : !associations || associations.rows.length === 0 ? (
            <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' }}>
              {associations && associations.focusSentences === 0
                ? t('combos.notInReading', { word: focus, reading: readingWhat })
                : associations
                  ? t('combos.noShared', { word: focus })
                  : emptyMessage}
            </div>
          ) : (
            <>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                {t('combos.appearsInSentences', { word: focus, n: associations.focusSentences, count: associations.sentences })}
              </div>
              <div style={{ maxHeight: 420, overflowY: 'auto', maxWidth: 520 }}>
                <table {...wordGrid} style={{ borderCollapse: 'collapse', fontSize: 11, width: '100%' }}>
                  <thead>
                    <tr>
                      <th style={thStyle}>{t('words.word')}</th>
                      <th style={{ ...thStyle, textAlign: 'end' }} title={t('combos.togetherTitle', { word: focus })}>{t('combos.together')}</th>
                      <th style={{ ...thStyle, textAlign: 'end' }} title={t('combos.pctOfSentencesTitle', { word: focus })}>{t('combos.pctOfSentences')}</th>
                      <th style={{ ...thStyle, textAlign: 'end' }} title={t('combos.g2Title')}>G²</th>
                    </tr>
                  </thead>
                  <tbody>
                    {associations.rows.slice(0, ASSOCIATION_ROWS).map((r) => (
                      <tr {...gridCell()} key={r.word} onClick={() => searchSentences(r.word)} style={{ cursor: 'pointer' }} title={t('combos.findSentences', { a: focus, b: r.word })}>
                        <td style={tdStyle}>{r.word}</td>
                        <td style={{ ...tdStyle, textAlign: 'end' }}>{formatNumber(r.together)}</td>
                        <td style={{ ...tdStyle, textAlign: 'end' }}>{formatPercent(r.share * 100)}</td>
                        <td style={{ ...tdStyle, textAlign: 'end', color: r.g2 < 3.84 ? 'var(--text-muted)' : undefined }}>{formatFixed(r.g2, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>
                  {t('combos.g2Note', { g2: formatFixed(3.84, 2), p: formatFixed(0.05, 2), g2Strict: formatFixed(10.83, 2), pStrict: formatFixed(0.001, 3) })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
