/**
 * Code Orders' stripes, one for each row of documents: where its codes
 * fall, from its start to its end. The tool (CodeOrders.tsx) and Reports
 * both draw from this, so they're the same.
 */
import type { AnalysisInitData } from '../../models/types'
import type { AnalysisColumn } from './survey-grouping'
import { applySurveyCellScope, contentLength, truncate } from './analysis-helpers'
import { SVG_FONT_FAMILY } from '../../utils/use-theme-svg-colors'
import { escHtml } from '../../utils/pdf-export'
import { formatPercent } from '../../i18n'

/** The chart's measurements. */
export const ORDERS = { group: 80, label: 160, stripe: 600, height: 18, gap: 4, labelChars: 22, groupChars: 12 }

export interface CodeSegment {
  /** Where it's drawn along the stripe, 0..1. */
  start: number
  end: number
  /** Where it is in the document, 0..1: the same, unless the uncoded
   *  segments are left out. */
  from: number
  to: number
  color: string
  codeGuid: string
  codeName: string
}

/** Lay a survey's codable (open-ended) cells end-to-end. Returns the
 *  total codepoint length and each cell's place, so cell-relative
 *  selection offsets can be turned into a source-relative position over
 *  the codable text (not the raw CSV). */
function surveyCellLayout(data: AnalysisInitData, sourceGuid: string): { total: number; cells: Map<string, { base: number; length: number }> } {
  let total = 0
  const cells = new Map<string, { base: number; length: number }>()
  for (const c of data.surveyCodableCells?.[sourceGuid] || []) {
    const length = Array.from(c.text).length
    cells.set(c.respondentId + ' ' + c.questionId, { base: total, length })
    total += length
  }
  return { total, cells }
}

/** A coding's text span clipped to its document (or cell), or null when it
 *  has none: a PDF / image region, or a video coding made on the timeline
 *  before the transcript had timing (0–0) — those have no place in the
 *  text to draw. Clipping keeps a coding that runs past the end (an
 *  edited or foreign file) inside its own slot. */
function textSpan(sel: { startPosition: number; endPosition: number; pdfRegion?: unknown }, len: number): { start: number; end: number } | null {
  if (sel.pdfRegion) return null
  const start = Math.max(0, Math.min(len, sel.startPosition))
  const end = Math.max(0, Math.min(len, sel.endPosition))
  return end > start ? { start, end } : null
}

/** Closes the gaps between `segments` (in order of their start), so that
 *  what's coded fills the stripe. */
export function withoutUncoded(segments: CodeSegment[]): CodeSegment[] {
  // Each run of overlapping or touching segments, and what's coded before it.
  const runs: { from: number; to: number; before: number }[] = []
  let coded = 0
  for (const s of segments) {
    const run = runs[runs.length - 1]
    if (run && s.from <= run.to) {
      coded += Math.max(0, s.to - run.to)
      run.to = Math.max(run.to, s.to)
    } else {
      runs.push({ from: s.from, to: s.to, before: coded })
      coded += s.to - s.from
    }
  }
  if (coded === 0) return segments
  let at = 0
  return segments.map((s) => {
    while (s.from > runs[at].to) at++
    const { from, before } = runs[at]
    return { ...s, start: (before + s.from - from) / coded, end: (before + s.to - from) / coded }
  })
}

/** A row's segments, in order. Its documents, if it has several, are laid
 *  end to end. */
export function rowSegments(
  data: AnalysisInitData,
  row: AnalysisColumn,
  codeGuids: string[],
  codes: Map<string, { name: string; color?: string }>,
  excludeUncoded: boolean
): CodeSegment[] {
  // A tag-grouped row counts only that tag's survey cells; a respondent
  // row counts only that respondent's cells.
  const rd = row.respondentRef
    ? applySurveyCellScope(data, { respondentScope: [row.respondentRef] })
    : row.tagScopeGuids
      ? applySurveyCellScope(data, { tagGuids: row.tagScopeGuids })
      : data
  const wanted = new Set(codeGuids)
  const spans: { start: number; end: number; codeGuid: string }[] = []
  let total = 0
  for (const sg of row.sourceGuids) {
    // Surveys contribute their codable (open-ended) length, not the raw
    // CSV, and their cell-relative offsets are placed in each cell's slot.
    const survey = rd.sources.find((s) => s.guid === sg)?.sourceType === 'survey' ? surveyCellLayout(rd, sg) : null
    const length = survey ? survey.total : contentLength(rd, sg)
    if (length === 0) continue
    for (const sel of rd.sourceSelections[sg] || []) {
      let slot: { base: number; length: number } | undefined = { base: 0, length }
      if (survey) slot = sel.surveyCell && survey.cells.get(sel.surveyCell.respondentId + ' ' + sel.surveyCell.questionId)
      const span = slot && textSpan(sel, slot.length)
      if (!slot || !span) continue
      for (const { codeGuid } of sel.codings) {
        if (wanted.has(codeGuid)) spans.push({ start: total + slot.base + span.start, end: total + slot.base + span.end, codeGuid })
      }
    }
    total += length
  }
  const segments = spans
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .map(({ start, end, codeGuid }) => {
      const [from, to] = [start / total, end / total]
      return { start: from, end: to, from, to, color: codes.get(codeGuid)?.color || '#888', codeGuid, codeName: codes.get(codeGuid)?.name || '' }
    })
  return excludeUncoded ? withoutUncoded(segments) : segments
}

/** A segment's place on a stripe `width` long. With nothing between them,
 *  a hairline tells neighbours apart. */
export function segmentBox(s: CodeSegment, width: number, excludeUncoded: boolean): { x: number; width: number } {
  const w = (s.end - s.start) * width
  return { x: s.start * width, width: Math.max(1, excludeUncoded && w > 3 ? w - 1 : w) }
}

/** What a segment says when pointed at: its code, and where in the document. */
export const segmentTitle = (s: CodeSegment): string => `${s.codeName} (${formatPercent(s.from * 100, 0)}–${formatPercent(s.to * 100, 0)})`

/** The stripes for a page of paper: a drawing for each row, so that a long
 *  chart can go over the page between them. `bands` are the headings the
 *  rows are under, in order. */
export function ordersHtml(
  rows: { label: string; segments: CodeSegment[] }[],
  bands: { label: string | null; span: number }[],
  excludeUncoded: boolean
): string {
  const { label: labelW, stripe, height, gap, labelChars, groupChars } = ORDERS
  const group = bands.some((b) => b.label !== null) ? ORDERS.group : 0
  const width = group + labelW + stripe + 1
  const font = `font-size="10" font-family="${escHtml(SVG_FONT_FAMILY)}"`
  // Each row's heading, on the middle one of those under it.
  const headings: { line: boolean; text: string | null }[] = []
  for (const b of bands) for (let i = 0; i < b.span; i++) headings.push({ line: b.label !== null, text: i === Math.floor((b.span - 1) / 2) ? b.label : null })
  return rows.map((row, i) => {
    const h = height + gap
    const heading = headings[i]
    const base = gap / 2 + height / 2 + 3.5
    const drawn = [
      heading?.text ? `<text x="4" y="${base}" font-weight="700" ${font} fill="#555555">${escHtml(truncate(heading.text, groupChars))}</text>` : '',
      heading?.line ? `<line x1="${group - 4}" y1="0" x2="${group - 4}" y2="${h}" stroke="#cfd6df"/>` : '',
      `<text x="${group + 4}" y="${base}" ${font} fill="#222222">${escHtml(truncate(row.label, labelChars))}</text>`,
      `<rect x="${group + labelW}" y="${gap / 2}" width="${stripe}" height="${height}" rx="2" fill="#eef1f5" stroke="#cfd6df" stroke-width="0.5"/>`,
      ...row.segments.map((s) => {
        const box = segmentBox(s, stripe, excludeUncoded)
        return `<rect x="${(group + labelW + box.x).toFixed(1)}" y="${gap / 2 + 1}" width="${box.width.toFixed(1)}" height="${height - 2}" rx="1" fill="${escHtml(s.color)}" opacity="0.8"/>`
      })
    ]
    return `<svg xmlns="http://www.w3.org/2000/svg" direction="ltr" viewBox="0 0 ${width} ${h}" class="co-row">${drawn.join('')}</svg>`
  }).join('')
}
