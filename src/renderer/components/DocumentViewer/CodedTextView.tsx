import React, { memo, useMemo, useRef, useCallback, useState, useEffect, useLayoutEffect, useId } from 'react'
import type { PlainTextSelection, Code, Memo, SourceType } from '../../models/types'
import { codepointCount } from '../../utils/unicode'
import { Icon, QUOTE_ICON, MEMO_POINT_ICON, MEMO_RANGED_ICON } from '../Icon'
import { useQuoteStore } from '../../stores/quote-store'
import { getFormat, type LineAnnotation } from '../../utils/format-registry'
import { layoutBrackets, capGeometry, bracketPieces, COL_W, LABEL_H, LABEL_GAP } from './bracketLayout'
import { layoutIcons, buildIconItems, iconRoomAt, ICON_COL_W, LABEL_TO_ICON_GAP, LINE_GROUP_TOLERANCE, type IconGroup } from './iconLayout'
import { measureLabelWidth } from '../../utils/measure-text'
import { MemoQuoteIcons } from './MemoQuoteIcons'
import { TranscriptGutter, TRANSCRIPT_ROW_STYLE } from './TranscriptGutter'
import { CodeLabel } from './CodeLabel'
import { useAiCodings } from '../../utils/ai/ai-codings'
import { useMemoStore } from '../../stores/memo-store'
import { blendColors, highlightCorners, highlightFill, multiColorUnderline } from '../../utils/code-highlight'
import { computeTextEdit } from '../../utils/text-edit-offsets'
import { continueListEdit, toggleMarkEdit } from '../../utils/notes'
import { useTranslation } from 'react-i18next'
import { moveCaret, type Caret } from '../../utils/text-caret'

interface Props {
  text: string
  sourceType?: SourceType
  selections: PlainTextSelection[]
  codes: Code[]
  contentMemos?: Memo[]
  quotes?: { guid: string; startCp: number; endCp: number }[]
  externalHighlightRange?: { startCp: number; endCp: number } | null
  onTextSelected: (startCp: number, endCp: number, selectedText: string) => void
  onMemoClick?: (memoGuid: string) => void
  onCodingRightClick: (
    e: React.MouseEvent,
    context: CodingRightClickContext
  ) => void
  /** Called when a [HH:MM:SS] timestamp is clicked (audio transcripts). */
  onTimestampClick?: (seconds: number) => void
  /** Codepoint range to highlight as "currently playing" (audio playback tracking). */
  playbackHighlightRange?: { startCp: number; endCp: number } | null
  /** Map of line index → { text, seconds } for timestamp display in place of line numbers. */
  lineTimestamps?: Map<number, { text: string; seconds: number }>
  /** Line index currently active during audio playback. */
  activeTimestampLine?: number | null
  /** Codepoint ranges to visually hide (render as zero-width). Text still exists for codepoint consistency. */
  hiddenRanges?: { cpStart: number; cpEnd: number }[]
  /** Hide the line-number gutter on the left. Used by SurveyViewer
   *  (each survey cell is rendered as its own CodedTextView, and
   *  per-cell "1" gutters read as visual noise). When true, lines
   *  render flush-left and no `TranscriptGutter` is emitted. */
  hideLineNumbers?: boolean
  /** Write and code in the same view (notes). Typing never touches the
   *  DOM directly: each beforeinput becomes a text edit handed to
   *  onTextEdit, and the view re-renders from the new text. */
  editable?: boolean
  onTextEdit?: (newText: string) => void
  /** The text selection collapsed (a click or typing) — any pending
   *  coding target is gone. */
  onSelectionCleared?: () => void
  /** Shown in an empty editable view. */
  placeholder?: string
  /** Put the caret in an editable view when it mounts. */
  autoFocus?: boolean
}

export interface CodingRightClickContext {
  // When right-clicking on already-coded text, these list every coding on the span
  existingCodings: { selectionGuid: string; codingGuid: string; codeGuid: string; startCp: number; endCp: number }[]
  // When right-clicking on a fresh text selection (uncoded), this is the pending range.
  // If pdfRegion is set, this is a box selection on a PDF page.
  pendingSelection?: { startCp: number; endCp: number; selectedText: string; pdfRegion?: import('../../models/types').PdfRegionSelection }
  // The codepoint offset at the right-click position. Previously fed
  // text point-memo creation; now only used by viewers that look up
  // existing codings/memos at a click position.
  codepointOffset?: number
  // Right-click position on a PDF page or image (no text/box selection).
  // Used by PDF and image viewers to create point memos pinned to a spot
  // on the page. Always page 1 for images.
  pdfPoint?: { page: number; x: number; y: number }
  // Memos that overlap the right-clicked position
  overlappingMemos?: { guid: string; title: string; startCp: number; endCp: number }[]
}

interface Span {
  charStart: number
  charEnd: number
  cpStart: number
  cpEnd: number
  activeCodes: { codeGuid: string; color: string; codingGuid: string; selectionGuid: string }[]
}

/** The part of a span that falls on one line. */
type LineSpan = Span & { lineCharStart: number; lineCharEnd: number; lineCpStart: number }

/** Index of the line containing codepoint `cp`, given each line's
 *  starting codepoint (ascending). */
function lineAtCp(lineStarts: number[], cp: number): number {
  let lo = 0
  let hi = lineStarts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (lineStarts[mid] <= cp) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** Long documents are rendered in blocks of this many lines, and only
 *  the blocks on or near the screen are built — the rest are empty
 *  placeholders of about the right height. Building every line up
 *  front took seconds for a book-length text. A block is kept once
 *  built, so a text selection or a measured overlay never loses the
 *  DOM it refers to. */
/** Read by screen readers, not shown. */
const VISUALLY_HIDDEN: React.CSSProperties = {
  position: 'absolute', width: 1, height: 1, margin: -1, padding: 0, overflow: 'hidden',
  clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0
}

const BLOCK_LINES = 100
/** Documents shorter than this render in full, as they always have. */
const BLOCK_MIN_LINES = 400
/** How far beyond the visible area blocks are built ahead of time. */
const BLOCK_PRELOAD = '1500px 0px'
const LINE_PX = 22

/** Resolve a DOM boundary (node + offset) to a codepoint in the document.
 *  Walks up to the nearest [data-cpoffset] span; if the boundary landed on
 *  a non-cpoffset element (e.g. whitespace between spans, a line wrapper
 *  past its last atom), falls back to the nearest preceding cpoffset span's
 *  end position. */
/** The DOM point of code point `cp` in the text (none if its line isn't
 *  rendered). The reverse of resolveCpInContainer. */
function domPointAt(container: HTMLElement, cp: number): { node: Node; offset: number } | null {
  let last: { node: Node; offset: number } | null = null
  for (const span of container.querySelectorAll<HTMLElement>('[data-cpoffset]')) {
    if (span.closest('[data-coding-overlay]')) continue
    const start = parseInt(span.dataset.cpoffset!, 10)
    const chars = [...(span.textContent || '')]
    let node: Node = span
    while (node.firstChild && node.firstChild.nodeType !== Node.TEXT_NODE) node = node.firstChild
    const textNode = node.firstChild ?? node
    if (cp >= start && cp <= start + chars.length) {
      return { node: textNode, offset: chars.slice(0, cp - start).join('').length }
    }
    if (start <= cp) last = { node: textNode, offset: (textNode.textContent || '').length }
  }
  return last
}

/** Scroll `from`'s scrolling ancestors just enough to show `rect`, the
 *  way scrollIntoView({ block: 'nearest' }) would for an element; leaves
 *  them alone when it is already in view, or when it fills the view. */
function revealRect(from: HTMLElement, rect: DOMRect): void {
  let top = rect.top, bottom = rect.bottom, left = rect.left, right = rect.right
  const nearest = (lo: number, hi: number, viewLo: number, viewHi: number): number => {
    if (lo >= viewLo && hi <= viewHi) return 0
    if (lo < viewLo && hi > viewHi) return 0
    if (hi - lo > viewHi - viewLo) return lo < viewLo ? hi - viewHi : lo - viewLo
    return lo < viewLo ? lo - viewLo : hi - viewHi
  }
  for (let p = from.parentElement; p; p = p.parentElement) {
    const style = getComputedStyle(p)
    const scrollsY = /(auto|scroll|overlay)/.test(style.overflowY) && p.scrollHeight > p.clientHeight
    const scrollsX = /(auto|scroll|overlay)/.test(style.overflowX) && p.scrollWidth > p.clientWidth
    if (!scrollsY && !scrollsX) continue
    const view = p.getBoundingClientRect()
    const viewTop = view.top + p.clientTop
    const viewLeft = view.left + p.clientLeft
    const dy = scrollsY ? nearest(top, bottom, viewTop, viewTop + p.clientHeight) : 0
    const dx = scrollsX ? nearest(left, right, viewLeft, viewLeft + p.clientWidth) : 0
    if (dy === 0 && dx === 0) continue
    const beforeTop = p.scrollTop, beforeLeft = p.scrollLeft
    p.scrollTop += dy
    p.scrollLeft += dx
    const movedY = p.scrollTop - beforeTop, movedX = p.scrollLeft - beforeLeft
    top -= movedY; bottom -= movedY; left -= movedX; right -= movedX
  }
}

function resolveCpInContainer(container: HTMLElement, node: Node, offset: number): number | null {
  let targetNode: Node
  let charOffset: number

  if (node.nodeType === Node.TEXT_NODE) {
    targetNode = node
    charOffset = offset
  } else {
    const children = node.childNodes
    if (offset >= children.length) {
      const last = children[children.length - 1]
      if (!last) return null
      targetNode = last
      charOffset = last.textContent?.length ?? 0
    } else {
      targetNode = children[offset]
      charOffset = 0
    }
  }

  let el = targetNode instanceof HTMLElement ? targetNode : targetNode.parentElement
  while (el && el !== container) {
    if (el.dataset.cpoffset !== undefined) {
      const cpStart = parseInt(el.dataset.cpoffset, 10)
      if (targetNode.nodeType === Node.TEXT_NODE) {
        const textBefore = targetNode.textContent?.slice(0, charOffset) ?? ''
        return cpStart + [...textBefore].length
      }
      return cpStart
    }
    el = el.parentElement
  }
  let cur: Node | null = targetNode
  while (cur && cur !== container) {
    if (cur instanceof HTMLElement && cur.dataset.cpoffset !== undefined) {
      const cpStart = parseInt(cur.dataset.cpoffset, 10)
      return cpStart + [...(cur.textContent || '')].length
    }
    if (cur.previousSibling) {
      cur = cur.previousSibling
      while (cur.lastChild) cur = cur.lastChild
    } else {
      cur = cur.parentNode
    }
  }
  return null
}

/** The previous state if a rebuilt value has the same content, else the
 *  new one. The margin overlay effect runs after every render and stores
 *  freshly built arrays; handing React back the old array when nothing
 *  moved lets it skip the re-render, instead of re-rendering (and
 *  rebuilding the overlay) on every animation frame. */
function sameContent<T>(prev: T, next: T): T {
  return JSON.stringify(prev) === JSON.stringify(next) ? prev : next
}

/** Memoised: a transcript's editor re-renders on every playback tick, and
 *  with stable props this view then skips the re-render (and its margin
 *  overlay measuring) unless something it shows actually changed. */
export const CodedTextView = memo(CodedTextViewImpl)

function CodedTextViewImpl({
  text,
  sourceType,
  selections,
  codes,
  contentMemos,
  quotes: quotesProp,
  externalHighlightRange,
  onTextSelected,
  onMemoClick,
  onCodingRightClick,
  onTimestampClick,
  playbackHighlightRange,
  lineTimestamps,
  activeTimestampLine,
  hiddenRanges,
  hideLineNumbers,
  editable = false,
  onTextEdit,
  onSelectionCleared,
  placeholder,
  autoFocus
}: Props) {
  const { t } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<HTMLDivElement>(null)

  // Margin hover: the codepoint range to programmatically select
  const [hoveredRange, setHoveredRange] = useState<{ startCp: number; endCp: number } | null>(null)
  const [lockedRange, setLockedRange] = useState<{ startCp: number; endCp: number } | null>(null)
  const [memoPopup, setMemoPopup] = useState<{ items: Memo[]; x: number; y: number; isQuote?: boolean; showDelete?: boolean } | null>(null)

  const activeRange = externalHighlightRange || lockedRange || hoveredRange

  // The keyboard's caret in a read-only text (utils/text-caret.ts): its
  // selection goes through lockedRange, as a clicked label's does, so it
  // is a real selection that can be coded. A collapsed caret is drawn.
  const [caret, setCaretState] = useState<Caret | null>(null)
  // Each key sees the caret the previous one left, even if the view hasn't
  // re-rendered in between (key repeat).
  const caretRef = useRef<Caret | null>(null)
  const setCaret = useCallback((c: Caret | null) => { caretRef.current = c; setCaretState(c) }, [])
  // The caret last brought into view (see the effect that draws it).
  const revealedCaret = useRef<Caret | null>(null)
  // The mouse puts the caret where the reader is already looking, so it
  // never moves the view.
  const setCaretByMouse = useCallback((c: Caret) => { revealedCaret.current = c; setCaret(c) }, [setCaret])
  const [caretBox, setCaretBox] = useState<{ left: number; top: number; height: number } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const hintId = useId()

  // Codings made by an AI coder: a sparkle beside their code names.
  const aiCodings = useAiCodings(selections)
  const codeMap = useMemo(() => {
    const m = new Map<string, Code>()
    const walk = (list: Code[]) => {
      for (const c of list) {
        m.set(c.guid, c)
        walk(c.children)
      }
    }
    walk(codes)
    return m
  }, [codes])

  // Build spans with highlight information
  const spans = useMemo(() => {
    if (!text) return []
    const codepoints = [...text]
    const len = codepoints.length

    type Event = {
      pos: number
      type: 'start' | 'end'
      codeGuid: string
      color: string
      codingGuid: string
      selectionGuid: string
    }
    const events: Event[] = []

    for (const sel of selections) {
      for (const coding of sel.codings) {
        const code = codeMap.get(coding.codeGuid)
        if (!code) continue
        events.push({
          pos: sel.startPosition,
          type: 'start',
          codeGuid: coding.codeGuid,
          color: code.color || '#888',
          codingGuid: coding.guid,
          selectionGuid: sel.guid
        })
        events.push({
          pos: sel.endPosition,
          type: 'end',
          codeGuid: coding.codeGuid,
          color: code.color || '#888',
          codingGuid: coding.guid,
          selectionGuid: sel.guid
        })
      }
    }

    if (events.length === 0) {
      return [{
        charStart: 0,
        charEnd: text.length,
        cpStart: 0,
        cpEnd: len,
        activeCodes: []
      }] as Span[]
    }

    events.sort((a, b) => {
      if (a.pos !== b.pos) return a.pos - b.pos
      if (a.type === 'start' && b.type === 'end') return -1
      if (a.type === 'end' && b.type === 'start') return 1
      return 0
    })

    // Events are visited in position order, so codepoint → char index
    // conversion walks forward from the previous position instead of
    // rescanning the text from the start for every span.
    let convCp = 0
    let convChar = 0
    const toCharIndex = (cp: number): number => {
      while (convCp < cp && convChar < text.length) {
        const c = text.charCodeAt(convChar)
        convChar += c >= 0xd800 && c <= 0xdbff && convChar + 1 < text.length ? 2 : 1
        convCp++
      }
      return convChar
    }

    const result: Span[] = []
    const active: Map<
      string,
      { codeGuid: string; color: string; codingGuid: string; selectionGuid: string }
    > = new Map()
    let currentPos = 0

    for (const evt of events) {
      if (evt.pos > currentPos && currentPos < len) {
        const spanEnd = Math.min(evt.pos, len)
        result.push({
          charStart: toCharIndex(currentPos),
          charEnd: toCharIndex(spanEnd),
          cpStart: currentPos,
          cpEnd: spanEnd,
          activeCodes: Array.from(active.values())
        })
        currentPos = spanEnd
      }

      const key = `${evt.codingGuid}`
      if (evt.type === 'start') {
        active.set(key, {
          codeGuid: evt.codeGuid,
          color: evt.color,
          codingGuid: evt.codingGuid,
          selectionGuid: evt.selectionGuid
        })
      } else {
        active.delete(key)
      }
    }

    if (currentPos < len) {
      result.push({
        charStart: toCharIndex(currentPos),
        charEnd: text.length,
        cpStart: currentPos,
        cpEnd: len,
        activeCodes: Array.from(active.values())
      })
    }

    return result
  }, [text, selections, codeMap])

  // Split text into lines for line number display
  const lines = useMemo(() => {
    if (spans.length === 0) return []

    // Walk through spans and split by newline characters to build lines,
    // where each line is an array of sub-spans. Each piece records the
    // codepoint it starts at, counted forward as we go — working it out
    // later from the span's start made rendering quadratic in the length
    // of an uncoded document (one span covering the whole text).
    const result: { spans: LineSpan[] }[] = []
    let currentLine: LineSpan[] = []

    for (const span of spans) {
      const content = text.slice(span.charStart, span.charEnd)
      let lineCpStart = span.cpStart
      // Split this span's content by newlines
      let searchFrom = 0
      while (true) {
        const nlIdx = content.indexOf('\n', searchFrom)
        if (nlIdx === -1) {
          // Rest of span is on current line
          if (searchFrom < content.length) {
            currentLine.push({
              ...span,
              lineCharStart: span.charStart + searchFrom,
              lineCharEnd: span.charStart + content.length,
              lineCpStart
            })
          }
          break
        } else {
          // Push content up to and including the newline onto current line
          currentLine.push({
            ...span,
            lineCharStart: span.charStart + searchFrom,
            lineCharEnd: span.charStart + nlIdx + 1,
            lineCpStart
          })
          lineCpStart += codepointCount(text, span.charStart + searchFrom, span.charStart + nlIdx + 1)
          result.push({ spans: currentLine })
          currentLine = []
          searchFrom = nlIdx + 1
        }
      }
    }
    // Push final line
    if (currentLine.length > 0) {
      result.push({ spans: currentLine })
    }

    return result
  }, [spans, text])

  // The codepoint each line starts at, for finding a codepoint's line.
  const lineStarts = useMemo(() => lines.map((line) => line.spans[0]?.lineCpStart ?? 0), [lines])

  // Format-aware annotations per line (block class + inline styles)
  const formatAnnotations = useMemo((): LineAnnotation[] | null => {
    const fmt = getFormat(sourceType)
    return fmt.parseDocument(text)
  }, [sourceType, text])

  const handleMouseUp = useCallback(() => {
    if (!containerRef.current) return

    const sel = window.getSelection()
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      if (editable) onSelectionCleared?.()
      // A click puts the keyboard's caret there.
      if (!editable && sel && sel.rangeCount > 0) {
        const cp = resolveCpInContainer(containerRef.current, sel.anchorNode!, sel.anchorOffset)
        if (cp !== null) setCaretByMouse({ anchor: cp, focus: cp })
      }
      return
    }

    const range = sel.getRangeAt(0)
    const container = containerRef.current

    const startCp = resolveCpInContainer(container, range.startContainer, range.startOffset)
    const endCp = resolveCpInContainer(container, range.endContainer, range.endOffset)
    if (startCp === null || endCp === null) return
    // The keyboard carries on from a mouse selection.
    if (!editable) setCaretByMouse({ anchor: startCp, focus: endCp })

    if (startCp < endCp) {
      const selectedText = [...text].slice(startCp, endCp).join('')
      onTextSelected(startCp, endCp, selectedText)
    }
  }, [text, onTextSelected, editable, onSelectionCleared, setCaretByMouse])

  // ── The keyboard's caret (read-only text) ──
  const textCps = useMemo(() => [...text], [text])
  const [textFocused, setTextFocused] = useState(false)
  const handleCaretKey = useCallback((e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editable || e.target !== e.currentTarget) return
    const current = caretRef.current ?? { anchor: 0, focus: 0 }
    const wasSelection = current.anchor !== current.focus
    let next: Caret | null = null
    let said = ''
    if (e.key === 'Escape' && wasSelection) {
      next = { anchor: current.focus, focus: current.focus }
    } else if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'a') {
      next = { anchor: 0, focus: textCps.length }
    } else {
      const moved = moveCaret(current, e, textCps, lineStarts, getComputedStyle(e.currentTarget).direction === 'rtl')
      if (!moved) return
      next = moved.caret
      said = moved.passed
    }
    e.preventDefault()
    setCaret(next)
    const start = Math.min(next.anchor, next.focus)
    const end = Math.max(next.anchor, next.focus)
    if (start !== end && (e.shiftKey || e.key.toLowerCase() === 'a')) {
      const chosen = textCps.slice(start, end).join('')
      said = t('viewer.selectedText', { text: chosen.length > 300 ? chosen.slice(0, 300) + '…' : chosen })
    } else if (start === end && wasSelection) {
      onSelectionCleared?.()
    }
    setAnnouncement(said.trim() === '' ? (said.length > 0 ? ' ' : '') : said)
  }, [editable, setCaret, textCps, lineStarts, t, onSelectionCleared])

  // The caret's selection is the view's selection (lockedRange), so a
  // code's shortcut, its menu (Shift+F10) or a new code applies to it.
  useEffect(() => {
    if (editable || !caret) return
    const start = Math.min(caret.anchor, caret.focus)
    const end = Math.max(caret.anchor, caret.focus)
    setLockedRange(start !== end ? { startCp: start, endCp: end } : null)
  }, [caret, editable])

  // Draw a collapsed caret where it is, while the text has the focus, and
  // keep it in view when a key moves it. Only then: the text getting the
  // focus back leaves the view be. After Find or a result moved the view,
  // the caret is still where it was last put, often far off; a click to
  // focus the text again scrolled back there, so the click landed on
  // another page (#41).
  useLayoutEffect(() => {
    const el = containerRef.current
    if (editable || !caret || !el || !textFocused) { setCaretBox(null); return }
    const point = domPointAt(el, caret.focus)
    if (!point) { setCaretBox(null); return }
    const holder = point.node.nodeType === Node.TEXT_NODE ? point.node.parentElement : (point.node as HTMLElement)
    const r = document.createRange()
    r.setStart(point.node, Math.min(point.offset, (point.node.textContent || '').length))
    r.collapse(true)
    let rect: DOMRect | undefined = r.getClientRects()[0]
    if (!rect || rect.height === 0) rect = holder?.getBoundingClientRect()
    // Scroll by the caret's own line, not its holder: the holder can be a
    // whole paragraph taller than the view, and scrolling that into view
    // jumps to one of its edges (#39).
    if (rect && caret !== revealedCaret.current) revealRect(el, rect)
    revealedCaret.current = caret
    if (caret.anchor !== caret.focus) { setCaretBox(null); return }
    rect = r.getClientRects()[0]
    if (!rect || rect.height === 0) rect = holder?.getBoundingClientRect()
    if (!rect) { setCaretBox(null); return }
    const box = el.getBoundingClientRect()
    setCaretBox({ left: rect.left - box.left, top: rect.top - box.top, height: rect.height || 18 })
  }, [caret, editable, textFocused])

  // Precompute memo ranges for highlighting
  const memoRanges = useMemo(() => {
    if (!contentMemos || contentMemos.length === 0) return []
    return contentMemos
      .filter((m) => m.startPosition !== undefined && m.endPosition !== undefined && m.startPosition !== m.endPosition)
      .map((m) => ({ startCp: m.startPosition!, endCp: m.endPosition!, title: m.title }))
  }, [contentMemos])

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, span: Span) => {
      e.preventDefault()

      // Also check if there's a pending text selection
      const sel = window.getSelection()
      let pendingSelection: CodingRightClickContext['pendingSelection'] | undefined

      if (sel && !sel.isCollapsed && sel.rangeCount > 0 && containerRef.current) {
        const range = sel.getRangeAt(0)
        const container = containerRef.current
        const startCp = resolveCpInContainer(container, range.startContainer, range.startOffset)
        const endCp = resolveCpInContainer(container, range.endContainer, range.endOffset)
        if (startCp !== null && endCp !== null && startCp < endCp) {
          pendingSelection = {
            startCp,
            endCp,
            selectedText: [...text].slice(startCp, endCp).join('')
          }
        }
      }

      // Find the codepoint at the actual click position from the DOM
      let clickCp = span.cpStart
      const clickTarget = e.target as HTMLElement
      // Walk up to find the nearest element with data-cpoffset
      let cpEl: HTMLElement | null = clickTarget
      while (cpEl && cpEl.dataset.cpoffset === undefined) {
        cpEl = cpEl.parentElement
      }
      if (cpEl?.dataset.cpoffset !== undefined) {
        clickCp = parseInt(cpEl.dataset.cpoffset, 10)
      }
      const overlappingMemos = memoRanges
        .filter((mr) => clickCp >= mr.startCp && clickCp < mr.endCp)
        .map((mr) => {
          const memo = contentMemos?.find(
            (m) => m.startPosition === mr.startCp && m.endPosition === mr.endCp
          )
          return memo ? { guid: memo.guid, title: memo.title || t('memos.untitled'), startCp: mr.startCp, endCp: mr.endCp } : null
        })
        .filter((x): x is { guid: string; title: string; startCp: number; endCp: number } => x !== null)

      onCodingRightClick(e, {
        existingCodings: span.activeCodes.map((ac) => {
          const sel = selections.find((s) => s.guid === ac.selectionGuid)
          return {
            selectionGuid: ac.selectionGuid,
            codingGuid: ac.codingGuid,
            codeGuid: ac.codeGuid,
            startCp: sel?.startPosition ?? 0,
            endCp: sel?.endPosition ?? 0
          }
        }),
        pendingSelection,
        codepointOffset: span.cpStart,
        overlappingMemos: overlappingMemos.length > 0 ? overlappingMemos : undefined
      })
    },
    [memoRanges, onCodingRightClick, text, contentMemos, t, selections]
  )

  // Build margin annotations: map each line to its active codings
  const marginAnnotations = useMemo(() => {
    if (lines.length === 0) return { perLine: [] as any[], maxCol: 0 }

    // For each selection+coding, figure out which lines it spans
    type MarginEntry = {
      codeGuid: string
      codeName: string
      color: string
      startLine: number
      endLine: number // inclusive
      selStartCp: number // codepoint range for highlighting
      selEndCp: number
      selectionGuid: string
      codingGuid: string
    }

    const entries: MarginEntry[] = []

    for (const sel of selections) {
      if (sel.startPosition >= sel.endPosition) continue
      const startLine = lineAtCp(lineStarts, sel.startPosition)
      const endLine = lineAtCp(lineStarts, sel.endPosition - 1)

      for (const coding of sel.codings) {
        const code = codeMap.get(coding.codeGuid)
        if (!code) continue
        entries.push({
          codeGuid: coding.codeGuid,
          codeName: code.name,
          color: code.color || '#888',
          startLine,
          endLine,
          selStartCp: sel.startPosition,
          selEndCp: sel.endPosition,
          selectionGuid: sel.guid,
          codingGuid: coding.guid
        })
      }
    }

    // Deduplicate brackets: same code on same line range = one bracket
    const seen = new Set<string>()
    const unique = entries.filter((e) => {
      const key = `${e.codeGuid}:${e.startLine}:${e.endLine}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    // Track extra labels: same code on same line range but different selection positions
    // These get labels but not extra brackets
    const extraLabelsSeen = new Set<string>()
    for (const e of unique) extraLabelsSeen.add(`${e.codeGuid}:${e.selStartCp}:${e.selEndCp}`)
    const extraLabels: MarginEntry[] = entries.filter((e) => {
      const selKey = `${e.codeGuid}:${e.selStartCp}:${e.selEndCp}`
      if (extraLabelsSeen.has(selKey)) return false
      extraLabelsSeen.add(selKey)
      return true
    })

    // Assign columns to avoid overlapping brackets
    // Sort by startLine, then longer spans first (so they sit in outer columns)
    const sorted = [...unique].sort((a, b) => {
      if (a.startLine !== b.startLine) return a.startLine - b.startLine
      const aLen = a.endLine - a.startLine
      const bLen = b.endLine - b.startLine
      return bLen - aLen
    })

    const columnAssignments: (MarginEntry & { column: number })[] = []
    const columnEnds: number[] = [] // tracks the endLine of each column

    for (const entry of sorted) {
      let col = 0
      for (col = 0; col < columnEnds.length; col++) {
        if (columnEnds[col] < entry.startLine) break
      }
      if (col === columnEnds.length) columnEnds.push(-1)
      columnEnds[col] = entry.endLine
      columnAssignments.push({ ...entry, column: col })
    }

    // Build extra label entries with the same column as their parent bracket
    const extraLabelAssignments: (MarginEntry & { column: number })[] = extraLabels.map((e) => {
      // Find the matching bracket entry to inherit its column
      const match = columnAssignments.find((ca) => ca.codeGuid === e.codeGuid && ca.startLine === e.startLine && ca.endLine === e.endLine)
      return { ...e, column: match?.column ?? 0 }
    })

    // For labels: assign a label row offset so labels on the same line don't overlap
    // Include both bracket entries and extra label entries
    const allLabelEntries = [...columnAssignments, ...extraLabelAssignments]
    const labelOffsets = new Map<MarginEntry, number>()
    const startLineGroups = new Map<number, (typeof allLabelEntries)[number][]>()
    for (const entry of allLabelEntries) {
      const group = startLineGroups.get(entry.startLine) || []
      group.push(entry)
      startLineGroups.set(entry.startLine, group)
    }
    for (const [, group] of startLineGroups) {
      // Sort within group by column so labels stack in order
      group.sort((a, b) => a.column - b.column)
      for (let i = 0; i < group.length; i++) {
        labelOffsets.set(group[i], i)
      }
    }

    // Build per-line annotation info
    const perLine: {
      annotations: {
        codeName: string
        color: string
        column: number
        isStart: boolean
        isEnd: boolean
        isMid: boolean
        isLabelOnly: boolean // extra label entry — no bracket, just the name
        labelOffset: number // vertical offset for the label (0, 1, 2...)
        codeGuid: string
        selStartCp: number
        selEndCp: number
        selectionGuid: string
        codingGuid: string
      }[]
    }[] = lines.map(() => ({ annotations: [] }))

    for (const entry of columnAssignments) {
      for (let line = entry.startLine; line <= entry.endLine; line++) {
        if (line < 0 || line >= perLine.length) continue
        perLine[line].annotations.push({
          codeName: entry.codeName,
          color: entry.color,
          column: entry.column,
          isStart: line === entry.startLine,
          isEnd: line === entry.endLine,
          isMid: line > entry.startLine && line < entry.endLine,
          isLabelOnly: false,
          labelOffset: labelOffsets.get(entry) ?? 0,
          codeGuid: entry.codeGuid,
          selStartCp: entry.selStartCp,
          selEndCp: entry.selEndCp,
          selectionGuid: entry.selectionGuid,
          codingGuid: entry.codingGuid
        })
      }
    }

    // Add extra labels (no brackets) for same-code different-selection on same lines
    for (const entry of extraLabelAssignments) {
      const line = entry.startLine
      if (line < 0 || line >= perLine.length) continue
      perLine[line].annotations.push({
        codeName: entry.codeName,
        color: entry.color,
        column: entry.column,
        isStart: false,
        isEnd: false,
        isMid: false,
        isLabelOnly: true,
        labelOffset: labelOffsets.get(entry) ?? 0,
        codeGuid: entry.codeGuid,
        selStartCp: entry.selStartCp,
        selEndCp: entry.selEndCp,
        selectionGuid: entry.selectionGuid,
        codingGuid: entry.codingGuid
      })
    }

    const maxCol = columnEnds.length
    return { perLine, maxCol }
  }, [lines, lineStarts, selections, codeMap])

  // Width for the line-number gutter — sized to fit the widest line
  // number at the shared font-size-sm mono. 24 px of horizontal padding
  // plus ~8 px per digit, floored at 40 so the column never gets awkward
  // on very short documents.
  const lineNumberGutterWidth = useMemo(
    () => Math.max(40, 24 + String(Math.max(1, lines.length)).length * 8),
    [lines.length]
  )

  // Programmatically select the text corresponding to the active margin range
  useEffect(() => {
    // A margin HOVER is a transient preview; a lockedRange (click) or an
    // externalHighlightRange (programmatic navigation) is deliberate. The
    // distinction matters because this effect borrows the single native
    // selection to paint its highlight — and must not trample the user's
    // own in-progress text selection while doing so.
    const isHoverOnly = !externalHighlightRange && !lockedRange
    const liveSel = window.getSelection()
    const userHasManualSelection = !!liveSel && !liveSel.isCollapsed && liveSel.rangeCount > 0

    if (!containerRef.current || !activeRange) {
      // Don't wipe a selection the user is actively building (e.g. they
      // selected text and are now moving the mouse off a margin label on
      // the way to drag a code onto it). Only clear the preview selection
      // when there's no user selection to protect.
      // An editable view's caret is a collapsed selection the user put
      // there — leave it.
      if (!userHasManualSelection && !(editable && liveSel?.isCollapsed)) window.getSelection()?.removeAllRanges()
      return
    }

    // Hovering a margin label must never disturb an in-progress manual
    // selection. Without this guard, sweeping the cursor over an existing
    // code/memo/quote label en route to dragging a code would hijack the
    // native selection AND (via the onTextSelected call below) retarget the
    // coding to the hovered range — so the code lands on the wrong text, or
    // the selection appears to vanish entirely.
    if (isHoverOnly && userHasManualSelection) return

    const container = containerRef.current
    const { startCp, endCp } = activeRange

    // Find the DOM spans covering this codepoint range
    const allSpans = container.querySelectorAll<HTMLSpanElement>('[data-cpoffset]')
    let startNode: Node | null = null
    let startOffset = 0
    let endNode: Node | null = null
    let endOffset = 0

    // Find the deepest text node inside a span (handles memo wrapper nesting)
    const findTextNode = (el: HTMLElement): Node => {
      let node: Node = el
      while (node.firstChild && node.firstChild.nodeType !== Node.TEXT_NODE) {
        node = node.firstChild
      }
      return node.firstChild || node
    }

    for (const span of allSpans) {
      const cpOff = parseInt(span.dataset.cpoffset!, 10)
      const spanText = span.textContent || ''
      const spanCpLen = [...spanText].length
      const spanCpEnd = cpOff + spanCpLen

      if (startCp >= cpOff && startCp < spanCpEnd) {
        const localCp = startCp - cpOff
        const charIdx = [...spanText].slice(0, localCp).join('').length
        startNode = findTextNode(span)
        startOffset = charIdx
      }
      if (endCp > cpOff && endCp <= spanCpEnd) {
        const localCp = endCp - cpOff
        const charIdx = [...spanText].slice(0, localCp).join('').length
        endNode = findTextNode(span)
        endOffset = charIdx
      }
    }

    if (startNode && endNode) {
      try {
        const sel = window.getSelection()
        if (sel) {
          const range = document.createRange()
          range.setStart(startNode, startOffset)
          range.setEnd(endNode, endOffset)
          sel.removeAllRanges()
          sel.addRange(range)
          // Only register the working coding selection for a DELIBERATE
          // range (clicking a coding label = lockedRange, or programmatic
          // navigation = externalHighlightRange). A mere hover previews
          // visually but must not become the pending coding target — that
          // was the source of codes landing on whatever label the cursor
          // happened to pass over.
          if (!isHoverOnly) {
            onTextSelected(startCp, endCp, [...text].slice(startCp, endCp).join(''))
          }
        }
      } catch {
        // Range might be invalid in edge cases
      }
    }
  }, [activeRange, text, onTextSelected, externalHighlightRange, lockedRange, editable])

  type SpanAtom = { cpStart: number; cpEnd: number; node: React.ReactNode }

  /** `joins`: whether the coded text runs on into the span before and
   *  after this one (a passage coded with several codes is several spans),
   *  so only the run's own ends are rounded. */
  const buildSpanAtoms = (span: LineSpan, key: string, joins: { before: boolean; after: boolean }): SpanAtom[] => {
    const hasHighlight = span.activeCodes.length > 0
    const uniqueColors = [...new Set(span.activeCodes.map((ac) => ac.color))]
    const isMultiCode = uniqueColors.length > 1

    const alpha = isMultiCode ? 0.15 : 0.12
    const codeBg = hasHighlight ? blendColors(uniqueColors, alpha) : 'transparent'
    // As if drawn with a highlighter: a touch more ink towards the bottom
    // of each line, and rounded ends (highlightCorners).
    const codeFill = hasHighlight
      ? highlightFill(uniqueColors, alpha)
      : ''

    const underlineStyle = hasHighlight ? multiColorUnderline(uniqueColors) : {}

    const spanCps = [...text.slice(span.lineCharStart, span.lineCharEnd)]
    const cpOffset = span.lineCpStart
    const cpEnd = cpOffset + spanCps.length

    const overlapping = memoRanges.filter(
      (mr) => cpOffset < mr.endCp && cpEnd > mr.startCp
    )
    const hasMemo = overlapping.length > 0
    const hasAnyAnnotation = hasMemo

    // Build ALL background images in one combined list.
    // CSS backgroundImage order: first = painted on top.
    // Order (top to bottom): code underline, memo wave.
    const allBgImages: string[] = []
    const allBgSizes: string[] = []
    const allBgPositions: string[] = []

    // When annotations are present, convert ALL underlines to background images
    // so we can stack them at precise vertical positions.
    // Order (top to bottom): code underline, memo wave, quote wave.
    if (hasAnyAnnotation && hasHighlight) {
      // Convert single-code borderBottom to a linear-gradient background
      if (underlineStyle.borderBottom && !underlineStyle.backgroundImage) {
        const color = uniqueColors[0] || '#888'
        allBgImages.push(`linear-gradient(${color}, ${color})`)
        allBgSizes.push('100% 2px')
        allBgPositions.push('left calc(100% - 5px)')
      }
      // Multi-code gradient underline
      if (underlineStyle.backgroundImage) {
        allBgImages.push(underlineStyle.backgroundImage as string)
        allBgSizes.push(underlineStyle.backgroundSize as string || '4px 2.5px')
        allBgPositions.push('left calc(100% - 5px)')
      }
    }
    // Memo wave is rendered on a WRAPPER span (not per-atom) to keep it continuous.
    // Atoms just get paddingBottom for spacing.
    const codeStyle: React.CSSProperties = {
      position: 'relative' as const,
      // Each line of a wrapped passage its own rounded stroke, with its own
      // gradient, rather than one box cut across the lines.
      ...(hasHighlight ? { WebkitBoxDecorationBreak: 'clone', boxDecorationBreak: 'clone' } : {}),
      // When no annotations: use original underlineStyle (borderBottom or backgroundImage)
      // over the highlight's fill.
      ...(!hasAnyAnnotation ? underlineStyle : {}),
      ...(!hasAnyAnnotation && hasHighlight
        ? (underlineStyle.backgroundImage
          ? {
              backgroundImage: `${underlineStyle.backgroundImage as string}, ${codeFill}`,
              backgroundSize: `${(underlineStyle.backgroundSize as string) || '4px 2.5px'}, 100% 100%`,
              backgroundPosition: 'bottom left, top left',
              backgroundRepeat: 'repeat-x, no-repeat'
            }
          : { backgroundImage: codeFill })
        : {}),
      // When annotations: use combined background images for all underlines + waves.
      // The highlight colour is added as the last (bottom) background layer,
      // sized to cover only the content area (not the padding where waves render).
      ...(hasAnyAnnotation ? (() => {
        const allBgRepeats: string[] = allBgImages.map(() => 'repeat-x')
        // Add highlight as the last (bottom) background layer, covering only content area
        if (hasHighlight && codeBg !== 'transparent') {
          allBgImages.push(codeFill)
          allBgSizes.push('100% calc(100% - 8px)')
          allBgPositions.push('top left')
          allBgRepeats.push('no-repeat')
        }
        return {
          paddingBottom: 8,
          backgroundColor: 'transparent',
          ...(allBgImages.length > 0 ? {
            backgroundImage: allBgImages.join(', '),
            backgroundSize: allBgSizes.join(', '),
            backgroundPosition: allBgPositions.join(', '),
            backgroundRepeat: allBgRepeats.join(', ')
          } : {})
        }
      })() : {})
    }

    // No memos — single atom
    if (overlapping.length === 0) {
      const content = text.slice(span.lineCharStart, span.lineCharEnd)
      const codeTitles = hasHighlight
        ? span.activeCodes.map((ac) => codeMap.get(ac.codeGuid)?.name).filter(Boolean).join(', ')
        : undefined
      return [{
        cpStart: cpOffset,
        cpEnd,
        node: (
          <span
            key={key}
            data-cpoffset={cpOffset}
            style={hasHighlight ? { ...codeStyle, ...highlightCorners(!joins.before, !joins.after) } : codeStyle}
            onContextMenu={(e) => handleContextMenu(e, span)}
            title={codeTitles}
          >
            {content}
          </span>
        )
      }]
    }

    // Sub-split at memo and quote boundaries for precise atom codepoint ranges
    const breakpoints = new Set<number>()
    breakpoints.add(cpOffset)
    breakpoints.add(cpEnd)
    for (const mr of overlapping) {
      if (mr.startCp > cpOffset && mr.startCp < cpEnd) breakpoints.add(mr.startCp)
      if (mr.endCp > cpOffset && mr.endCp < cpEnd) breakpoints.add(mr.endCp)
    }
    const sorted = [...breakpoints].sort((a, b) => a - b)

    const atoms: SpanAtom[] = []
    for (let i = 0; i < sorted.length - 1; i++) {
      const segStart = sorted[i]
      const segEnd = sorted[i + 1]
      const localStart = segStart - cpOffset
      const localEnd = segEnd - cpOffset
      const segText = spanCps.slice(localStart, localEnd).join('')

      const segMemos = overlapping.filter(
        (mr) => segStart < mr.endCp && segEnd > mr.startCp
      )
      const hasMemo = segMemos.length > 0

      const memoTitles = segMemos.map((m) => m.title || t('viewer.selectionMemo')).join(', ')
      const codeTitles = hasHighlight
        ? span.activeCodes.map((ac) => codeMap.get(ac.codeGuid)?.name).filter(Boolean).join(', ')
        : ''
      const titleParts = [codeTitles, hasMemo ? t('viewer.memoTitles', { titles: memoTitles }) : ''].filter(Boolean)

      atoms.push({
        cpStart: segStart,
        cpEnd: segEnd,
        node: (
          <span
            key={`${key}-${i}`}
            data-cpoffset={segStart}
            style={hasHighlight ? { ...codeStyle, ...highlightCorners(i === 0 && !joins.before, i === sorted.length - 2 && !joins.after) } : codeStyle}
            onContextMenu={(e) => handleContextMenu(e, span)}
            title={titleParts.length > 0 ? titleParts.join(' | ') : undefined}
          >
            {segText}
          </span>
        )
      })
    }

    return atoms
  }

  const MARGIN_COL_W = 10
  const MARGIN_LABEL_W = 80
  // Breathing room kept clear between a fully-expanded label and the
  // true right edge of the pane.
  const LABEL_EDGE_PAD = 8
  const { maxCol } = marginAnnotations
  // Always reserve margin space so adding the first code doesn't cause a reflow.
  const effectiveMaxCol = Math.max(maxCol, 1)
  const bracketZoneW = effectiveMaxCol * MARGIN_COL_W + 6
  const marginW = bracketZoneW + MARGIN_LABEL_W + 4

  // Bracket overlay: measure coded text positions and render brackets in a single
  // overlay div, independent of per-line margin columns. This handles wrapped lines
  // correctly because positions are measured from actual DOM bounding rects.
  const bracketOverlayRef = useRef<HTMLDivElement>(null)
  const [iconGroups, setIconGroups] = useState<IconGroup[]>([])
  /** React-rendered label data for the bracket overlay. Labels need to
   *  live in React so mouseenter/click handlers survive overlay rebuilds. */
  interface BracketLabel {
    key: string
    left: number
    top: number
    color: string
    codeName: string
    selStartCp: number
    selEndCp: number
    selectionGuid: string
    codingGuid: string
    codeGuid: string
    /** How much room the label has before the edge of the pane — grows
     *  past MARGIN_LABEL_W when there's extra space instead of always
     *  ellipsing at a fixed width. */
    maxWidth: number
  }
  const [bracketLabels, setBracketLabels] = useState<BracketLabel[]>([])

  // Re-measure on container resize (e.g. when the user drags a split-pane).
  // The overlay effect below has no deps and re-runs on every render; this
  // state bump triggers that re-render after the resize has settled.
  const [, setResizeTick] = useState(0)
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let frameId = 0
    const observer = new ResizeObserver(() => {
      // Debounce via rAF so we re-measure once after layout settles.
      if (frameId) cancelAnimationFrame(frameId)
      frameId = requestAnimationFrame(() => setResizeTick((t) => t + 1))
    })
    observer.observe(container)
    return () => {
      observer.disconnect()
      if (frameId) cancelAnimationFrame(frameId)
    }
  }, [])
  // Measures the laid-out text after every render, so it has no dependency
  // list. It can't loop: it sets bracketLabels only through updaters that
  // hand back the previous value when nothing changed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!containerRef.current || !bracketOverlayRef.current) return
    const container = containerRef.current
    const overlay = bracketOverlayRef.current
    overlay.innerHTML = ''

    // Bail only when there's nothing at all to paint. Memos and
    // quotes are independent of selections — a selection memo or quote
    // can exist on uncoded text — so previously bailing on
    // `selections.length === 0` meant their icons never reached the
    // overlay.
    const hasMemos = !!contentMemos && contentMemos.length > 0
    const hasQuotes = !!quotesProp && quotesProp.length > 0
    if (selections.length === 0 && !hasMemos && !hasQuotes) {
      setBracketLabels((prev) => (prev.length === 0 ? prev : []))
      setIconGroups((prev) => (prev.length === 0 ? prev : []))
      return
    }

    const rafId = requestAnimationFrame(() => {
      if (!containerRef.current || !bracketOverlayRef.current) return
      const containerRect = container.getBoundingClientRect()
      const allSpans = container.querySelectorAll<HTMLSpanElement>('[data-cpoffset]')

      // Ceiling for the margin column position: where the flex placeholder
      // div actually sits (or the equivalent fallback formula before it's
      // mounted). Text can never render past this, since it's bounded by
      // the same flex box.
      const firstMarginDiv = container.querySelector<HTMLDivElement>('[data-margin-col]')
      // Horizontal positions in the margin are distances from the
      // container's start edge: its left, or its right in a right-to-left
      // interface, where the margin's layers are mirrored to match (the
      // bracket layer flipped by CSS, the labels and icons placed from the
      // start edge).
      const rtl = getComputedStyle(container).direction === 'rtl'
      let marginCeilingPx = containerRect.width - (MARGIN_LABEL_W + bracketZoneW + 14)
      if (firstMarginDiv) {
        const rect = firstMarginDiv.getBoundingClientRect()
        marginCeilingPx = rtl
          ? containerRect.right - rect.right + Math.abs(container.scrollLeft)
          : rect.left - containerRect.left + container.scrollLeft
      }

      // Build span data once, tracking the furthest-right extent of any
      // rendered text along the way.
      interface SpanPos { cpStart: number; cpEnd: number; rects: DOMRect[] }
      const spanPositions: SpanPos[] = []
      let maxContentRight = 0
      for (const span of allSpans) {
        if (span.style.display === 'none' || !span.textContent) continue
        const cpStart = parseInt(span.dataset.cpoffset!, 10)
        const cpEnd = cpStart + [...span.textContent].length
        const rects: DOMRect[] = []
        const clientRects = span.getClientRects()
        for (let i = 0; i < clientRects.length; i++) {
          const r = clientRects[i]
          if (r.height > 0 && r.width > 0) {
            rects.push(r)
            maxContentRight = Math.max(maxContentRight, rtl ? containerRect.right - r.left : r.right - containerRect.left)
          }
        }
        if (rects.length > 0) spanPositions.push({ cpStart, cpEnd, rects })
      }

      // The margin column sits flush against the widest rendered line
      // rather than at a fixed distance from the pane's edge — ragged-
      // right content (short verse lines, etc.) shouldn't leave a dead
      // gap before the brackets start. One value for the whole document
      // (not recomputed per line), floored so it doesn't hug the gutter
      // on a near-empty document, and capped at marginCeilingPx so it
      // never exceeds what wide, wrapped-to-fill prose already gets today.
      const CONTENT_GAP = 24
      const MIN_MARGIN_LEFT = 150
      const marginLeftPx = maxContentRight > 0
        ? Math.min(marginCeilingPx, Math.max(MIN_MARGIN_LEFT, maxContentRight + CONTENT_GAP))
        : marginCeilingPx

      // Build one entry per (selection, coding) and measure each entry's
      // visual bounds from the already-collected spanPositions. Each coding
      // gets its own bar — so a selection with three codes draws three
      // brackets, each in its own column and color.
      interface Entry {
        top: number
        bottom: number
        color: string
        codeName: string
        // Selection metadata carried through so label hover / click /
        // right-click can reference the originating selection + coding.
        selStartCp: number
        selEndCp: number
        selectionGuid: string
        codingGuid: string
        codeGuid: string
      }
      const entries: Entry[] = []

      for (const sel of selections) {
        if (sel.codings.length === 0) continue

        let minTop = Infinity
        let maxBottom = -Infinity
        for (const sp of spanPositions) {
          if (sp.cpStart >= sel.endPosition || sp.cpEnd <= sel.startPosition) continue
          for (const r of sp.rects) {
            minTop = Math.min(minTop, r.top - containerRect.top + container.scrollTop)
            maxBottom = Math.max(maxBottom, r.bottom - containerRect.top + container.scrollTop)
          }
        }
        if (minTop === Infinity) continue

        for (const coding of sel.codings) {
          const code = codeMap.get(coding.codeGuid)
          if (!code) continue
          entries.push({
            top: minTop,
            bottom: maxBottom,
            color: code.color || '#888',
            codeName: code.name,
            selStartCp: sel.startPosition,
            selEndCp: sel.endPosition,
            selectionGuid: sel.guid,
            codingGuid: coding.guid,
            codeGuid: code.guid
          })
        }
      }

      // Delegate placement (clusters, columns, cap extension, labels) to
      // the shared bracketLayout helper so this viewer and the PDF viewer
      // render brackets identically.
      const placed = layoutBrackets(entries)

      // --- Memo + quote icon groups ----------------------------------
      // Measure the visual top/bottom Y of an arbitrary codepoint range
      // by creating a precise DOM Range over the target chars. Using the
      // pre-computed span rects here would be wrong for memos / quotes:
      // a single [data-cpoffset] span can wrap across multiple lines
      // (atoms aren't split at memo/quote boundaries), so including the
      // whole span's rects drags `minT` up to a line above where the
      // target range actually starts — the quote icon then renders
      // above the quoted text.
      const measureRange = (
        startCp: number,
        endCp: number
      ): { top: number; bottom: number } | null => {
        let minT = Infinity
        let maxB = -Infinity
        for (const span of allSpans) {
          if (!span.textContent) continue
          const spanCpStart = parseInt(span.dataset.cpoffset!, 10)
          if (isNaN(spanCpStart)) continue
          const spanChars = [...span.textContent]
          const spanCpEnd = spanCpStart + spanChars.length
          if (spanCpEnd <= startCp || spanCpStart >= endCp) continue

          // Walk the text nodes inside this span; build a precise sub-
          // range for the portion overlapping [startCp, endCp].
          const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT)
          let cursor = spanCpStart
          let tn: Node | null
          while ((tn = walker.nextNode()) !== null) {
            const text = tn.textContent || ''
            const chars = [...text]
            const nodeCpEnd = cursor + chars.length
            if (nodeCpEnd <= startCp || cursor >= endCp) {
              cursor = nodeCpEnd
              continue
            }
            const overlapStart = Math.max(startCp, cursor) - cursor
            const overlapEnd = Math.min(endCp, nodeCpEnd) - cursor
            if (overlapStart >= overlapEnd) {
              cursor = nodeCpEnd
              continue
            }
            // Convert codepoint offsets → UTF-16 char offsets.
            let charStart = 0
            for (let i = 0; i < overlapStart; i++) charStart += chars[i].length
            let charEnd = charStart
            for (let i = overlapStart; i < overlapEnd; i++) charEnd += chars[i].length
            try {
              const range = document.createRange()
              range.setStart(tn, charStart)
              range.setEnd(tn, charEnd)
              const rects = range.getClientRects()
              for (let i = 0; i < rects.length; i++) {
                const r = rects[i]
                if (r.width <= 0 || r.height <= 0) continue
                minT = Math.min(minT, r.top - containerRect.top + container.scrollTop)
                maxB = Math.max(maxB, r.bottom - containerRect.top + container.scrollTop)
              }
            } catch { /* ignore cross-node ranges */ }
            cursor = nodeCpEnd
          }
        }
        return minT === Infinity ? null : { top: minT, bottom: maxB }
      }

      const items = buildIconItems(contentMemos, quotesProp, ({ startPosition, endPosition }) => {
        if (startPosition === undefined) return null
        return measureRange(startPosition, endPosition ?? startPosition + 1)
      })
      const baseGroups = layoutIcons(items)

      // How much horizontal room a label starting at bracket-layout offset
      // `labelLeft` actually has before the pane's measured right edge.
      // Never less than MARGIN_LABEL_W, so deeply nested bracket columns
      // don't regress below today's minimum. The margin column's own
      // reserved width (marginW, above) is untouched by this — only the
      // label's own CSS max-width grows, painting into otherwise-unused
      // space via the overlay's overflow: visible.
      // A label on the same row as memo or quote icons stops short of
      // them, so they stay on screen (see iconRoomAt).
      const labelMaxWidthFor = (labelLeft: number, labelTop: number): number =>
        Math.max(MARGIN_LABEL_W, containerRect.width - (marginLeftPx + labelLeft) - LABEL_EDGE_PAD - iconRoomAt(baseGroups, labelTop, LABEL_H))

      // Render. Caps and bars are drawn imperatively into the overlay.
      // Labels are collected into React state (see setBracketLabels below).
      const labels: BracketLabel[] = []
      for (const p of placed) {
        const top = p.top + 2
        const height = Math.max(4, p.bottom - p.top - 4)
        const columnOriginX = marginLeftPx + 4
        const barLeft = columnOriginX + p.column * COL_W
        const topCap = capGeometry(p.column, p.topCapTargetCol, columnOriginX)
        const botCap = capGeometry(p.column, p.bottomCapTargetCol, columnOriginX)

        for (const pieceStyle of bracketPieces(barLeft, top, height, topCap, botCap, p.color)) {
          const piece = document.createElement('div')
          Object.assign(piece.style, pieceStyle)
          overlay.appendChild(piece)
        }

        // Labels are rendered via React (see bracketLabels state) so their
        // event listeners survive every overlay rebuild.
        labels.push({
          key: `${p.selectionGuid}:${p.codingGuid}`,
          left: marginLeftPx + p.labelLeft,
          top: p.labelTop,
          color: p.color,
          codeName: p.codeName,
          selStartCp: p.selStartCp,
          selEndCp: p.selEndCp,
          selectionGuid: p.selectionGuid,
          codingGuid: p.codingGuid,
          codeGuid: p.codeGuid,
          maxWidth: labelMaxWidthFor(p.labelLeft, p.labelTop)
        })
      }
      setBracketLabels((prev) => sameContent(prev, labels))


      // Pack each icon as close as possible to any overlapping code-name
      // label, matching the RichMarginColumn behaviour. Coordinates are
      // container-absolute (same origin as the bracket labels below).
      const columnOriginX = marginLeftPx + 4
      const baseLeftFor = (iconTop: number): number => {
        let x = marginLeftPx
        const iconBot = iconTop + LABEL_H
        for (const p of placed) {
          const labelBot = p.labelTop + LABEL_H
          const labelOverlaps = p.labelTop < iconBot && labelBot > iconTop
          if (labelOverlaps) {
            const rendered = Math.min(labelMaxWidthFor(p.labelLeft, p.labelTop), measureLabelWidth(p.codeName))
            x = Math.max(x, marginLeftPx + p.labelLeft + rendered + LABEL_TO_ICON_GAP)
            continue
          }
          // Bar-only overlap (label is stacked on a different row): sit
          // just right of the bracket column.
          const barTop = p.top + 2
          const barBot = Math.max(barTop + 2, p.bottom - 2)
          if (barTop < iconBot && barBot > iconTop) {
            x = Math.max(x, columnOriginX + (p.column + 1) * COL_W + LABEL_GAP)
          }
        }
        return x
      }
      const packedGroups: IconGroup[] = baseGroups.map((g) => {
        let left = baseLeftFor(g.top)
        if (g.type === 'memo') {
          const matchingQuote = baseGroups.find(
            (q) => q.type === 'quote' && Math.abs(q.top - g.top) < LINE_GROUP_TOLERANCE
          )
          if (matchingQuote) left += ICON_COL_W
        }
        return { ...g, leftX: left }
      })
      setIconGroups((prev) => sameContent(prev, packedGroups))
    })
    return () => cancelAnimationFrame(rafId)
  })

  // ── Editing (notes) ───────────────────────────────────────────────
  // The browser is never allowed to change the text DOM itself. Each
  // beforeinput is turned into a codepoint edit, handed up through
  // onTextEdit (which shifts codes, quotes and memos with it), and the
  // caret is put back once the view has re-rendered from the new text.
  // IME composition is the exception — it can't be cancelled — so the
  // composed text is applied on compositionend and the lines remounted
  // (editEpoch) so React doesn't reconcile against DOM it didn't write.
  const pendingCaretRef = useRef<{ start: number; end: number } | null>(null)
  const prevTextRef = useRef(text)
  const composingRef = useRef<{ start: number; end: number } | null>(null)
  const [editEpoch, setEditEpoch] = useState(0)
  /** Lines showing their Markdown syntax: the ones holding the caret. */
  const [revealLines, setRevealLines] = useState<{ from: number; to: number } | null>(null)

  /** Codepoint at a DOM boundary in the editor. A boundary between line
   *  rows (e.g. Select All's ends sit on the editor itself) resolves to
   *  the first text span after it. */
  const boundaryCp = useCallback((node: Node, offset: number): number | null => {
    const container = containerRef.current
    const editor = editorRef.current
    if (!container || !editor) return null
    if (node.nodeType === Node.TEXT_NODE || (node as Element).closest?.('[data-cpoffset]')) {
      return resolveCpInContainer(container, node, offset)
    }
    const point = document.createRange()
    point.setStart(node, offset)
    for (const el of editor.querySelectorAll<HTMLElement>('[data-cpoffset]')) {
      if (point.comparePoint(el, 0) >= 0) return parseInt(el.dataset.cpoffset!, 10)
    }
    return [...text].length
  }, [text])

  const cpsFromRange = useCallback((r: { startContainer: Node; startOffset: number; endContainer: Node; endOffset: number }) => {
    const a = boundaryCp(r.startContainer, r.startOffset)
    const b = boundaryCp(r.endContainer, r.endOffset)
    if (a === null || b === null) return null
    return { start: Math.min(a, b), end: Math.max(a, b) }
  }, [boundaryCp])

  const selectionCps = useCallback(() => {
    const sel = window.getSelection()
    if (!sel || sel.rangeCount === 0 || !editorRef.current?.contains(sel.anchorNode)) return null
    return cpsFromRange(sel.getRangeAt(0))
  }, [cpsFromRange])

  /** Replace [start, end) with `insert`. The caret lands after the
   *  insertion unless `select` says what to select instead. */
  const applyEdit = useCallback((start: number, end: number, insert: string, select?: { start: number; end: number }) => {
    if (!onTextEdit) return
    const cps = [...text]
    const after = start + [...insert].length
    pendingCaretRef.current = select ?? { start: after, end: after }
    onTextEdit(cps.slice(0, start).join('') + insert + cps.slice(end).join(''))
    onSelectionCleared?.()
  }, [text, onTextEdit, onSelectionCleared])

  /** DOM position of codepoint `cp` inside the editor. */
  const domPointAtCp = useCallback((cp: number): { node: Node; offset: number } | null => {
    const editor = editorRef.current
    if (!editor) return null
    let fallback: { node: Node; offset: number } | null = null
    for (const el of editor.querySelectorAll<HTMLElement>('[data-cpoffset]')) {
      const start = parseInt(el.dataset.cpoffset!, 10)
      const elText = el.textContent || ''
      const elCps = [...elText]
      const end = start + elCps.length
      const textNode = el.firstChild && el.firstChild.nodeType === Node.TEXT_NODE ? el.firstChild : null
      if (cp >= start && cp < end && textNode) {
        return { node: textNode, offset: elCps.slice(0, cp - start).join('').length }
      }
      // The empty trailing line.
      if (elCps.length === 0 && cp === start) return { node: el, offset: 0 }
      if (cp === end && textNode) fallback = { node: textNode, offset: elText.length }
    }
    return fallback
  }, [])

  const placeSelection = useCallback((start: number, end: number = start) => {
    const a = domPointAtCp(start)
    const b = end === start ? a : domPointAtCp(end)
    const sel = window.getSelection()
    if (!a || !b || !sel) return
    try {
      sel.setBaseAndExtent(a.node, a.offset, b.node, b.offset)
    } catch {
      // A stale point — leave the caret where the browser put it.
    }
  }, [domPointAtCp])

  // Restore the caret after the text changes: where our own edit left it,
  // or — for an outside change such as undo — at the end of what changed.
  useLayoutEffect(() => {
    const prev = prevTextRef.current
    prevTextRef.current = text
    if (!editable) return
    let target = pendingCaretRef.current
    pendingCaretRef.current = null
    if (target === null) {
      if (prev === text || !editorRef.current || document.activeElement !== editorRef.current) return
      const edit = computeTextEdit(prev, text)
      if (!edit) return
      target = { start: edit.newEnd, end: edit.newEnd }
    }
    placeSelection(target.start, target.end)
  }, [text, editEpoch, editable, placeSelection])

  useEffect(() => {
    if (!editable || !autoFocus || !editorRef.current) return
    editorRef.current.focus()
    placeSelection([...text].length)
    // Only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const editor = editorRef.current
    if (!editable || !editor) return
    const toggleMark = (mark: '**' | '*') => {
      const sel = selectionCps()
      if (!sel) return
      const edit = toggleMarkEdit(text, sel.start, sel.end, mark)
      applyEdit(edit.start, edit.end, edit.insert, { start: edit.selStart, end: edit.selEnd })
    }
    // Cmd+B / Cmd+I are handled here rather than as the browser's
    // formatBold/formatItalic: Cmd+I is also the menu's Import Document,
    // which only stands down when the keydown is consumed.
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return
      const key = e.key.toLowerCase()
      if (key !== 'b' && key !== 'i') return
      e.preventDefault()
      e.stopPropagation()
      toggleMark(key === 'b' ? '**' : '*')
    }
    const onBeforeInput = (e: InputEvent) => {
      // Composition can't be cancelled; it's applied on compositionend.
      if (e.inputType === 'insertCompositionText' || e.inputType === 'deleteCompositionText' || e.inputType === 'insertFromComposition') return
      e.preventDefault()
      if (composingRef.current) return
      const sel = selectionCps()
      const target = e.getTargetRanges()[0]
      const range = (target && cpsFromRange(target)) || sel
      if (!range) return
      const t = e.inputType
      if (t === 'insertParagraph' || t === 'insertLineBreak') {
        // In a note, Enter on a list item continues the list (Shift+Enter
        // is a plain line break).
        const list = sourceType === 'note' && t === 'insertParagraph' ? continueListEdit(text, range.start, range.end) : null
        if (list) applyEdit(list.start, list.end, list.insert)
        else applyEdit(range.start, range.end, '\n')
      } else if (t === 'formatBold' || t === 'formatItalic') {
        toggleMark(t === 'formatBold' ? '**' : '*')
      } else if (t.startsWith('insert') && t !== 'insertFromDrop') {
        const insert = (e.data ?? e.dataTransfer?.getData('text/plain') ?? '').replace(/\r\n?/g, '\n')
        applyEdit(range.start, range.end, insert)
      } else if (t.startsWith('delete') && t !== 'deleteByDrag') {
        let { start, end } = range
        // No target range from the browser, or one that resolves empty
        // (across a line break the browser's range runs from just after
        // the previous line's "\n" to the start of this line — the same
        // codepoint): delete one codepoint.
        if (start === end) {
          if (t.endsWith('Backward')) start = Math.max(0, start - 1)
          else end = Math.min([...text].length, end + 1)
        }
        if (start !== end) applyEdit(start, end, '')
      }
    }
    const onCompositionStart = () => {
      composingRef.current = selectionCps() ?? { start: 0, end: 0 }
    }
    const onCompositionEnd = (e: CompositionEvent) => {
      let range = composingRef.current
      composingRef.current = null
      const data = e.data ?? ''
      if (!range) {
        // macOS's inline predictions (the grey word completion) end a
        // composition that never started, usually with nothing in it.
        // Nothing changed then: remounting the lines would only drop the
        // caret to the start of the note.
        if (!data) return
        // Text did go in, just before the caret.
        const at = selectionCps()
        if (!at) return
        const start = Math.max(0, at.start - [...data].length)
        range = { start, end: start }
      }
      setEditEpoch((n) => n + 1)
      // applyEdit puts the caret back after the composed text once the
      // lines have remounted — even when the text is unchanged.
      applyEdit(range.start, range.end, data)
    }
    editor.addEventListener('keydown', onKeyDown)
    editor.addEventListener('beforeinput', onBeforeInput)
    editor.addEventListener('compositionstart', onCompositionStart)
    editor.addEventListener('compositionend', onCompositionEnd)
    return () => {
      editor.removeEventListener('keydown', onKeyDown)
      editor.removeEventListener('beforeinput', onBeforeInput)
      editor.removeEventListener('compositionstart', onCompositionStart)
      editor.removeEventListener('compositionend', onCompositionEnd)
    }
  }, [editable, text, sourceType, selectionCps, cpsFromRange, applyEdit])

  // Track the caret's lines so their Markdown syntax shows while editing.
  useEffect(() => {
    if (!editable) return
    const onSelectionChange = () => {
      if (composingRef.current) return
      const range = selectionCps()
      if (!range) {
        setRevealLines((prev) => (prev === null ? prev : null))
        return
      }
      const from = lineAtCp(lineStarts, range.start)
      const to = lineAtCp(lineStarts, range.end)
      setRevealLines((prev) => (prev && prev.from === from && prev.to === to ? prev : { from, to }))
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => document.removeEventListener('selectionchange', onSelectionChange)
  }, [editable, lineStarts, selectionCps])

  // ── Blocks (long documents) ───────────────────────────────────────
  // Notes are short and must keep every line in the DOM for the caret.
  const blocked = !editable && lines.length >= BLOCK_MIN_LINES
  const blockCount = blocked ? Math.ceil(lines.length / BLOCK_LINES) : 0
  const [builtBlocks, setBuiltBlocks] = useState<Set<number>>(() => new Set([0, 1]))
  const [textWidth, setTextWidth] = useState(800)
  useEffect(() => {
    const el = containerRef.current
    if (!el || !blocked) return
    const ro = new ResizeObserver(() => setTextWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [blocked])

  // Blocks that must exist regardless of scroll position: the ones
  // holding a range something is about to find in the DOM (a scroll
  // target, a clicked label, the playing line).
  const forcedBlocks = useMemo(() => {
    const out = new Set<number>()
    if (!blocked) return out
    const add = (r: { startCp: number; endCp: number } | null | undefined) => {
      if (!r) return
      const first = Math.floor(lineAtCp(lineStarts, r.startCp) / BLOCK_LINES)
      const last = Math.floor(lineAtCp(lineStarts, Math.max(r.startCp, r.endCp - 1)) / BLOCK_LINES)
      for (let b = first; b <= last; b++) out.add(b)
    }
    add(externalHighlightRange)
    add(lockedRange)
    if (caret) add({ startCp: Math.min(caret.anchor, caret.focus), endCp: Math.max(caret.anchor, caret.focus) + 1 })
    add(playbackHighlightRange)
    if (activeTimestampLine != null) out.add(Math.floor(activeTimestampLine / BLOCK_LINES))
    return out
  }, [blocked, lineStarts, externalHighlightRange, lockedRange, playbackHighlightRange, activeTimestampLine, caret])

  const shownBlocks = useMemo(() => {
    const out = new Set(builtBlocks)
    for (const b of forcedBlocks) out.add(b)
    return out
  }, [builtBlocks, forcedBlocks])

  // Keep forced blocks once they've been built.
  useEffect(() => {
    if ([...forcedBlocks].some((b) => !builtBlocks.has(b))) {
      setBuiltBlocks((prev) => new Set([...prev, ...forcedBlocks]))
    }
  }, [forcedBlocks, builtBlocks])

  // Placeholder height for an unbuilt block, from each line's length and
  // roughly how many characters fit on a row.
  const blockHeights = useMemo(() => {
    if (!blocked) return []
    const charsPerRow = Math.max(20, Math.floor((textWidth - lineNumberGutterWidth - marginW - 60) / 7.5))
    const heights: number[] = []
    for (let b = 0; b < blockCount; b++) {
      let rows = 0
      const end = Math.min(lines.length, (b + 1) * BLOCK_LINES)
      for (let i = b * BLOCK_LINES; i < end; i++) {
        const ls = lines[i].spans
        const chars = ls.length ? ls[ls.length - 1].lineCharEnd - ls[0].lineCharStart : 0
        rows += Math.max(1, Math.ceil(chars / charsPerRow))
      }
      heights.push(rows * LINE_PX)
    }
    return heights
  }, [blocked, blockCount, lines, textWidth, lineNumberGutterWidth, marginW])

  // Build placeholders as they come within BLOCK_PRELOAD of the visible
  // part of the scrolling pane.
  useEffect(() => {
    const container = containerRef.current
    if (!container || !blocked) return
    let root: HTMLElement | null = container.parentElement
    while (root && !/(auto|scroll)/.test(getComputedStyle(root).overflowY)) root = root.parentElement
    const io = new IntersectionObserver((entries) => {
      const reached = entries.filter((e) => e.isIntersecting).map((e) => Number((e.target as HTMLElement).dataset.textBlock))
      if (reached.length > 0) setBuiltBlocks((prev) => new Set([...prev, ...reached]))
    }, { root, rootMargin: BLOCK_PRELOAD })
    for (const el of container.querySelectorAll('[data-text-placeholder]')) io.observe(el)
    return () => io.disconnect()
  }, [blocked, shownBlocks, blockCount])

  const renderLines = (renderLine: (line: { spans: LineSpan[] }, lineIdx: number) => React.ReactNode): React.ReactNode => {
    if (!blocked) return lines.map(renderLine)
    const out: React.ReactNode[] = []
    for (let b = 0; b < blockCount; b++) {
      if (!shownBlocks.has(b)) {
        out.push(<div key={`block-${b}`} data-text-block={b} data-text-placeholder="1" style={{ height: blockHeights[b] }} />)
        continue
      }
      const rows: React.ReactNode[] = []
      const end = Math.min(lines.length, (b + 1) * BLOCK_LINES)
      for (let i = b * BLOCK_LINES; i < end; i++) rows.push(renderLine(lines[i], i))
      out.push(<div key={`block-${b}`} data-text-block={b}>{rows}</div>)
    }
    return out
  }

  // The editable surface holds only the text lines — the overlays sit
  // outside it. Text ending in a newline (or no text at all) gets an
  // empty last line for the caret to sit on.
  const wrapEditable = (body: React.ReactNode): React.ReactNode => {
    if (!editable) return body
    const len = [...text].length
    const needsTrailingLine = text === '' || text.endsWith('\n')
    return (
      <div
        ref={editorRef}
        data-note-editor="1"
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        onKeyUp={() => {
          const range = selectionCps()
          if (!range) return
          if (range.start === range.end) onSelectionCleared?.()
          else onTextSelected(range.start, range.end, [...text].slice(range.start, range.end).join(''))
        }}
        style={{ outline: 'none', position: 'relative', minHeight: 22 * 4, paddingInlineStart: 20 }}
      >
        {body}
        {needsTrailingLine && (
          <div key={`${editEpoch}-end`} style={{ ...TRANSCRIPT_ROW_STYLE, minHeight: 22, lineHeight: '22px' }}>
            <span data-cpoffset={len} className="user-text" style={{ flex: 1, whiteSpace: 'pre-wrap' }}><br /></span>
          </div>
        )}
        {text === '' && placeholder && (
          <div
            contentEditable={false}
            style={{ position: 'absolute', top: 0, insetInlineStart: 20, lineHeight: '22px', color: 'var(--text-muted)', pointerEvents: 'none', userSelect: 'none' }}
          >
            {placeholder}
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className="text-document"
      onMouseUp={handleMouseUp}
      onMouseDown={() => { if (lockedRange) setLockedRange(null) }}
      // Read-only text takes the focus, for its keyboard caret.
      {...(editable ? {} : {
        tabIndex: 0,
        'aria-describedby': hintId,
        onKeyDown: handleCaretKey,
        // A menu opened from the keyboard (Shift+F10) lands on the view
        // itself: pass it to the text at the caret, where right-clicks are
        // handled, and open it there.
        onContextMenu: (e: React.MouseEvent) => {
          if (e.target !== e.currentTarget || !containerRef.current) return
          const point = domPointAt(containerRef.current, caretRef.current?.focus ?? 0)
          const holder = point && (point.node.nodeType === Node.TEXT_NODE ? point.node.parentElement : (point.node as HTMLElement))
          const span = holder?.closest<HTMLElement>('[data-cpoffset]')
          if (!span) return
          e.preventDefault()
          e.stopPropagation()
          const r = span.getBoundingClientRect()
          span.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: r.left + 4, clientY: r.bottom }))
        },
        onFocus: (e: React.FocusEvent) => { if (e.target === e.currentTarget) setTextFocused(true) },
        onBlur: (e: React.FocusEvent) => { if (e.target === e.currentTarget) setTextFocused(false) }
      })}
      style={{
        fontFamily: 'var(--font-doc)',
        fontSize: 14,
        paddingTop: 4,
        cursor: 'text',
        position: 'relative',
        // Both: the Mac's WebKit reads only the prefixed one, and the
        // app's body turns it off (global.css).
        WebkitUserSelect: 'text',
        userSelect: 'text'
      }}
    >
      {!editable && (
        <div data-coding-overlay="1" style={{ userSelect: 'none', WebkitUserSelect: 'none' }}>
          {/* What the keyboard does here, and what it just did, for a
              screen reader (not shown). */}
          <span id={hintId} style={VISUALLY_HIDDEN}>{t('viewer.keyboardHint')}</span>
          <span aria-live="polite" style={VISUALLY_HIDDEN}>{announcement}</span>
          {caretBox && (
            <div
              aria-hidden="true"
              className="text-caret"
              style={{ position: 'absolute', left: caretBox.left, top: caretBox.top, height: caretBox.height, width: 2, background: 'var(--text-primary)', pointerEvents: 'none', zIndex: 2 }}
            />
          )}
        </div>
      )}
      {/* Bracket overlay — positioned by DOM measurement, independent of line wrapping */}
      <div ref={bracketOverlayRef} data-coding-overlay="1" data-bracket-overlay="1" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none', userSelect: 'none', WebkitUserSelect: 'none', zIndex: 1 }} />
      {/* Label overlay — React-rendered so mouseenter/click handlers
          persist across overlay rebuilds. Labels live in their own layer
          so the imperative bracket-shapes layer can be freely cleared.
          data-coding-overlay marks it (and the bracket / icon layers) as
          decoration: these carry real text (a coding's code name), so any
          consumer that converts a DOM selection into a text offset must
          skip them, or the label text inflates the offset. user-select:none
          stops the text drag from ever grabbing the label in the first
          place (the visible cause: selecting an answer also highlighted
          its code name). */}
      <div data-coding-overlay="1" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none', userSelect: 'none', WebkitUserSelect: 'none', zIndex: 1 }}>
        {bracketLabels.map((lb) => {
          const range = { startCp: lb.selStartCp, endCp: lb.selEndCp }
          return (
            <CodeLabel
              key={lb.key}
              left={lb.left}
              top={lb.top}
              color={lb.color}
              maxWidth={lb.maxWidth}
              text={lb.codeName}
              ai={aiCodings.has(lb.codingGuid)}
              onMouseEnter={() => setHoveredRange(range)}
              onMouseLeave={() => { if (!lockedRange) setHoveredRange(null) }}
              onClick={() => {
                if (lockedRange && lockedRange.startCp === range.startCp && lockedRange.endCp === range.endCp) {
                  setLockedRange(null)
                } else {
                  setLockedRange(range)
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onCodingRightClick(e, {
                  existingCodings: [{
                    selectionGuid: lb.selectionGuid,
                    codingGuid: lb.codingGuid,
                    codeGuid: lb.codeGuid,
                    startCp: lb.selStartCp,
                    endCp: lb.selEndCp
                  }]
                })
              }}
            />
          )
        })}
      </div>
      {/* Memo + quote icon overlay — shared with the PDF viewer via
          MemoQuoteIcons. Anchored to the far right of the container; the
          per-line reserved space in the text flow leaves a 36-px column
          that these icons occupy. */}
      {/* Icon overlay spans the full container so each icon's `leftX`
          (set by the layout pass above in container-absolute coords)
          places it directly. */}
      <div data-coding-overlay="1" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none', userSelect: 'none', WebkitUserSelect: 'none', zIndex: 2 }}>
        <MemoQuoteIcons
          groups={iconGroups}
          findMemo={(guid) => useMemoStore.getState().findMemo(guid)}
          onMemoClick={onMemoClick}
          onMemoPopup={(e, memos) => setMemoPopup({ items: memos, x: e.clientX, y: e.clientY })}
          onMemoContextMenu={(e, memos) => {
            onCodingRightClick(e, {
              existingCodings: [],
              overlappingMemos: memos.map((m) => ({
                guid: m.guid,
                title: m.title || t('memos.untitled'),
                startCp: m.startPosition ?? 0,
                endCp: m.endPosition ?? m.startPosition ?? 0
              }))
            })
          }}
          onHoverRange={setHoveredRange}
          onLockRange={setLockedRange}
          lockedRange={lockedRange}
          onQuoteClick={(e, qs, showDelete) => {
            const items = qs.map((q) => ({
              guid: q.guid,
              type: 'content' as const,
              title: t('viewer.quote'),
              content: '',
              createdDateTime: '',
              startPosition: q.startCp,
              endPosition: q.endCp
            }))
            if (qs.length === 1) setLockedRange({ startCp: qs[0].startCp, endCp: qs[0].endCp })
            setMemoPopup({ items, x: e.clientX, y: e.clientY, isQuote: true, showDelete })
          }}
        />
      </div>
      {wrapEditable(renderLines((line, lineIdx) => {
        const fmtLine = formatAnnotations?.[lineIdx]
        // While the caret is on a line its Markdown syntax shows (muted)
        // instead of collapsing, so it can be edited.
        const revealSyntax = !!revealLines && lineIdx >= revealLines.from && lineIdx <= revealLines.to
        const rawBlockClass = fmtLine?.blockClass || ''
        const fmtBlockClass = revealSyntax && rawBlockClass === 'md-table-separator' ? '' : rawBlockClass

        // Check if this line overlaps with the playback highlight range
        const lineSpans = line.spans
        const lineCpS = lineSpans.length > 0 ? lineSpans[0].cpStart : 0
        const lineCpE = lineSpans.length > 0 ? lineSpans[lineSpans.length - 1].cpEnd : 0
        const isPlaybackLine = playbackHighlightRange
          ? lineCpS < playbackHighlightRange.endCp && lineCpE > playbackHighlightRange.startCp
          : false

        return (
          <div
            key={`${editEpoch}-${lineIdx}`}
            style={{
              ...TRANSCRIPT_ROW_STYLE,
              // Fixed-pixel line-box so the smaller gutter span
              // inherits the same line-box height as the body. Without
              // this the gutter's line-height computes as a multiple
              // of its own 10px font, leaving the gutter label floating
              // above the body's baseline. Identical values to the
              // video transcript viewer's LINE_HEIGHT (22px) so all
              // text-row layouts share one source of truth.
              minHeight: 22,
              lineHeight: '22px',
              background: isPlaybackLine ? 'var(--selection-bg)' : undefined,
              borderRadius: isPlaybackLine ? 2 : undefined
            }}
          >
            {/* Line number or timestamp. Same TranscriptGutter that the
                video transcript uses, so widths, padding, and the active-
                playback treatment stay in sync across all three viewers.
                Hidden entirely for SurveyViewer (hideLineNumbers). */}
            {hideLineNumbers ? null : lineTimestamps ? (() => {
              const ts = lineTimestamps.get(lineIdx)
              const isActive = activeTimestampLine === lineIdx
              return (
                <TranscriptGutter
                  text={ts ? ts.text : ''}
                  active={isActive}
                  invisible={!ts}
                  onClick={ts && onTimestampClick ? () => onTimestampClick(ts.seconds) : undefined}
                  title={ts ? t('viewer.jumpTo', { time: ts.text }) : undefined}
                />
              )
            })() : (
              <TranscriptGutter text={String(lineIdx + 1)} width={lineNumberGutterWidth} />
            )}
            {/* Line content */}
            <span
              className={fmtBlockClass ? `user-text ${fmtBlockClass}` : 'user-text'}
              style={{
                flex: 1,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word'
              }}
              onContextMenu={(e) => {
                // If right-clicking on unhighlighted area with a text selection
                const sel = window.getSelection()
                if (sel && !sel.isCollapsed) {
                  handleContextMenu(e, {
                    charStart: 0, charEnd: 0,
                    cpStart: 0, cpEnd: 0,
                    activeCodes: [],
                    lineCharStart: 0, lineCharEnd: 0, lineCpStart: 0
                  } as any)
                }
              }}
            >
              {(() => {
                // Build precise atoms (sub-split at memo boundaries) for all spans.
                let atoms: SpanAtom[] = []
                const coded = (si: number) => (line.spans[si]?.activeCodes.length ?? 0) > 0
                for (let si = 0; si < line.spans.length; si++) {
                  atoms.push(...buildSpanAtoms(line.spans[si], `${lineIdx}-${si}`, { before: coded(si - 1), after: coded(si + 1) }))
                }
                if (atoms.length === 0) return null

                // Hide atoms that overlap with hidden ranges (e.g. timestamp prefixes).
                // For atoms fully inside a hidden range: remove entirely.
                // For atoms partially overlapping: trim the displayed text.
                if (hiddenRanges && hiddenRanges.length > 0) {
                  const filtered: SpanAtom[] = []
                  for (const a of atoms) {
                    const hr = hiddenRanges.find((r) => r.cpStart < a.cpEnd && r.cpEnd > a.cpStart)
                    if (!hr) { filtered.push(a); continue }
                    // Fully hidden
                    if (a.cpStart >= hr.cpStart && a.cpEnd <= hr.cpEnd) continue
                    // Partial overlap: the hidden range covers the start of this atom
                    if (hr.cpEnd > a.cpStart && hr.cpEnd < a.cpEnd) {
                      // Trim the beginning — render only the portion after the hidden range
                      const trimCps = hr.cpEnd - a.cpStart
                      const origText = (a.node as any)?.props?.children
                      if (typeof origText === 'string') {
                        const trimmedText = [...origText].slice(trimCps).join('')
                        filtered.push({
                          cpStart: hr.cpEnd,
                          cpEnd: a.cpEnd,
                          node: <span key={(a.node as any)?.key + '-t'} data-cpoffset={hr.cpEnd} style={(a.node as any)?.props?.style}>{trimmedText}</span>
                        })
                      } else {
                        filtered.push(a) // can't trim, keep as-is
                      }
                    } else {
                      filtered.push(a) // other partial overlaps — keep
                    }
                  }
                  atoms = filtered
                  // A transcript line that consists only of a hidden timestamp
                  // prefix (e.g. "[00:00:00] " with nothing after) leaves the
                  // atoms list empty. Bail out before atoms[0] below crashes.
                  if (atoms.length === 0) return null
                }

                // Apply format-specific inline styles — sub-split atoms at range boundaries
                const fmtInline = fmtLine?.inline
                if (fmtInline && fmtInline.length > 0) {
                  // Collect all boundary codepoints from format ranges
                  const fmtBreaks = new Set<number>()
                  for (const r of fmtInline) {
                    fmtBreaks.add(r.cpStart)
                    fmtBreaks.add(r.cpEnd)
                  }

                  // Sub-split atoms at format boundaries
                  const splitAtoms: typeof atoms = []
                  for (const atom of atoms) {
                    // Collect breaks that fall inside this atom
                    const innerBreaks = [...fmtBreaks].filter(
                      (bp) => bp > atom.cpStart && bp < atom.cpEnd
                    ).sort((a, b) => a - b)

                    if (innerBreaks.length === 0) {
                      splitAtoms.push(atom)
                    } else {
                      // Split the atom's text at these breakpoints
                      const origNode = atom.node as React.ReactElement
                      const origText = origNode?.props?.children as string || ''
                      const origCps = [...origText]
                      const allBounds = [atom.cpStart, ...innerBreaks, atom.cpEnd]

                      for (let bi = 0; bi < allBounds.length - 1; bi++) {
                        const subCpStart = allBounds[bi]
                        const subCpEnd = allBounds[bi + 1]
                        const localStart = subCpStart - atom.cpStart
                        const localEnd = subCpEnd - atom.cpStart
                        const subText = origCps.slice(localStart, localEnd).join('')
                        if (subText.length === 0) continue

                        const subNode = React.cloneElement(origNode, {
                          key: `${origNode.key}-sub${bi}`,
                          'data-cpoffset': subCpStart,
                          children: subText
                        })
                        splitAtoms.push({ cpStart: subCpStart, cpEnd: subCpEnd, node: subNode })
                      }
                    }
                  }

                  // Apply styles to sub-atoms
                  for (const atom of splitAtoms) {
                    const overlapping = fmtInline.filter(
                      (r) => r.cpStart <= atom.cpStart && r.cpEnd >= atom.cpEnd
                    )
                    if (overlapping.length > 0) {
                      const isSyntax = overlapping.some((r) => r.hidden)
                      const isHidden = isSyntax && !revealSyntax
                      const extraStyle: React.CSSProperties = isHidden
                        ? { display: 'inline-block', width: 0, overflow: 'hidden', fontSize: 0, lineHeight: 0 }
                        : isSyntax ? { color: 'var(--text-muted)' } : {}
                      if (!isHidden) {
                        for (const r of overlapping) {
                          if (!r.hidden) Object.assign(extraStyle, r.style)
                        }
                      }
                      const origNode = atom.node as React.ReactElement
                      if (origNode?.props) {
                        atom.node = React.cloneElement(origNode, {
                          style: { ...origNode.props.style, ...extraStyle }
                        })
                      }
                    }
                  }

                  // Replace atoms with sub-split versions
                  atoms.length = 0
                  atoms.push(...splitAtoms)
                }

                const lineCpStart = atoms[0].cpStart
                const lineCpEnd = atoms[atoms.length - 1].cpEnd

                // Wrap memo ranges in continuous spans with wave background.
                const lineMemoRanges = memoRanges.filter(
                  (mr) => mr.startCp < lineCpEnd && mr.endCp > lineCpStart
                )
                if (lineMemoRanges.length === 0) {
                  return atoms.map((a) => a.node)
                }

                // Merge overlapping memo ranges
                const merged: { startCp: number; endCp: number }[] = []
                const sorted = [...lineMemoRanges].sort((a, b) => a.startCp - b.startCp)
                for (const r of sorted) {
                  const s = Math.max(r.startCp, lineCpStart)
                  const e = Math.min(r.endCp, lineCpEnd)
                  if (merged.length > 0 && s <= merged[merged.length - 1].endCp) {
                    merged[merged.length - 1].endCp = Math.max(merged[merged.length - 1].endCp, e)
                  } else {
                    merged.push({ startCp: s, endCp: e })
                  }
                }

                // Wrap atoms inside memo ranges with a single continuous wave span
                const result: React.ReactNode[] = []
                let ai = 0
                for (const mr of merged) {
                  // Atoms before this memo range
                  while (ai < atoms.length && atoms[ai].cpEnd <= mr.startCp) {
                    result.push(atoms[ai].node); ai++
                  }
                  // Atoms inside this memo range
                  const children: React.ReactNode[] = []
                  while (ai < atoms.length && atoms[ai].cpStart < mr.endCp) {
                    children.push(atoms[ai].node); ai++
                  }
                  if (children.length > 0) {
                    result.push(
                      <span
                        key={`memo-wrap-${lineIdx}-${mr.startCp}`}
                        style={{
                          paddingBottom: 5,
                          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='2.25'%3E%3Cpath d='M0 2.25 L3 0 L6 2.25 L9 0 L12 2.25' fill='none' stroke='%234a90d9' stroke-width='1'/%3E%3C/svg%3E")`,
                          backgroundSize: '12px 2.25px',
                          backgroundPosition: 'bottom left',
                          backgroundRepeat: 'repeat-x'
                        }}
                      >
                        {children}
                      </span>
                    )
                  }
                }
                while (ai < atoms.length) { result.push(atoms[ai].node); ai++ }
                return result
              })()}
            </span>
            {/* Right margin: code annotations */}
            {marginW > 0 && (
              <div
                data-margin-col="1"
                contentEditable={editable ? false : undefined}
                style={{
                  width: marginW,
                  minWidth: marginW,
                  flexShrink: 0,
                  alignSelf: 'stretch',
                  position: 'relative',
                  userSelect: 'none',
                  marginInlineStart: 8
                }}
              >
                {/* Per-line bracket/label rendering removed — overlay handles this */}
              </div>
            )}
            {/* Empty space reserved for the memo + quote icons — icons are
                drawn absolutely in an overlay so their Y positions match
                segment tops regardless of where the memo's start codepoint
                lands within wrapped text. */}
            <div
              contentEditable={editable ? false : undefined}
              style={{
                display: 'flex',
                flexShrink: 0,
                paddingInlineStart: 2,
                paddingInlineEnd: 4,
                width: 18 * 2 + 2 + 4,
                minWidth: 18 * 2 + 2 + 4
              }}
            />
          </div>
        )
      }))}

      {/* Memo/Quote picker popup */}
      {memoPopup && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 99 }} onClick={() => { setMemoPopup(null); setLockedRange(null); setHoveredRange(null) }} />
          <div
            className="context-menu"
            style={{
              position: 'fixed',
              left: memoPopup.x,
              top: memoPopup.y,
              zIndex: 100,
              minWidth: 140
            }}
          >
            {/* Browse items (left-click, or memo right-click) */}
            {!(memoPopup.isQuote && memoPopup.showDelete) && memoPopup.items.map((m) => (
              <div
                key={m.guid}
                className="context-menu-item"
                style={{ display: 'flex', alignItems: 'center' }}
                onMouseEnter={() => {
                  if (m.startPosition !== undefined && m.endPosition !== undefined && m.startPosition !== m.endPosition) {
                    setHoveredRange({ startCp: m.startPosition, endCp: m.endPosition })
                  }
                }}
                onMouseLeave={() => {
                  setHoveredRange(null)
                }}
                onClick={() => {
                  if (m.startPosition !== undefined && m.endPosition !== undefined && m.startPosition !== m.endPosition) {
                    setLockedRange({ startCp: m.startPosition, endCp: m.endPosition })
                  }
                  if (!memoPopup.isQuote) onMemoClick?.(m.guid)
                  setMemoPopup(null)
                }}
              >
                <Icon
                  icon={memoPopup.isQuote ? QUOTE_ICON : (m.startPosition === m.endPosition ? MEMO_POINT_ICON : MEMO_RANGED_ICON)}
                  style={{ marginInlineEnd: 6, fontSize: 10, color: memoPopup.isQuote ? '#d94a4a' : undefined }}
                />
                <span style={{ flex: 1 }}>{m.title || (memoPopup.isQuote ? t('viewer.quote') : t('memos.untitled'))}</span>
              </div>
            ))}
            {/* Delete options for quotes (right-click only) */}
            {memoPopup.isQuote && memoPopup.showDelete && (
              <>
                {memoPopup.items.map((m) => (
                  <div
                    key={`del-${m.guid}`}
                    className="context-menu-item"
                    style={{ color: 'var(--danger)' }}
                    onMouseEnter={() => {
                      if (m.startPosition !== undefined && m.endPosition !== undefined) {
                        setHoveredRange({ startCp: m.startPosition, endCp: m.endPosition })
                      }
                    }}
                    onMouseLeave={() => setHoveredRange(null)}
                    onClick={() => {
                      useQuoteStore.getState().removeQuote(m.guid)
                      setMemoPopup(null)
                      setLockedRange(null)
                      setHoveredRange(null)
                    }}
                  >
                    {t('viewer.deleteNamed', { name: (m.title || t('viewer.quote')).slice(0, 20) })}
                  </div>
                ))}
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
