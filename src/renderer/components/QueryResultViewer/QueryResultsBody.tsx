/**
 * QueryResultsBody — single source of truth for the result-list UI used
 * by both the inline `QueryResultViewer` (in the main window's Queries
 * pane) and the popped-out `QueryResultsWindow`. It owns the empty
 * states, the document-grouped headers, and the per-result `ResultItem`
 * rendering. Callers pass in:
 *
 *   - `groups` (already grouped via `groupByDocument`)
 *   - per-source selections + a `findCode(guid)` lookup
 *   - a navigation callback (`onOpenResult`) that handles double-click
 *   - optional `onOpenSource` for the clickable group header (omit in
 *     popout mode where document tabs aren't reachable)
 *   - optional `pdfFilePathForSource(guid)` for region thumbnails
 *     (popout passes via the IPC initData; inline relies on
 *     PdfRegionThumbnail's store fallback)
 *   - optional `sourceTypeForGuid(guid)` (inline reads from store; popout
 *     falls back to filename detection)
 *
 * `groupByDocument` and `buildHighlightedSpans` are exported here too so
 * both viewers consume them from the same module.
 */
import React, { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  Icon,
  faChevronDown,
  faChevronRight
} from '../Icon'
import type {
  QueryResult,
  PlainTextSelection,
  PdfRegionSelection,
  SourceType,
  SurveyData
} from '../../models/types'
import { stripFormatting } from '../../utils/strip-formatting'
import { sourceTypeFromFilename } from '../../utils/format-registry'
import { PdfRegionThumbnail } from '../DocumentViewer/PdfRegionThumbnail'
import { highlightCorners, highlightStyle } from '../../utils/code-highlight'
import { useClampedMenuPosition } from '../../utils/use-clamped-menu-position'
import { renderPdfRegionThumbnail } from '../../utils/pdf-thumbnail'
import { renderImageRegionThumbnail } from '../../utils/image-thumbnail'
import { useDocumentStore } from '../../stores/document-store'
import { useTranslation } from 'react-i18next'
import { keyActivate } from '../../utils/key-activate'

/** Group results by sourceGuid, preserving order of first appearance. */
/** Where a result is: its passage, and its range (or time) in it. */
function resultKey(r: QueryResult): string {
  const time = r.timeRange ? `@${r.timeRange.startTime}-${r.timeRange.endTime}` : ''
  return `${r.sourceGuid}:${r.selectionGuid}:${r.startPosition}-${r.endPosition}${time}`
}

export function groupByDocument(
  results: QueryResult[]
): { sourceGuid: string; sourceName: string; results: QueryResult[] }[] {
  const map = new Map<string, { sourceGuid: string; sourceName: string; results: QueryResult[] }>()
  for (const r of results) {
    let group = map.get(r.sourceGuid)
    if (!group) {
      group = { sourceGuid: r.sourceGuid, sourceName: r.sourceName, results: [] }
      map.set(r.sourceGuid, group)
    }
    group.results.push(r)
  }
  return Array.from(map.values())
}

/** Build highlighted spans for a text region — same visual treatment as
 *  the document body so the user can see every other code attached to
 *  the snippet text. In the matched region we skip the matched code(s)
 *  themselves: the outer match wrapper already paints them (and bolds
 *  the text), so re-painting here would just stack a darker background. */
export function buildHighlightedSpans(
  text: string,
  textStartCp: number,
  selections: PlainTextSelection[],
  findCode: (guid: string) => { name: string; color?: string } | undefined,
  isMatchRegion: boolean,
  matchedCodeGuids?: Set<string>
): React.ReactNode[] {
  if (!text) return []
  const textEndCp = textStartCp + Array.from(text).length
  interface Highlight {
    start: number
    end: number
    color: string
    codeName: string
  }
  const highlights: Highlight[] = []
  for (const sel of selections) {
    if (sel.endPosition <= textStartCp || sel.startPosition >= textEndCp) continue
    const relStart = Math.max(0, sel.startPosition - textStartCp)
    const relEnd = Math.min(textEndCp - textStartCp, sel.endPosition - textStartCp)
    for (const coding of sel.codings) {
      if (isMatchRegion && matchedCodeGuids?.has(coding.codeGuid)) continue
      const code = findCode(coding.codeGuid)
      if (code) highlights.push({ start: relStart, end: relEnd, color: code.color || '#888', codeName: code.name })
    }
  }
  if (highlights.length === 0) return [text]
  const breaks = new Set<number>([0, Array.from(text).length])
  for (const h of highlights) { breaks.add(h.start); breaks.add(h.end) }
  const sorted = Array.from(breaks).sort((a, b) => a - b)
  const chars = Array.from(text)
  const spans: React.ReactNode[] = []
  const coveredAt = (i: number) => i >= 0 && i < sorted.length - 1 && highlights.some((h) => h.start <= sorted[i] && h.end >= sorted[i + 1])
  for (let i = 0; i < sorted.length - 1; i++) {
    const s = sorted[i], e = sorted[i + 1]
    const segment = chars.slice(s, e).join('')
    const covering = highlights.filter((h) => h.start <= s && h.end >= e)
    if (covering.length > 0) {
      const tooltip = [...new Set(covering.map((h) => h.codeName))].join(', ')
      const uniqueColors = [...new Set(covering.map((h) => h.color))]
      const isMultiCode = uniqueColors.length > 1
      // As in the documents (CodedTextView): a highlighter stroke, square
      // where it runs on into the next code's.
      const style = highlightStyle(uniqueColors, isMultiCode ? 0.15 : 0.12, { before: coveredAt(i - 1), after: coveredAt(i + 1) })
      spans.push(<span key={i} title={tooltip} style={style}>{segment}</span>)
    } else {
      spans.push(<span key={i}>{segment}</span>)
    }
  }
  return spans
}

/** 1-based page of a PDF that contains codepoint `cp`, given the
 *  codepoint offset where each page's text starts. */
export function pdfPageAt(pageOffsets: number[], cp: number): number {
  let lo = 0
  let hi = pageOffsets.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (pageOffsets[mid] <= cp) lo = mid
    else hi = mid - 1
  }
  return lo + 1
}

/** Copy a query result to the clipboard. Text results copy the matched
 *  text with format markers stripped. Box results (PDF / image regions)
 *  carry no text, so the region is rendered and copied as a PNG — the
 *  same treatment as Copy Quote in the Quotes pane. `pdfFilePath` is
 *  passed explicitly in the popout, where the document store is empty. */
async function copyQueryResult(
  result: QueryResult,
  pdfRegion: PdfRegionSelection | undefined,
  sourceType: SourceType | undefined,
  pdfFilePath: string | undefined
): Promise<void> {
  try {
    if (!pdfRegion) {
      await navigator.clipboard.writeText(stripFormatting(result.matchedText, sourceType))
      return
    }
    const src = useDocumentStore.getState().sources.find((s) => s.guid === result.sourceGuid)
    const fd = src?.formatData
    const filePath = pdfFilePath ?? (fd?.imageFilePath as string | undefined) ?? (fd?.pdfFilePath as string | undefined)
    const pdfBase64 = fd?.pdfBase64 as string | undefined
    const isImage = sourceType === 'image' || (!!filePath && sourceTypeFromFilename(filePath) === 'image')
    const { page, x, y, width, height } = pdfRegion
    const dataUrl = isImage
      ? await renderImageRegionThumbnail({ filePath: filePath as string, x, y, width, height })
      : await renderPdfRegionThumbnail(
          filePath
            ? { filePath, page, x, y, width, height }
            : { pdfBase64: pdfBase64 as string, docKey: result.sourceGuid, page, x, y, width, height }
        )
    const blob = await (await fetch(dataUrl)).blob()
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })])
  } catch (err) {
    console.error('Copy query result to clipboard failed:', err)
  }
}

export function formatClipTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) seconds = 0
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

interface ResultItemProps {
  result: QueryResult
  isExpanded: boolean
  onToggleExpand: () => void
  onOpenResult: (result: QueryResult, selection?: PlainTextSelection) => void
  selections: PlainTextSelection[]
  findCode: (guid: string) => { name: string; color?: string } | undefined
  /** Optional sourceType — when omitted, inferred from result.sourceName. */
  sourceType?: SourceType
  /** Optional explicit file path for region thumbnails. When absent
   *  PdfRegionThumbnail falls back to a documentStore lookup, which
   *  is correct for the inline viewer (stores populated) but absent
   *  for the popout (no project loaded). */
  pdfFilePath?: string
  /** Codepoint offset where each page's text starts, when the source
   *  is a PDF. Lets text results show their page instead of a raw
   *  character range. */
  pdfPageOffsets?: number[]
  /** Parsed survey data for this result's source, when the source is
   *  a survey. Used to render the "Respondent N · Question N" badge
   *  on survey-cell results. */
  survey?: SurveyData
  /** Right-click: asks the list to open its context menu for this result. */
  onContextMenu?: (e: React.MouseEvent, copy: () => void) => void
}

export function ResultItem({
  result,
  isExpanded,
  onToggleExpand,
  onOpenResult,
  selections,
  findCode,
  sourceType,
  pdfFilePath,
  pdfPageOffsets,
  survey,
  onContextMenu
}: ResultItemProps) {
  const { t } = useTranslation()
  const beforeCpLen = result.contextBefore ? Array.from(result.contextBefore).length : 0
  const matchCpLen = Array.from(result.matchedText).length
  const contextStartCp = result.startPosition - beforeCpLen

  const selection = selections.find((s) => s.guid === result.selectionGuid)
  const pdfRegion: PdfRegionSelection | undefined = selection?.pdfRegion
  const effectiveSourceType: SourceType | undefined = sourceType ?? sourceTypeFromFilename(result.sourceName)

  // "Respondent N · Question N" label for survey-cell results. The
  // numbers are 1-based positions in the survey's respondent /
  // question lists, matching what the survey browser shows. The cell
  // comes from the result itself: text-search and sentence results
  // have no stored selection to read it from.
  let surveyCellLabel: string | null = null
  let surveyCellTitle: string | undefined
  const surveyCell = result.surveyCell ?? selection?.surveyCell
  if (surveyCell && survey) {
    const rIdx = survey.respondents.findIndex((r) => r.id === surveyCell.respondentId)
    const qIdx = survey.questions.findIndex((q) => q.id === surveyCell.questionId)
    if (rIdx >= 0 && qIdx >= 0) {
      surveyCellLabel = t('merge.surveyCell', { respondent: rIdx + 1, question: qIdx + 1 })
      surveyCellTitle = `${survey.respondents[rIdx].displayName || t('results.respondentN', { n: rIdx + 1 })}\n${survey.questions[qIdx].text}`
    }
  }

  // PDF text results show their page; other results show no position.
  let positionLabel: string | null = null
  if (pdfPageOffsets && pdfPageOffsets.length > 0) {
    const first = pdfPageAt(pdfPageOffsets, result.startPosition)
    const last = pdfPageAt(pdfPageOffsets, Math.max(result.startPosition, result.endPosition - 1))
    positionLabel = first === last ? t('results.page', { page: first }) : t('results.pages', { first, last })
  }

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(
          'application/json',
          JSON.stringify({
            kind: 'query-result',
            entityGuid: result.selectionGuid,
            sourceGuid: result.sourceGuid,
            label: result.sourceName,
            snippet: (result.contextBefore ? '...' + result.contextBefore : '') + result.matchedText + (result.contextAfter ? result.contextAfter + '...' : ''),
            startPosition: result.startPosition,
            endPosition: result.endPosition,
            pdfRegion
          })
        )
        e.dataTransfer.effectAllowed = 'copy'
      }}
      onDoubleClick={() => onOpenResult(result, selection)}
      onContextMenu={onContextMenu && ((e) => {
        e.preventDefault()
        e.stopPropagation()
        onContextMenu(e, () => { void copyQueryResult(result, pdfRegion, effectiveSourceType, pdfFilePath) })
      })}
      style={{
        padding: '6px 10px 6px 18px',
        cursor: 'pointer',
        fontSize: 'var(--font-size-sm)',
        borderBottom: '1px solid var(--border-color)',
        // A long list's cards out of view aren't laid out or painted until
        // they scroll near (thousands of results otherwise freeze the
        // window); 90 px is a typical card's height, kept for its place.
        contentVisibility: 'auto',
        containIntrinsicSize: 'auto 90px'
      } as React.CSSProperties}
    >
      {/* Code badges + position */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 3 }}>
        <div style={{ display: 'flex', gap: 4, flex: 1, flexWrap: 'wrap', alignItems: 'center' }}>
          {surveyCellLabel && (
            <span
              title={surveyCellTitle}
              style={{
                fontSize: 10,
                color: 'var(--text-muted)',
                background: 'var(--bg-tertiary)',
                borderRadius: 'var(--radius-sm)',
                padding: '1px 6px',
                whiteSpace: 'nowrap'
              }}
            >
              {surveyCellLabel}
            </span>
          )}
          {result.matchedCodes.map((code) => (
            <span
              key={code.guid}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                fontSize: 10,
                background: 'var(--bg-tertiary)',
                borderRadius: 'var(--radius-sm)',
                padding: '1px 6px'
              }}
            >
              <span
                className="color-pip"
                style={{ background: code.color || '#888', width: 8, height: 8 }}
              />
              {code.name}
            </span>
          ))}
        </div>
        {/* Box results show their page in the caption under the thumbnail. */}
        {!pdfRegion && positionLabel && (
          <span style={{ fontSize: 9, color: 'var(--text-muted)', flexShrink: 0 }}>
            {positionLabel}
          </span>
        )}
      </div>

      {pdfRegion ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <PdfRegionThumbnail
            sourceGuid={result.sourceGuid}
            filePath={pdfFilePath}
            page={pdfRegion.page}
            x={pdfRegion.x}
            y={pdfRegion.y}
            width={pdfRegion.width}
            height={pdfRegion.height}
            maxW={260}
            maxH={180}
          />
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{t('results.page', { page: pdfRegion.page })}</span>
        </div>
      ) : (
        <>
          {result.timeRange && (
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 2 }}>
              {formatClipTime(result.timeRange.startTime)} – {formatClipTime(result.timeRange.endTime)}
            </div>
          )}

          <div
            className="user-text"
            style={{
              color: 'var(--text-primary)',
              lineHeight: 1.6,
              whiteSpace: isExpanded ? 'pre-wrap' : undefined,
              overflow: isExpanded ? undefined : 'hidden',
              display: isExpanded ? undefined : '-webkit-box',
              WebkitLineClamp: isExpanded ? undefined : 3,
              WebkitBoxOrient: isExpanded ? undefined : 'vertical' as any
            }}
          >
            {(() => {
              const matchedColor = result.matchedCodes[0]?.color
              const matchedCodeGuids = new Set(result.matchedCodes.map((c) => c.guid))
              // The same highlighter stroke as the codes around it, a little
              // stronger and in bold: it's what the query found. A text
              // search with no code is tinted as a text selection is.
              const matchStyle: React.CSSProperties = {
                ...(matchedColor && /^#[0-9a-f]{6}$/i.test(matchedColor)
                  ? highlightStyle([matchedColor], 0.25)
                  : { backgroundColor: matchedColor ?? 'var(--selection-bg)', WebkitBoxDecorationBreak: 'clone', boxDecorationBreak: 'clone', ...highlightCorners(true, true) }),
                fontWeight: 600
              }
              if (result.timeRange) {
                return <span style={matchStyle}>{result.matchedText}</span>
              }
              // Position-preserving source types let us render code
              // highlights through buildHighlightedSpans because their
              // stored content matches what's displayed. Markdown is
              // excluded — stripFormatting drops characters.
              const positionsPreserved = !effectiveSourceType
                || effectiveSourceType === 'text'
                || effectiveSourceType === 'pdf'
                || effectiveSourceType === 'audio'
              return (
                <>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {result.contextBefore ? '...' : ''}
                    {positionsPreserved
                      ? buildHighlightedSpans(result.contextBefore || '', contextStartCp, selections, findCode, false)
                      : stripFormatting(result.contextBefore || '', effectiveSourceType)}
                  </span>
                  <span style={matchStyle}>
                    {positionsPreserved
                      ? buildHighlightedSpans(result.matchedText, result.startPosition, selections, findCode, true, matchedCodeGuids)
                      : stripFormatting(result.matchedText, effectiveSourceType)}
                  </span>
                  <span style={{ color: 'var(--text-secondary)' }}>
                    {positionsPreserved
                      ? buildHighlightedSpans(result.contextAfter || '', result.startPosition + matchCpLen, selections, findCode, false)
                      : stripFormatting(result.contextAfter || '', effectiveSourceType)}
                    {result.contextAfter ? '...' : ''}
                  </span>
                </>
              )
            })()}
          </div>

          <div
            {...keyActivate({ expanded: isExpanded })}
            onClick={(e) => {
              e.stopPropagation()
              onToggleExpand()
            }}
            style={{
              fontSize: 10,
              color: 'var(--text-muted)',
              marginTop: 2,
              cursor: 'pointer',
              userSelect: 'none'
            }}
          >
            {isExpanded ? t('results.showLess') : t('results.showMore')}
          </div>
        </>
      )}
    </div>
  )
}

/** A result in the list, redrawn only when what it shows changes (so a
 *  batch of new results doesn't redraw the thousands before it). */
const ListedResult = memo(function ListedResult({ itemKey, toggle, ...rest }: Omit<ResultItemProps, 'onToggleExpand'> & { itemKey: string; toggle: (key: string) => void }) {
  const onToggleExpand = useCallback(() => toggle(itemKey), [toggle, itemKey])
  return <ResultItem {...rest} onToggleExpand={onToggleExpand} />
})
const NO_SELECTIONS: PlainTextSelection[] = []

/** Results drawn at once, and per batch after that (see QueryResultsBody). */
const FIRST_RESULTS = 150
const MORE_RESULTS = 300

interface QueryResultsBodyProps {
  results: QueryResult[]
  isActive: boolean
  expandedKeys: Set<string>
  toggleExpand: (key: string) => void
  collapsedGroups: Set<string>
  toggleGroup: (sourceGuid: string) => void
  /** sourceGuid → list of selections on that source. */
  sourceSelectionsByGuid: Map<string, PlainTextSelection[]>
  findCode: (guid: string) => { name: string; color?: string } | undefined
  /** Navigation: called on result double-click. Each viewer wires this
   *  to its own navigation (zustand action inline; IPC in popout). */
  onOpenResult: (result: QueryResult, selection?: PlainTextSelection) => void
  /** Optional click handler for the source name in a group header. When
   *  omitted, the source name is plain text (popout mode — no document
   *  tabs to navigate to). */
  onOpenSource?: (sourceGuid: string) => void
  /** Optional sourceType resolver. Inline reads from store; popout
   *  falls back to filename detection inside ResultItem. */
  sourceTypeForGuid?: (sourceGuid: string) => SourceType | undefined
  pdfFilePathForGuid?: (sourceGuid: string) => string | undefined
  /** Optional resolver from sourceGuid to a PDF's page start offsets,
   *  so PDF text results can show their page number. */
  pdfPageOffsetsForGuid?: (sourceGuid: string) => number[] | undefined
  /** Optional resolver from sourceGuid to parsed survey data. Lets
   *  result rows render "Respondent N · Question N" for survey-cell
   *  matches. Inline mode pulls from the document store; popout mode
   *  reads from the init data sent over IPC. */
  surveyForGuid?: (sourceGuid: string) => SurveyData | undefined
  /** Optional missing-document warning (inline only — popout doesn't
   *  surface this currently). */
  missingDocuments?: string[]
  /** Scroll to this document's results (opening its group) and flash its
   *  header: the Results Map asked for it. A new `seq` asks again. */
  reveal?: { guid: string; seq: number } | null
  /** The reveal has been done (or given up), so a later mount doesn't repeat it. */
  onRevealed?: () => void
}

export function QueryResultsBody({
  results,
  isActive,
  expandedKeys,
  toggleExpand,
  collapsedGroups,
  toggleGroup,
  sourceSelectionsByGuid,
  findCode,
  onOpenResult,
  onOpenSource,
  sourceTypeForGuid,
  pdfFilePathForGuid,
  pdfPageOffsetsForGuid,
  surveyForGuid,
  missingDocuments,
  reveal,
  onRevealed
}: QueryResultsBodyProps) {
  const { t } = useTranslation()
  const groups = useMemo(() => groupByDocument(results), [results])

  // Thousands of results are drawn a batch at a time: the first at once,
  // then more after each frame until all are there, so the window never
  // stops for long (7,000 results at once froze it for over a second).
  const [growth, setGrowth] = useState<{ results: QueryResult[]; count: number }>({ results, count: FIRST_RESULTS })
  const shownCount = growth.results === results ? growth.count : FIRST_RESULTS
  useEffect(() => {
    if (shownCount >= results.length) return
    const timer = setTimeout(() => setGrowth({ results, count: shownCount + MORE_RESULTS }), 0)
    return () => clearTimeout(timer)
  }, [results, shownCount])
  let budget = shownCount

  // Bring a document's results into view. Its group may not be drawn yet
  // (results come a batch at a time), so look for it each frame, a while.
  const scope = useId()
  const revealLatest = useRef({ collapsedGroups, toggleGroup, onRevealed })
  revealLatest.current = { collapsedGroups, toggleGroup, onRevealed }
  useEffect(() => {
    if (!reveal) return
    const { collapsedGroups: collapsed, toggleGroup: toggle } = revealLatest.current
    if (collapsed.has(reveal.guid)) toggle(reveal.guid)
    let frame = 0
    let tries = 0
    const look = (): void => {
      const el = document.querySelector<HTMLElement>(`[data-results-body="${CSS.escape(scope)}"][data-result-group="${CSS.escape(reveal.guid)}"]`)
      if (el) {
        // Scroll the list itself, at once: scrollIntoView also shifts the
        // panes around it, and a smooth scroll is dropped in a window
        // that's behind another (the map's) as it starts.
        let list = el.parentElement
        while (list && !/(auto|scroll)/.test(getComputedStyle(list).overflowY)) list = list.parentElement
        if (list) list.scrollTop += el.getBoundingClientRect().top - list.getBoundingClientRect().top
        const head = el.querySelector<HTMLElement>('.query-results-group-header')
        if (head) {
          head.classList.remove('query-results-group-flash')
          void head.offsetWidth
          head.classList.add('query-results-group-flash')
        }
        revealLatest.current.onRevealed?.()
        return
      }
      if (++tries < 120) frame = requestAnimationFrame(look)
      else revealLatest.current.onRevealed?.()
    }
    frame = requestAnimationFrame(look)
    return () => cancelAnimationFrame(frame)
  }, [reveal, scope])
  // What each listed result is given stays the same from batch to batch.
  const latest = useRef({ toggleExpand, onOpenResult })
  latest.current = { toggleExpand, onOpenResult }
  const toggleOne = useCallback((key: string) => latest.current.toggleExpand(key), [])
  const openOne = useCallback((result: QueryResult, selection?: PlainTextSelection) => latest.current.onOpenResult(result, selection), [])
  const menuOn = useCallback((e: React.MouseEvent, copy: () => void) => setContextMenu({ x: e.clientX, y: e.clientY, copy }), [])
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; copy: () => void } | null>(null)
  const menuPos = useClampedMenuPosition(contextMenu)

  // Dismiss the context menu on any mousedown outside it.
  useEffect(() => {
    if (!contextMenu) return
    const handleDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.context-menu')) setContextMenu(null)
    }
    document.addEventListener('mousedown', handleDown)
    return () => document.removeEventListener('mousedown', handleDown)
  }, [contextMenu])

  return (
    <>
      {!isActive && (
        <div className="empty-state" style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' }}>
          {t('results.noActive')}
          <br />
          {t('results.noActiveHint')}
        </div>
      )}
      {isActive && missingDocuments && missingDocuments.length > 0 && (
        <div
          style={{
            padding: '8px 12px',
            // Space under it too, before the first document's results.
            margin: 8,
            borderRadius: 'var(--radius-sm)',
            background: 'color-mix(in srgb, var(--warning, #e0a020) 12%, transparent)',
            border: '1px solid color-mix(in srgb, var(--warning, #e0a020) 30%, transparent)',
            fontSize: 'var(--font-size-sm)',
            color: 'var(--text-secondary)'
          }}
        >
          {t('results.missingDocs', { count: missingDocuments.length })}
        </div>
      )}
      {isActive && results.length === 0 && (
        <div className="empty-state" style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)' }}>
          {t('results.noMatches')}
        </div>
      )}
      {groups.map((group) => {
        if (budget <= 0) return null
        const isCollapsed = collapsedGroups.has(group.sourceGuid)
        const drawn = isCollapsed ? group.results : group.results.slice(0, budget)
        if (!isCollapsed) budget -= drawn.length
        return (
          <div key={group.sourceGuid} data-results-body={scope} data-result-group={group.sourceGuid}>
            <div
              className="query-results-group-header"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 10px',
                background: 'var(--bg-tertiary)',
                borderBottom: '1px solid var(--border-color)',
                cursor: 'pointer',
                userSelect: 'none',
                position: 'sticky',
                top: 0,
                zIndex: 1
              }}
              onClick={() => toggleGroup(group.sourceGuid)}
              {...keyActivate({ expanded: !isCollapsed })}
            >
              <Icon
                icon={isCollapsed ? faChevronRight : faChevronDown}
                style={{ fontSize: 9, width: 12, textAlign: 'center', opacity: 0.6 }}
              />
              <span
                style={{
                  fontSize: 'var(--font-size-sm)',
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  flex: 1,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  cursor: onOpenSource ? 'pointer' : undefined
                }}
                {...(onOpenSource ? keyActivate() : {})}
                onClick={onOpenSource
                  ? (e) => { e.stopPropagation(); onOpenSource(group.sourceGuid) }
                  : undefined}
                title={onOpenSource ? t('results.openDocument') : undefined}
              >
                {group.sourceName}
              </span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>
                {t('results.matchCount', { count: group.results.length })}
              </span>
            </div>

            {!isCollapsed && (() => {
              // A result's key: one passage can give several results (an
              // overlap query gives each place it overlaps), so the key has
              // where in the passage, and a count for any still alike.
              const seen = new Map<string, number>()
              return drawn.map((result) => {
              const base = resultKey(result)
              const n = seen.get(base) ?? 0
              seen.set(base, n + 1)
              const key = n === 0 ? base : `${base}#${n}`
              return (
                <ListedResult
                  key={key}
                  itemKey={key}
                  result={result}
                  isExpanded={expandedKeys.has(key)}
                  toggle={toggleOne}
                  onOpenResult={openOne}
                  selections={sourceSelectionsByGuid.get(result.sourceGuid) || NO_SELECTIONS}
                  findCode={findCode}
                  sourceType={sourceTypeForGuid?.(result.sourceGuid)}
                  pdfFilePath={pdfFilePathForGuid?.(result.sourceGuid)}
                  pdfPageOffsets={pdfPageOffsetsForGuid?.(result.sourceGuid)}
                  survey={surveyForGuid?.(result.sourceGuid)}
                  onContextMenu={menuOn}
                />
              )
              })
            })()}
          </div>
        )
      })}

      {contextMenu && (
        <div
          ref={menuPos.ref}
          className="context-menu"
          style={{ left: menuPos.x, top: menuPos.y }}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div
            className="context-menu-item"
            onClick={() => {
              contextMenu.copy()
              setContextMenu(null)
            }}
          >
            {t('results.copy')}
          </div>
        </div>
      )}
    </>
  )
}
