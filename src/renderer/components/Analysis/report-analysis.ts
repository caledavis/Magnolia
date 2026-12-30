/**
 * Reports — headless regeneration of analysis tables into HTML for the
 * report PDF. Each generator rebuilds the tool's grid from the saved
 * config against fresh init data (so the PDF never carries stale data),
 * mirroring the on-screen computation, and emits a print-friendly table
 * honouring the per-item display options (Totals Only / Binary /
 * Visual).
 *
 * Tools land here one at a time; anything not yet implemented falls back
 * to a short placeholder so the rest of the report still renders.
 */
import { buildAnalysisInitData } from '../../utils/build-analysis-init-data'
import {
  applySurveyCellScope,
  filteredSourcesOf,
  countCodeInSource,
  codeFrequencyInSource,
  sizeEstimated,
  isAverageColumn,
  countCoOccurrences,
  binarizeGrid,
  columnData,
  columnScopedData,
  codeRowTotal,
  resultsInColumn,
  resultRowTotal
} from './analysis-helpers'
import { buildSurveyAwareColumns, type AnalysisColumn } from './survey-grouping'
import { buildDisplayRows, fullLabel, summaryKey } from './framework-matrix-model'
import { buildExportSvg } from './RelationshipMap/svg-export'
import {
  metricColumns,
  metricValue,
  formatMetric,
  metricLabel,
  headerGroups,
  alphaChange,
  formatChange,
  tableRows,
  settingsRows,
  type IntercoderSnapshot
} from './intercoder/intercoder-tables'
import { countWords, sourceTexts, codedPassageTexts, queryPassageTexts, codeSet, wordFilter, countPhrases, wordAssociations } from './word-counts'
import { runQueries, allResults } from './word-sources'
import { combinationsPassages, defaultCombinationsConfig, effectiveFocus, phraseLengthOf } from './WordCombinations'
import { buildWordTree, layoutWordTree, wordTreeSvg } from './word-tree'
import { buildPhraseNetwork, layoutPhraseNetwork, phraseNetworkSvg } from './phrase-network'
import { documentFilterFromConfig } from './documents-filter'
import { runResultsQueries } from './ResultsInDocuments'
import { codeRowDepths } from '../../utils/code-tree'
import { chartCodes, chartSvg, chartValues, layoutChart, percentOfConfig, type ChartView } from './code-frequency-chart'
import { escHtml } from '../../utils/pdf-export'
import { visualBoxHex } from '../../utils/code-colours'
import { TOOL_REGISTRY } from '../../utils/tool-registry'
import { useProjectStore } from '../../stores/project-store'
import type { AnalysisInitData, Query } from '../../models/types'
import type { AnalysisItemOptions, ReportItem } from './report-export'
import { i18n, t, formatPercent, formatFixed, formatNumber } from '../../i18n'

/** CSS for the report's regenerated analysis tables, appended to the
 *  export document's styles. */
export const REPORT_TABLE_CSS = `
  table.report-table { width: auto; border-collapse: collapse; font-size: 10px; margin: 2px 0 6px 0; }
  table.report-table th, table.report-table td { border: 1px solid #ddd; padding: 3px 6px; text-align: center; white-space: nowrap; }
  table.report-table th.rowhead, table.report-table td.rowhead { text-align: start; font-weight: 600; }
  table.report-table th { background: #f3f4f6; color: #555; font-size: 9px; font-weight: 600; white-space: normal; overflow-wrap: anywhere; }
  /* Many columns (a column per document, say): their names read bottom to
     top, as in the grids, so the columns stay narrow enough for the page. */
  table.report-table th.vcol { vertical-align: bottom; padding: 6px 3px 5px; min-width: 24px; }
  table.report-table th.vcol .vlabel { writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; text-align: start; margin: 0 auto; }
  table.report-table td.zero { color: #bbb; }
  table.report-table tr.total td { border-top: 2px solid #aab4c0; font-weight: 700; background: #eef1f5; }
  .report-note { font-size: 10px; color: #555; margin: 2px 0 4px 0; }
  table.report-co td.co-seq { text-align: start; white-space: normal; line-height: 1.8; }
  .co-chip { display: inline-block; white-space: nowrap; }
  .co-chip .dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-inline-end: 3px; vertical-align: middle; }
  .co-arrow { color: #767676; margin: 0 5px; }
  /* Grid tables, matching the on-screen Codes-in-Documents / Results-in-
     Documents / Co-Occurrences look: rotated headers, fixed 50x32 cells,
     subtotal / band tints, and (in Visual mode) sized colour boxes. */
  table.report-grid { border-collapse: collapse; font-size: 10px; margin: 4px 0 12px 0; }
  table.report-grid th, table.report-grid td { border: 1px solid #dde2e8; }
  table.report-grid th.corner { text-align: start; vertical-align: bottom; padding: 5px 8px; font-weight: 700; color: #444; font-size: 10px; background: #f4f6f8; }
  table.report-grid th.col { width: 30px; min-width: 30px; max-width: 30px; vertical-align: bottom; padding: 6px 0 5px; background: #f4f6f8; }
  /* Vertical headers (read bottom-to-top) keep long document / respondent
     names from overflowing the way the on-screen diagonal labels would in
     a fixed-width PDF page. Shown whole, on one line: the header row is as
     tall as the longest name. (Rotated text that wraps throws out the
     table's column widths.) */
  table.report-grid th.col .vlabel { writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; text-align: start; font-size: 9px; color: #586271; margin: 0 auto; }
  table.report-grid th.col.sub { background: #e6ebf1; }
  table.report-grid th.col.sub .vlabel { font-style: italic; font-weight: 700; color: #3a4a60; }
  table.report-grid th.col.band { background: #eef2f6; }
  table.report-grid th.col.totalhead { background: #e9edf2; }
  table.report-grid th.col.totalhead .vlabel { font-weight: 700; color: #2a3340; }
  table.report-grid th.band-label { text-align: center; font-size: 9px; font-weight: 700; color: #3a4a60; background: #eef2f6; padding: 3px 4px; white-space: nowrap; overflow: hidden; }
  table.report-grid td.rowname { text-align: start; font-weight: 600; padding: 4px 8px; max-width: 220px; white-space: normal; overflow-wrap: anywhere; color: #222; }
  table.report-grid td.cell { width: 30px; height: 26px; padding: 0; text-align: center; color: #333; }
  table.report-grid td.cell.sub { background: #eef1f6; font-weight: 700; }
  table.report-grid td.cell.band { background: #f6f8fb; }
  table.report-grid td.cell.zero { color: #c8cdd4; }
  table.report-grid td.totalcell { min-width: 32px; height: 26px; padding: 0 6px; text-align: center; vertical-align: middle; font-weight: 700; border-inline-start: 2px solid #c4ccd6; color: #222; }
  table.report-grid td.pctcell { min-width: 42px; height: 26px; padding: 0 6px; text-align: center; vertical-align: middle; font-style: italic; font-size: 9px; color: #6a7b90; background: #f7f9fb; }
  table.report-grid tr.total td { border-top: 2px solid #aab4c0; font-weight: 700; background: #eef1f5; }
  .cw { height: 26px; display: flex; align-items: center; justify-content: center; }
  /* Framework Matrix: wrapped free-text cells across the page width. */
  table.report-summary { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 9.5px; margin: 4px 0 12px 0; }
  table.report-summary th, table.report-summary td { border: 1px solid #dde2e8; padding: 4px 6px; text-align: start; vertical-align: top; white-space: pre-wrap; overflow-wrap: anywhere; }
  table.report-summary th { background: #f4f6f8; color: #444; font-weight: 700; }
  table.report-summary th .dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-inline-end: 4px; vertical-align: middle; }
  table.report-summary td.rowname { font-weight: 600; color: #222; }
  table.report-summary tr.group td { background: #f3f5f8; }
  table.report-summary tr.group td.rowname { font-weight: 700; }
  table.report-summary td.orphan { font-style: italic; color: #889; }
  .report-map { margin: 6px 0 10px; text-align: center; }
  .report-map svg { max-width: 100%; height: auto; display: inline-block; }
  .report-wf-viz { margin: 8px 0 12px; text-align: center; break-inside: avoid; page-break-inside: avoid; }
  .report-wf-viz svg.wf-viz { max-width: 100%; height: auto; display: inline-block; }
`

function pctOf(value: number, total: number): string {
  if (!total) return ''
  return formatPercent((value / total) * 100)
}

/** A sized colour box for a "Visual" cell, replicating the on-screen
 *  grid: box size and shade scaled by the value's share of the
 *  (non-subtotal) max; empty cells get a tiny grey square. */
function visualBox(v: number, maxVal: number): string {
  const ratio = v > 0 ? Math.min(1, v / Math.max(1, maxVal)) : 0
  const size = v > 0 ? 5 + ratio * 15 : 3
  const color = v > 0 ? visualBoxHex(ratio) : '#e9eef5'
  return `<div style="width:${size}px;height:${size}px;background:${color};border-radius:2px"></div>`
}

/** More data columns than this, and their headers read bottom to top. */
const VERTICAL_HEADERS_FROM = 5

/** A column header for a table of `count` data columns: across when
 *  there are few, bottom to top when there are many. */
function colHead(label: string, count: number): string {
  return count >= VERTICAL_HEADERS_FROM ? `<th class="vcol"><div class="vlabel">${escHtml(label)}</div></th>` : `<th>${escHtml(label)}</th>`
}

/** Wrap a table; flag wide ones so the export CSS can rotate/scale them
 *  (handled in a later phase). */
function wrapTable(inner: string, dataColCount: number): string {
  const wide = dataColCount > 12
  return `<div class="report-wide${wide ? ' report-wide-rotate' : ''}"><table class="report-table">${inner}</table></div>`
}

/** Shared renderer for the count grids (Codes in Documents, Results in
 *  Documents): rows × survey-aware columns, with subtotal columns + a
 *  "%" column each, a Total column, and a "% of Total" column, plus the
 *  bottom Total row. `grid` is already binarised when `opts.binary`. */
function renderGridTableHtml(
  rowLabel: string,
  rowNames: string[],
  columns: AnalysisColumn[],
  headerGroups: { label: string | null; span: number }[],
  grid: number[][],
  opts: { binary: boolean; visual: boolean; totalsOnly: boolean },
  rowDepths?: number[],
  /** Counts mode: each row's total with every item counted once (see
   *  codeRowTotal / resultRowTotal). Binary sums the columns' 0s and 1s. */
  distinctRowTotals?: number[]
): string {
  const { binary, visual, totalsOnly } = opts
  const rowTotals = !binary && distinctRowTotals
    ? distinctRowTotals
    : grid.map((row) => row.reduce((s, v, j) => (columns[j].isSubtotal ? s : s + v), 0))
  const colTotals = columns.map((_, j) => grid.reduce((s, row) => s + row[j], 0))
  const grandTotal = rowTotals.reduce((a, b) => a + b, 0)
  let maxVal = 1
  for (let i = 0; i < grid.length; i++) for (let j = 0; j < columns.length; j++) if (!columns[j].isSubtotal && grid[i][j] > maxVal) maxVal = grid[i][j]

  // Band membership (labelled groups), for the faint tint behind grouped
  // columns — matches the on-screen treatment.
  const inBand = new Array(columns.length).fill(false)
  {
    let cursor = 0
    for (const g of headerGroups) {
      if (g.label !== null) for (let i = 0; i < g.span; i++) inBand[cursor + i] = true
      cursor += g.span
    }
  }
  const colCls = (j: number) => (columns[j].isSubtotal ? ' sub' : inBand[j] ? ' band' : '')

  const visIdx = columns.map((_, j) => j).filter((j) => (totalsOnly ? columns[j].isSubtotal : true))
  const grouped = !totalsOnly && headerGroups.some((g) => g.label !== null)

  // Grouped band header row (spanning category/folder/survey names).
  let groupedRow = ''
  if (grouped) {
    const spans: number[] = []
    let cursor = 0
    for (const g of headerGroups) {
      let extra = 0
      for (let k = cursor; k < cursor + g.span; k++) if (columns[k]?.isSubtotal) extra++
      spans.push(g.span + extra)
      cursor += g.span
    }
    const cells = headerGroups
      .map((g, gi) => (g.label !== null ? `<th class="band-label" colspan="${spans[gi]}">${escHtml(g.label)}</th>` : `<th colspan="${spans[gi]}"></th>`))
      .join('')
    groupedRow = `<tr><th class="corner"></th>${cells}<th></th><th></th></tr>`
  }

  // Rotated column header row.
  const headCells = visIdx
    .map((j) => {
      const th = `<th class="col${colCls(j)}"><div class="vlabel">${escHtml(columns[j].label)}</div></th>`
      const pctTh = columns[j].isSubtotal ? `<th class="col sub"><div class="vlabel">%</div></th>` : ''
      return th + pctTh
    })
    .join('')
  const headerRow = `<tr><th class="corner">${escHtml(rowLabel)}</th>${headCells}<th class="col totalhead"><div class="vlabel">${escHtml(t('analysis.total'))}</div></th><th class="col totalhead"><div class="vlabel">${escHtml(t('analysis.pctOfTotal'))}</div></th></tr>`

  // Body rows — Visual mode draws a sized box; Numeric shows the count.
  const body = rowNames
    .map((name, i) => {
      const cells = visIdx
        .map((j) => {
          const v = grid[i][j]
          const zero = v === 0 && !columns[j].isSubtotal
          const inner = visual ? visualBox(v, maxVal) : formatNumber(v)
          const cell = `<td class="cell${colCls(j)}${zero ? ' zero' : ''}"><div class="cw">${inner}</div></td>`
          const pctCell = columns[j].isSubtotal ? `<td class="pctcell">${binary ? '–' : pctOf(v, rowTotals[i]) || '–'}</td>` : ''
          return cell + pctCell
        })
        .join('')
      return `<tr><td class="rowname">${codeIndent(rowDepths?.[i])}${escHtml(name)}</td>${cells}<td class="totalcell">${formatNumber(rowTotals[i])}</td><td class="pctcell">${pctOf(rowTotals[i], grandTotal) || '–'}</td></tr>`
    })
    .join('')

  // Total row is always numeric (the on-screen margins never become boxes).
  const totalCells = visIdx
    .map((j) => {
      const cell = `<td class="cell${colCls(j)}"><div class="cw">${formatNumber(colTotals[j])}</div></td>`
      const pctCell = columns[j].isSubtotal ? `<td class="pctcell">${binary ? '–' : pctOf(colTotals[j], grandTotal) || '–'}</td>` : ''
      return cell + pctCell
    })
    .join('')
  const totalRow = `<tr class="total"><td class="rowname">${escHtml(t('analysis.total'))}</td>${totalCells}<td class="totalcell">${formatNumber(grandTotal)}</td><td class="pctcell">${grandTotal ? formatPercent(100) : '–'}</td></tr>`

  const wide = visIdx.length > 12
  return `<div class="report-wide${wide ? ' report-wide-rotate' : ''}"><table class="report-grid">${groupedRow}${headerRow}${body}${totalRow}</table></div>`
}

function scopedData(toolType: AnalysisInitData['toolType'], config: any): { data: AnalysisInitData; docFilter: any } {
  // Survey questions and respondents are in the filter (moved there
  // from a separate Questions box after 1.9). Word tools counting query
  // results ignore it: each query carries its own documents.
  const docFilter = documentFilterFromConfig(config)
  const data = applySurveyCellScope(buildAnalysisInitData(toolType), config?.textSource === 'query' ? {} : docFilter)
  return { data, docFilter }
}

// ── Code hierarchy indentation ─────────────────────────────────────
// As in the tools' own tables (see codeRowDepths).

/** A spacer span that indents a code row label by its nesting depth. */
function codeIndent(depth?: number): string {
  return depth ? `<span style="display:inline-block;width:${depth * 14}px"></span>` : ''
}

// ── Codes in Documents ─────────────────────────────────────────────

function codesInDocumentsHtml(config: any, options: AnalysisItemOptions): string {
  const codeGuids: string[] = config?.codeGuids ?? []
  if (codeGuids.length === 0) return `<div class="empty">${escHtml(t('reports.noCodes'))}</div>`
  const { data, docFilter } = scopedData('codes-in-documents', config)
  const filtered = filteredSourcesOf(data, docFilter)
  const sourceMap = new Map<string, string>(data.sources.map((s) => [s.guid, s.name]))
  const codeMap = new Map(data.codes.map((c) => [c.guid, c]))
  const { columns, headerGroups } = buildSurveyAwareColumns(config?.groupBy ?? [], data, filtered, sourceMap)
  const colData = columnScopedData(columns, data)
  let grid = codeGuids.map((cg) =>
    columns.map((col) => {
      const cd = colData.get(col.id) || data
      return col.sourceGuids.reduce((sum, sg) => sum + countCodeInSource(cd, sg, cg), 0)
    })
  )
  if (options.binary) grid = binarizeGrid(grid)
  const names = codeGuids.map((cg) => codeMap.get(cg)?.name ?? t('analysis.code'))
  const depths = codeRowDepths(codeGuids, codeMap)
  const totals = codeGuids.map((cg) => codeRowTotal(columns, colData, data, cg))
  return renderGridTableHtml(t('analysis.code'), names, columns, headerGroups, grid, { binary: !!options.binary, visual: !!options.visual, totalsOnly: !!options.totalsOnly }, depths, totals)
}

// ── Results in Documents ───────────────────────────────────────────

function resultsInDocumentsHtml(config: any, options: AnalysisItemOptions): string {
  const queryGuids: string[] = config?.queryGuids ?? []
  if (queryGuids.length === 0) return `<div class="empty">${escHtml(t('reports.noQueries'))}</div>`

  const data = buildAnalysisInitData('results-in-documents')

  const queryMap = new Map<string, { name: string; query?: Query }>()
  for (const sq of data.savedQueries || []) queryMap.set(sq.guid, { name: sq.name, query: sq.query })
  const sourceMap = new Map<string, string>(data.sources.map((s) => [s.guid, s.name]))

  // Run as the tool and the Query Results pane run them; questions an
  // older analysis chose narrow the survey results.
  const { queryResults } = runResultsQueries(queryGuids, queryMap, config?.questionScope ?? [])

  const resultSourceGuids = new Set<string>()
  for (const results of queryResults.values()) for (const r of results) resultSourceGuids.add(r.sourceGuid)

  const { columns, headerGroups } = buildSurveyAwareColumns(config?.groupBy ?? [], data, Array.from(resultSourceGuids), sourceMap)

  let grid = queryGuids.map((qGuid) => {
    const results = queryResults.get(qGuid) || []
    return columns.map((col) => resultsInColumn(results, col, data).length)
  })
  if (options.binary) grid = binarizeGrid(grid)
  const names = queryGuids.map((g) => queryMap.get(g)?.name ?? t('analysis.query'))
  const totals = queryGuids.map((g) => resultRowTotal(queryResults.get(g) || [], columns, data))
  return renderGridTableHtml(t('analysis.query'), names, columns, headerGroups, grid, { binary: !!options.binary, visual: !!options.visual, totalsOnly: !!options.totalsOnly }, undefined, totals)
}

// ── Code Frequencies (percentage grid, no totals/subtotals) ─────────

/** What a report's charts of Code Frequencies can show, besides All: the table's columns, each
 *  with the heading it's under. */
export function codeFrequencyColumns(config: any): { id: string; label: string; band: string | null }[] {
  const { data, docFilter } = scopedData('code-frequencies', config)
  const names = new Map<string, string>(data.sources.map((s) => [s.guid, s.name]))
  const { columns, headerGroups } = buildSurveyAwareColumns(config?.groupBy ?? [], data, filteredSourcesOf(data, docFilter), names, { includeSubtotals: false })
  const bands = headerGroups.flatMap((g) => new Array<string | null>(g.span).fill(g.label))
  return columns.map((c, j) => ({ id: c.id, label: c.label, band: bands[j] ?? null }))
}

/** Whether a report shows a Code Frequencies analysis's Grid. */
export const showsGrid = (config: any, options: AnalysisItemOptions): boolean => options.grid ?? config?.chartView === 'grid'

/** Whether there are charts to include. (Only Code Frequencies saves a view called grid.) */
export const showsCharts = (config: any, options: AnalysisItemOptions): boolean => !!options.barChart || !!options.wordCloud || showsGrid(config, options)

/** The table is there unless it's been left out, which it can be only for
 *  charts: without them there'd be nothing. */
export const showsTable = (config: any, options: AnalysisItemOptions): boolean => options.table !== false || !showsCharts(config, options)

function codeFrequenciesHtml(config: any, options: AnalysisItemOptions): string {
  const codeGuids: string[] = config?.codeGuids ?? []
  if (codeGuids.length === 0) return `<div class="empty">${escHtml(t('reports.noCodes'))}</div>`
  const { data, docFilter } = scopedData('code-frequencies', config)
  const filtered = filteredSourcesOf(data, docFilter)
  const sourceMap = new Map<string, string>(data.sources.map((s) => [s.guid, s.name]))
  const codeMap = new Map(data.codes.map((c) => [c.guid, c]))
  const { columns } = buildSurveyAwareColumns(config?.groupBy ?? [], data, filtered, sourceMap, { includeSubtotals: false })
  const colData = columnScopedData(columns, data)
  const grid = codeGuids.map((cg) =>
    columns.map((col) => {
      if (col.sourceGuids.length === 0) return 0
      const cd = colData.get(col.id) || data
      const total = col.sourceGuids.reduce((sum, sg) => sum + codeFrequencyInSource(cd, sg, cg), 0)
      return total / col.sourceGuids.length
    })
  )
  const depths = codeRowDepths(codeGuids, codeMap)
  // A column of several documents shows their average, and says so.
  const thead = `<tr><th class="rowhead">${escHtml(t('analysis.code'))}</th>${columns.map((c) => colHead(isAverageColumn(c) ? t('codeFreq.averageLabel', { label: c.label }) : c.label, columns.length)).join('')}</tr>`
  const body = codeGuids
    .map((cg, i) => {
      const cells = columns
        .map((_, j) => {
          const v = grid[i][j]
          return `<td class="${v === 0 ? 'zero' : ''}">${formatPercent(v)}</td>`
        })
        .join('')
      return `<tr><td class="rowhead">${codeIndent(depths[i])}${escHtml(codeMap.get(cg)?.name ?? t('analysis.code'))}</td>${cells}</tr>`
    })
    .join('')
  const estimated = filtered.filter((g) => sizeEstimated(data, g)).map((g) => sourceMap.get(g) ?? '')
  const note = estimated.length ? `<p class="report-note">${escHtml(t('codeFreq.estimatedNote', { names: estimated.join(', ') }))}</p>` : ''
  const views: ChartView[] = [...(options.barChart ? ['bars' as const] : []), ...(showsGrid(config, options) ? ['grid' as const] : [])]
  let viz = ''
  if (views.length) {
    // The column chosen, or All (as when it's no longer there).
    const at = columns.findIndex((c) => c.id === options.chartColumn)
    const percentOf = options.percentOf ?? percentOfConfig(config, true)
    const n = Math.max(1, filtered.length)
    const covers = codeGuids.map((cg, i) => [at >= 0 ? grid[i][at] : filtered.reduce((sum, sg) => sum + codeFrequencyInSource(data, sg, cg), 0) / n])
    const values = chartValues(covers, percentOf).map((row) => row[0])
    const codes = chartCodes(codeGuids, codeMap, options.nestSubcodes ?? !!config?.nestSubcodes, t('analysis.code'))
    const col = at >= 0 ? columns[at] : { label: t('codeFreq.gridAll'), sourceGuids: filtered }
    const label = percentOf === 'document' && isAverageColumn(col) ? t('codeFreq.averageLabel', { label: col.label }) : col.label
    const caption = `<p class="report-note">${escHtml(t(percentOf === 'document' ? 'codeFreq.documentCaption' : 'codeFreq.gridCaption', { column: label }))}</p>`
    viz = values.some((v) => v > 0)
      ? views.map((view) => {
          const chart = layoutChart(view, codes, values, 698, 400, i18n.dir() === 'rtl')
          // On paper, what doesn't fit its block can't be pointed at.
          const rest = chart.items.filter((b) => !b.labelled)
          const names = rest.map((b) => `<span class="co-chip"><span class="dot" style="background:${b.fill}"></span>${escHtml(`${b.code.name}: ${b.percent}`)}</span>`).join(' &nbsp; ')
          return `<div class="report-wf-viz">${caption}${chartSvg(chart)}${rest.length ? `<p class="report-note">${names}</p>` : ''}</div>`
        }).join('')
      : `<div class="report-wf-viz">${caption}<div class="empty">${escHtml(t('codeFreq.gridEmpty'))}</div></div>`
  }
  const table = showsTable(config, options) ? wrapTable(`<thead>${thead}</thead><tbody>${body}</tbody>`, columns.length) : ''
  return table + note + viz
}

// ── Code Co-Occurrences ────────────────────────────────────────────

function codeCoOccurrencesHtml(config: any, options: AnalysisItemOptions): string {
  const rowCodeGuids: string[] = config?.rowCodeGuids ?? []
  const colCodeGuids: string[] = config?.colCodeGuids ?? []
  if (rowCodeGuids.length === 0 || colCodeGuids.length === 0) return `<div class="empty">${escHtml(t('reports.noCodes'))}</div>`
  const { data, docFilter } = scopedData('code-cooccurrences', config)
  const filtered = filteredSourcesOf(data, docFilter)
  const codeMap = new Map(data.codes.map((c) => [c.guid, c]))

  let matrix = rowCodeGuids.map((rg) => colCodeGuids.map((cg) => (rg === cg ? 0 : countCoOccurrences(data, filtered, rg, cg))))
  const binary = !!options.binary
  if (binary) matrix = binarizeGrid(matrix)

  const rowTotals = matrix.map((row) => row.reduce((a, b) => a + b, 0))
  const colTotals = colCodeGuids.map((_, j) => matrix.reduce((s, row) => s + row[j], 0))
  const grandTotal = rowTotals.reduce((a, b) => a + b, 0)
  let maxVal = 1
  for (const row of matrix) for (const v of row) if (v > maxVal) maxVal = v
  const visual = !!options.visual
  const totalsOnly = !!options.totalsOnly
  const dot = (color?: string) => `<span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${color || '#888'};flex-shrink:0"></span>`

  const rowDepths = codeRowDepths(rowCodeGuids, codeMap)
  const colHead = totalsOnly
    ? ''
    : colCodeGuids.map((g) => `<th class="col"><div class="vlabel">${escHtml(codeMap.get(g)?.name ?? t('analysis.code'))}</div></th>`).join('')
  const headerRow = `<tr><th class="corner"></th>${colHead}<th class="col totalhead"><div class="vlabel">${escHtml(t('analysis.total'))}</div></th><th class="col totalhead"><div class="vlabel">${escHtml(t('analysis.pctOfTotal'))}</div></th></tr>`

  const body = rowCodeGuids
    .map((rg, i) => {
      const name = codeMap.get(rg)?.name ?? t('analysis.code')
      const cells = totalsOnly
        ? ''
        : colCodeGuids
            .map((cg, j) => {
              if (rg === cg) return '<td class="cell zero"><div class="cw">—</div></td>'
              const v = matrix[i][j]
              const inner = visual ? visualBox(v, maxVal) : formatNumber(v)
              return `<td class="cell${v === 0 ? ' zero' : ''}"><div class="cw">${inner}</div></td>`
            })
            .join('')
      return `<tr><td class="rowname">${codeIndent(rowDepths[i])}<span style="display:inline-flex;align-items:center;gap:4px">${dot(codeMap.get(rg)?.color)}${escHtml(name)}</span></td>${cells}<td class="totalcell">${formatNumber(rowTotals[i])}</td><td class="pctcell">${pctOf(rowTotals[i], grandTotal) || '–'}</td></tr>`
    })
    .join('')

  const totalCells = totalsOnly ? '' : colTotals.map((ct) => `<td class="cell"><div class="cw">${formatNumber(ct)}</div></td>`).join('')
  const totalRow = `<tr class="total"><td class="rowname">${escHtml(t('analysis.total'))}</td>${totalCells}<td class="totalcell">${formatNumber(grandTotal)}</td><td class="pctcell">${grandTotal ? formatPercent(100) : '–'}</td></tr>`

  const wide = (totalsOnly ? 0 : colCodeGuids.length) > 12
  return `<div class="report-wide${wide ? ' report-wide-rotate' : ''}"><table class="report-grid">${headerRow}${body}${totalRow}</table></div>`
}

// ── Code Orders (ordered code sequence per document) ───────────────

function orderedCodeChips(
  d: AnalysisInitData,
  sourceGuids: string[],
  codeGuids: string[],
  codeMap: Map<string, { name: string; color?: string }>
): string {
  const seq: { name: string; color: string }[] = []
  for (const sg of sourceGuids) {
    const sels = d.sourceSelections[sg] || []
    const local: { start: number; name: string; color: string }[] = []
    // A survey's codings are cell-relative: order them by their cell's
    // place among the codable cells first, as the tool does.
    const cellBase = new Map<string, number>()
    let at = 0
    for (const c of d.surveyCodableCells?.[sg] || []) {
      cellBase.set(c.respondentId + ' ' + c.questionId, at)
      at += Array.from(c.text).length
    }
    for (const sel of sels) {
      // As in the tool: a coding with no place in the text (a region, or a
      // video coding with no transcript span) can't be put in order.
      if (sel.pdfRegion || sel.endPosition <= sel.startPosition) continue
      let base = 0
      if (sel.surveyCell) {
        const b = cellBase.get(sel.surveyCell.respondentId + ' ' + sel.surveyCell.questionId)
        if (b === undefined) continue
        base = b
      }
      for (const coding of sel.codings) {
        if (!codeGuids.includes(coding.codeGuid)) continue
        const info = codeMap.get(coding.codeGuid)
        local.push({ start: base + sel.startPosition, name: info?.name || t('analysis.code'), color: info?.color || '#888' })
      }
    }
    local.sort((a, b) => a.start - b.start)
    for (const l of local) seq.push({ name: l.name, color: l.color })
  }
  if (seq.length === 0) return `<span class="empty">${escHtml(t('reports.noCodesShort'))}</span>`
  return seq
    .map((s) => `<span class="co-chip"><span class="dot" style="background:${s.color}"></span>${escHtml(s.name)}</span>`)
    .join('<span class="co-arrow">→</span>')
}

function codeOrdersHtml(config: any, _options: AnalysisItemOptions): string {
  const codeGuids: string[] = config?.codeGuids ?? []
  if (codeGuids.length === 0) return `<div class="empty">${escHtml(t('reports.noCodes'))}</div>`
  const { data, docFilter } = scopedData('code-orders', config)
  const filtered = filteredSourcesOf(data, docFilter)
  const sourceMap = new Map<string, string>(data.sources.map((s) => [s.guid, s.name]))
  const codeMap = new Map(data.codes.map((c) => [c.guid, { name: c.name, color: c.color }]))
  const { columns: rows } = buildSurveyAwareColumns(config?.groupBy ?? [], data, filtered, sourceMap, { includeSubtotals: false })
  if (rows.length === 0) return `<div class="empty">${escHtml(t('reports.noDocuments'))}</div>`
  const body = rows
    .map((row) => {
      const rd = row.respondentRef
        ? applySurveyCellScope(data, { respondentScope: [row.respondentRef] })
        : row.tagScopeGuids
          ? applySurveyCellScope(data, { tagGuids: row.tagScopeGuids })
          : data
      return `<tr><td class="rowhead">${escHtml(row.label)}</td><td class="co-seq">${orderedCodeChips(rd, row.sourceGuids, codeGuids, codeMap)}</td></tr>`
    })
    .join('')
  return `<div class="report-wide"><table class="report-table report-co"><thead><tr><th class="rowhead">${escHtml(t('reports.document'))}</th><th class="rowhead">${escHtml(t('reports.codeOrder'))}</th></tr></thead><tbody>${body}</tbody></table></div>`
}

// ── Word Frequencies visualisations (bar chart + word cloud) ───────
// Faithful headless SVG versions of the on-screen Word Frequencies
// charts, so a report can include them as well as the table.

const WF_ACCENT_HSL = { h: 222, s: 65, l: 50 }
const WF_SERIES_COLORS = ['#4f6bed', '#e8703a', '#2ba84a', '#9b59b6', '#e4b400', '#16a2b8']
const WF_BORDER = '#cfd6df'
const WF_TEXT = '#333'

function hslToRgb(h: number, s: number, l: number): string {
  s /= 100; l /= 100
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))))
  return `rgb(${f(0)},${f(8)},${f(4)})`
}

/** Archimedean-spiral word-cloud layout, ported from the tool so the
 *  placement matches. */
function wordCloudSvg(words: [string, number][], maxFreq: number): string {
  if (words.length === 0) return ''
  const cloudW = 600, cloudH = 380
  const cx = cloudW / 2, cy = cloudH / 2
  const minSize = 11, maxSize = 48, padding = 1
  const placed: { x: number; y: number; w: number; h: number }[] = []
  const palette = words.map((_, i) => {
    const t = words.length > 1 ? 1 - i / (words.length - 1) : 1
    const sat = Math.round(WF_ACCENT_HSL.s * t)
    const light = Math.round(WF_ACCENT_HSL.l + (1 - t) * (60 - WF_ACCENT_HSL.l))
    return hslToRgb(WF_ACCENT_HSL.h, sat, light)
  })
  const texts: string[] = []
  for (let i = 0; i < words.length; i++) {
    const [word, count] = words[i]
    const size = minSize + Math.pow(count / maxFreq, 0.6) * (maxSize - minSize)
    const estW = word.length * size * 0.55 + padding * 2
    const estH = size * 0.95 + padding * 2
    let px = cx, py = cy, found = false
    for (let step = 0; step < 1600; step++) {
      px = cx + Math.cos(step * 0.18) * (step * 0.22)
      py = cy + Math.sin(step * 0.18) * (step * 0.22) * 0.65
      const rect = { x: px - estW / 2, y: py - estH / 2, w: estW, h: estH }
      if (rect.x < 2 || rect.y < 2 || rect.x + rect.w > cloudW - 2 || rect.y + rect.h > cloudH - 2) continue
      if (!placed.some((p) => rect.x < p.x + p.w && rect.x + rect.w > p.x && rect.y < p.y + p.h && rect.y + rect.h > p.y)) {
        placed.push(rect); found = true; break
      }
    }
    if (found) {
      const weight = size > 30 ? 700 : size > 20 ? 600 : 500
      texts.push(`<text x="${px.toFixed(1)}" y="${py.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="${size.toFixed(1)}" font-weight="${weight}" fill="${palette[i]}" opacity="0.9">${escHtml(word)}</text>`)
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cloudW} ${cloudH}" class="wf-viz">${texts.join('')}</svg>`
}

/** Grouped vertical bar chart, ported from the tool. */
function wordBarChartSvg(words: [string, number][], series: WordSeries[], seriesFreqs: Map<string, number>[], maxFreq: number): string {
  if (words.length === 0) return ''
  const barW = 600, barH = 380, barMaxH = 200, marginB = 160
  const nSeries = series.length
  const yAxisW = 38, plotPad = 4
  const maxPlotW = barW - yAxisW * 2
  let groupW: number, subBarW: number, groupGap: number
  if (nSeries <= 1) {
    const gap = Math.max(1, Math.min(4, (maxPlotW / words.length) * 0.15))
    subBarW = Math.max(2, (maxPlotW - gap * words.length) / words.length)
    groupW = subBarW; groupGap = gap
  } else {
    subBarW = Math.max(2, Math.min(14, (maxPlotW / words.length - 4) / nSeries))
    groupW = subBarW * nSeries
    groupGap = Math.max(2, Math.min(8, subBarW * 0.4))
  }
  const step = groupW + groupGap
  const plotContentW = words.length * step
  const labelFontSize = Math.round(Math.min(17, Math.max(7, 24 - words.length * 0.45)))
  const charW = labelFontSize * 0.6
  const firstWord = words[0]?.[0] || ''
  const requiredLeftPad = (firstWord.length * charW) / Math.SQRT2 - plotPad - groupW / 2 + 4
  const plotLeft = Math.max(Math.max(yAxisW, (barW - plotContentW) / 2), requiredLeftPad)
  const plotRight = plotLeft + plotContentW + plotPad
  const effectiveBarW = Math.max(barW, plotRight + 10)
  const tickCount = 5
  const rawInterval = maxFreq / tickCount
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(rawInterval, 1))))
  const niceInterval = Math.ceil(rawInterval / mag) * mag
  const yMax = niceInterval * tickCount
  const xAxisY = barH - marginB
  const xAxisLabelOffsetY = Math.round(7 + labelFontSize * 0.6)

  const parts: string[] = []
  parts.push(`<line x1="${plotLeft}" y1="${xAxisY - barMaxH - 5}" x2="${plotLeft}" y2="${xAxisY}" stroke="${WF_BORDER}"/>`)
  parts.push(`<line x1="${plotLeft}" y1="${xAxisY}" x2="${plotRight}" y2="${xAxisY}" stroke="${WF_BORDER}"/>`)
  for (let t = 0; t <= tickCount; t++) {
    const value = niceInterval * t
    const y = xAxisY - (value / yMax) * barMaxH
    parts.push(`<line x1="${plotLeft - 4}" y1="${y}" x2="${plotLeft}" y2="${y}" stroke="${WF_BORDER}"/>`)
    parts.push(`<line x1="${plotLeft}" y1="${y}" x2="${plotRight}" y2="${y}" stroke="${WF_BORDER}" opacity="0.15"/>`)
    parts.push(`<text x="${plotLeft - 7}" y="${(y + labelFontSize * 0.35).toFixed(1)}" text-anchor="end" font-size="${labelFontSize}" fill="${WF_TEXT}">${formatNumber(value)}</text>`)
  }
  words.forEach(([word], wi) => {
    const groupX = plotLeft + plotPad + wi * step
    const tickX = groupX + groupW / 2
    series.forEach((_s, si) => {
      const count = seriesFreqs[si].get(word) || 0
      const bH = count > 0 ? (count / yMax) * barMaxH : 0
      const bX = groupX + (nSeries > 1 ? si * subBarW : 0)
      const color = _s.color || WF_SERIES_COLORS[si % WF_SERIES_COLORS.length]
      parts.push(`<rect x="${bX.toFixed(1)}" y="${(xAxisY - bH).toFixed(1)}" width="${subBarW.toFixed(1)}" height="${bH.toFixed(1)}" fill="${color}" opacity="0.85" rx="${Math.min(2, subBarW / 4).toFixed(1)}"/>`)
    })
    parts.push(`<line x1="${tickX.toFixed(1)}" y1="${xAxisY}" x2="${tickX.toFixed(1)}" y2="${xAxisY + 4}" stroke="${WF_BORDER}"/>`)
    const ly = xAxisY + xAxisLabelOffsetY
    parts.push(`<text x="${tickX.toFixed(1)}" y="${ly}" text-anchor="end" font-size="${labelFontSize}" fill="${WF_TEXT}" transform="rotate(-45, ${tickX.toFixed(1)}, ${ly})">${escHtml(word)}</text>`)
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${effectiveBarW} ${barH}" class="wf-viz">${parts.join('')}</svg>`
}

/** A Word Frequencies series: a group-by column, one code's passages, or
 *  one saved query's results. */
type WordSeries = AnalysisColumn & { codeGuid?: string; queryGuid?: string; color?: string }

// ── Word Frequencies (top words × series) ──────────────────────────

function wordFrequenciesHtml(config: any, options: AnalysisItemOptions): string {
  const { data, docFilter } = scopedData('word-frequencies', config)
  const filtered = filteredSourcesOf(data, docFilter)
  const sourceMap = new Map<string, string>(data.sources.map((s) => [s.guid, s.name]))
  const filter = wordFilter(config?.includeWords ?? '', config?.excludeWords ?? '')
  const wordCount: number = config?.wordCount ?? 30
  const groupBy = config?.groupBy ?? []
  let series: WordSeries[]
  let total: Map<string, number>
  const codeSets = new Map<string, Set<string>>()
  const queryRuns = runQueries(config?.textSource === 'query' ? config?.queryGuids ?? [] : [])
  if (config?.textSource === 'query') {
    // One series per query still in the project; the total counts every
    // query's results once.
    series = [...queryRuns].map(([g, run]) => ({ id: g, label: run.name, sourceGuids: [], queryGuid: g }))
    total = countWords(queryPassageTexts(data, allResults(queryRuns)).passages.map((p) => p.text), filter)
    if (series.length === 0) return `<div class="empty">${escHtml(t('reports.noQueries'))}</div>`
  } else if (config?.textSource === 'coded') {
    // One series per code still in the project; the total counts every
    // chosen code's passages once.
    const codeMap = new Map(data.codes.map((c) => [c.guid, c]))
    const codeGuids: string[] = (config?.codeGuids ?? []).filter((g: string) => codeMap.has(g))
    const includeSubcodes: boolean = config?.includeSubcodes ?? true
    for (const g of codeGuids) codeSets.set(g, codeSet(data.codes, g, includeSubcodes))
    series = codeGuids.map((g) => ({ id: g, label: codeMap.get(g)!.name, sourceGuids: filtered, codeGuid: g, color: codeMap.get(g)!.color }))
    const all = new Set<string>()
    for (const set of codeSets.values()) for (const g of set) all.add(g)
    total = countWords(codedPassageTexts(data, filtered, all).passages.map((p) => p.text), filter)
    if (series.length === 0) return `<div class="empty">${escHtml(t('reports.noCodes'))}</div>`
  } else {
    series =
      groupBy.length === 0
        ? [{ id: '__all', label: t('words.all'), sourceGuids: filtered }]
        : buildSurveyAwareColumns(groupBy, data, filtered, sourceMap, { includeSubtotals: true }).columns
    // Counted once over the filtered sources, as on screen: summing the
    // series would count subtotals and multiply-tagged documents twice.
    total = countWords(filtered.flatMap((g) => sourceTexts(data, g)), filter)
  }
  const seriesFreqs = series.map((s) => {
    if (s.codeGuid) return countWords(codedPassageTexts(data, s.sourceGuids, codeSets.get(s.codeGuid)!).passages.map((p) => p.text), filter)
    if (s.queryGuid) return countWords(queryPassageTexts(data, queryRuns.get(s.queryGuid)!.results).passages.map((p) => p.text), filter)
    const sd = columnData(s, data)
    return countWords(s.sourceGuids.flatMap((g) => sourceTexts(sd, g)), filter)
  })
  const ranked = Array.from(total.entries()).sort((a, b) => b[1] - a[1]).slice(0, wordCount)
  if (ranked.length === 0) return `<div class="empty">${escHtml(t('reports.noWords'))}</div>`

  const single = series.length === 1
  const thead = single
    ? `<tr><th class="rowhead">${escHtml(t('words.word'))}</th><th>${escHtml(t('words.frequency'))}</th></tr>`
    : `<tr><th class="rowhead">${escHtml(t('words.word'))}</th>${series.map((s) => colHead(s.label, series.length + 1)).join('')}${colHead(t('analysis.total'), series.length + 1)}</tr>`
  const body = ranked
    .map(([w, tot]) => {
      if (single) return `<tr><td class="rowhead">${escHtml(w)}</td><td>${formatNumber(tot)}</td></tr>`
      const cells = series.map((_, j) => { const c = seriesFreqs[j].get(w) || 0; return `<td class="${c === 0 ? 'zero' : ''}">${formatNumber(c)}</td>` }).join('')
      return `<tr><td class="rowhead">${escHtml(w)}</td>${cells}<td>${formatNumber(tot)}</td></tr>`
    })
    .join('')
  const table = wrapTable(`<thead>${thead}</thead><tbody>${body}</tbody>`, single ? 1 : series.length)

  // Optional visualisations, matching the entry count of the table.
  let maxFreq = 1
  for (const [w] of ranked) for (const fm of seriesFreqs) maxFreq = Math.max(maxFreq, fm.get(w) || 0)
  let viz = ''
  if (options.barChart) viz += `<div class="report-wf-viz">${wordBarChartSvg(ranked, series, seriesFreqs, maxFreq)}</div>`
  if (options.wordCloud) viz += `<div class="report-wf-viz">${wordCloudSvg(ranked, maxFreq)}</div>`
  return (showsTable(config, options) ? table : '') + viz
}

// ── Word Combinations (phrases, associations or word tree) ────────────────────

const COMBINATION_ROWS = 30

function wordCombinationsHtml(config: any): string {
  const cfg = { ...defaultCombinationsConfig(), ...config }
  const { data, docFilter } = scopedData('word-combinations', config)
  const filtered = filteredSourcesOf(data, docFilter)
  const known = new Set(data.codes.map((c) => c.guid))
  const codeSets = new Map<string, Set<string>>()
  for (const g of cfg.codeGuids as string[]) if (known.has(g)) codeSets.set(g, codeSet(data.codes, g, cfg.includeSubcodes))
  if (cfg.textSource === 'coded' && codeSets.size === 0) return `<div class="empty">${escHtml(t('reports.noCodes'))}</div>`
  const queryRuns = runQueries(cfg.textSource === 'query' ? cfg.queryGuids : [])
  if (cfg.textSource === 'query' && queryRuns.size === 0) return `<div class="empty">${escHtml(t('reports.noQueries'))}</div>`
  const { passages } = combinationsPassages(data, filtered, cfg.textSource, codeSets, queryRuns)
  const texts = passages.map((p) => p.text)
  const filter = wordFilter(cfg.includeWords, cfg.excludeWords)

  if (cfg.view === 'tree') {
    const focus = effectiveFocus(cfg.focusWord, passages, filter)
    if (!focus) return `<div class="empty">${escHtml(t('reports.noWords'))}</div>`
    const tree = buildWordTree(passages, focus)
    const intro = `<div class="report-note">${escHtml(t('combos.appearsTimes', { word: focus, count: tree.count }))}.</div>`
    if (tree.count === 0) return intro
    return intro + `<div class="report-wf-viz">${wordTreeSvg(layoutWordTree(tree), {
      text: WF_TEXT,
      line: WF_BORDER
    })}</div>`
  }

  if (cfg.view === 'associations') {
    const focus = effectiveFocus(cfg.focusWord, passages, filter)
    if (!focus) return `<div class="empty">${escHtml(t('reports.noWords'))}</div>`
    const result = wordAssociations(texts, focus, filter, Math.max(1, cfg.minTogether))
    const intro = `<div class="report-note">${escHtml(t('combos.appearsInSentences', { word: focus, n: result.focusSentences, count: result.sentences }))}.</div>`
    if (result.rows.length === 0) return intro + `<div class="empty">${escHtml(t('reports.noAssociated'))}</div>`
    const body = result.rows
      .slice(0, COMBINATION_ROWS)
      .map((r) => `<tr><td class="rowhead">${escHtml(r.word)}</td><td>${formatNumber(r.together)}</td><td>${formatPercent(r.share * 100)}</td><td>${formatFixed(r.g2, 1)}</td></tr>`)
      .join('')
    return intro + wrapTable(`<thead><tr><th class="rowhead">${escHtml(t('words.word'))}</th><th>${escHtml(t('combos.together'))}</th><th>${escHtml(t('combos.pctOfSentences'))}</th><th>G\u00B2</th></tr></thead><tbody>${body}</tbody>`, 3)
  }

  const phrases = countPhrases(texts, phraseLengthOf(cfg.phraseLength), filter, Math.max(1, cfg.minCount))
  if (phrases.length === 0) return `<div class="empty">${escHtml(t('reports.noRepeated'))}</div>`
  if (cfg.phraseDisplay === 'network') {
    const net = buildPhraseNetwork(phrases, filter.exclude)
    if (net.links.length === 0) return `<div class="empty">${escHtml(t('reports.noJoin'))}</div>`
    const shown = net.phraseCount === phrases.length ? t('combos.phraseCount', { count: phrases.length }) : t('combos.commonestOf', { n: net.phraseCount, count: phrases.length })
    const intro = `<div class="report-note">${escHtml(t('reports.networkNote', { shown }))}</div>`
    return intro + `<div class="report-wf-viz">${phraseNetworkSvg(layoutPhraseNetwork(net), {
      text: WF_TEXT,
      line: WF_BORDER,
      node: hslToRgb(WF_ACCENT_HSL.h, WF_ACCENT_HSL.s, WF_ACCENT_HSL.l),
      background: '#fff'
    })}</div>`
  }
  const body = phrases
    .slice(0, COMBINATION_ROWS)
    .map((p) => `<tr><td class="rowhead">${escHtml(p.phrase)}</td><td>${formatNumber(p.count)}</td></tr>`)
    .join('')
  return wrapTable(`<thead><tr><th class="rowhead">${escHtml(t('combos.phrase'))}</th><th>${escHtml(t('words.count'))}</th></tr></thead><tbody>${body}</tbody>`, 1)
}

// ── Framework Matrix (rows × codes of free-text summaries) ───────────

function summaryMatrixHtml(config: any): string {
  const codeGuids: string[] = config?.codeGuids ?? []
  const rowEntries = config?.rows ?? []
  if (codeGuids.length === 0 || rowEntries.length === 0) return `<div class="empty">${escHtml(t('reports.noRowsOrCodes'))}</div>`
  const data = buildAnalysisInitData('framework-matrix')
  const summaries: Record<string, string> = config?.summaries ?? {}
  // Expand every group: the exported report should carry every summary,
  // whatever happens to be collapsed on screen.
  const rows = buildDisplayRows(data, { rows: rowEntries, codeGuids, summaries, collapsed: [] }, { expandAll: true })
  const codeMap = new Map(data.codes.map((c) => [c.guid, c]))
  const head = `<tr><th style="width:22%"></th>${codeGuids
    .map((cg) => {
      const c = codeMap.get(cg)
      return `<th><span class="dot" style="background:${escHtml(c?.color || '#888')}"></span>${escHtml(c?.name ?? t('framework.deletedCode'))}</th>`
    })
    .join('')}</tr>`
  const body = rows
    .map((r) => {
      const cells = codeGuids.map((cg) => `<td>${escHtml(summaries[summaryKey(r.key, cg)] ?? '')}</td>`).join('')
      // Indent with padding (not a spacer) so wrapped labels stay indented.
      return `<tr${r.isGroup ? ' class="group"' : ''}><td class="rowname${r.orphanOf ? ' orphan' : ''}" style="padding-inline-start:${6 + r.depth * 14}px">${escHtml(fullLabel(r))}</td>${cells}</tr>`
    })
    .join('')
  return `<table class="report-summary"><thead>${head}</thead><tbody>${body}</tbody></table>`
}

// ── Inter-coder Agreement (from the saved snapshot) ──────────────────

/** The coders' files usually aren't part of this project, so the report
 *  shows the results as they were when the analysis was last saved. */
function intercoderHtml(config: any): string {
  const snap = config?.snapshot as IntercoderSnapshot | undefined
  if (!snap || snap.codes.length === 0) return `<div class="empty">${escHtml(t('intercoder.reportEmpty'))}</div>`
  // As last shown: by pair, or by coder.
  const cols = metricColumns(snap.measure, snap.coders.length, config?.view === 'coders' ? 'coders' : 'pairs')
  const head1 = `<tr><th class="rowhead" rowspan="2">${escHtml(t('intercoder.code'))}</th>${headerGroups(snap, cols).map((g) => `<th${g.span > 1 ? ` colspan="${g.span}"` : ''}>${escHtml(g.label)}</th>`).join('')}</tr>`
  const head2 = `<tr>${cols.map((c) => `<th>${escHtml(metricLabel(c.metric))}</th>`).join('')}</tr>`
  const body = tableRows(snap, new Set())
    // The overall row is the table's total, styled as the other tools' Total rows.
    .map((r) => `<tr${r.kind === 'overall' ? ' class="total"' : ''}><td class="rowhead">${escHtml(r.label)}</td>${cols.map((c) => {
      const v = metricValue(r.cell, c, snap.measure)
      const d = alphaChange(r.cell, c, snap.measure)
      return `<td${v === null ? ' class="zero"' : ''}>${escHtml(formatMetric(v, c.metric))}${d === null ? '' : ` (${escHtml(formatChange(d))})`}</td>`
    }).join('')}</tr>`)
    .join('')
  const notes = settingsRows(snap).map(([k, v]) => `${escHtml(k)}: ${escHtml(v)}`).join('<br>')
  return wrapTable(`<thead>${head1}${head2}</thead><tbody>${body}</tbody>`, cols.length) + `<div class="report-note">${notes}</div>`
}

/** Render one analysis item: regenerate its table fresh, or a short
 *  placeholder for tools not yet implemented / deleted analyses. */
// ── Relationship Map (static SVG snapshot) ─────────────────────────

/** Render a saved Relationship Map to an inline SVG scaled to the page
 *  width, via the same headless exporter as the tool's "Export SVG". */
function relationshipMapHtml(config: any): string {
  const svg = buildExportSvg(config?.elements ?? [], config?.connections ?? [], config?.freeTexts ?? [])
  return `<div class="report-map">${svg}</div>`
}

export function renderAnalysisItemHtml(
  item: Extract<ReportItem, { kind: 'analysis' }>,
  anchor: string,
  prefix = ''
): string {
  const sa = useProjectStore.getState().savedAnalyses?.find((a) => a.guid === item.refGuid)
  const toolLabel = TOOL_REGISTRY[item.toolType]?.label ?? t('reports.analysis')
  if (!sa) {
    return `<div class="report-block" id="${anchor}"><div class="report-item-head">${prefix}${escHtml(toolLabel)}</div><div class="empty">${escHtml(t('reports.deletedAnalysis'))}</div></div>`
  }
  const head = `<div class="report-item-head">${prefix}${escHtml(t('reports.headWith', { kind: toolLabel, name: sa.name }))}</div>`
  let inner: string
  try {
    switch (sa.toolType) {
      case 'codes-in-documents':
        inner = codesInDocumentsHtml(sa.config, item.options)
        break
      case 'framework-matrix':
        inner = summaryMatrixHtml(sa.config)
        break
      case 'results-in-documents':
        inner = resultsInDocumentsHtml(sa.config, item.options)
        break
      case 'code-frequencies':
        inner = codeFrequenciesHtml(sa.config, item.options)
        break
      case 'code-cooccurrences':
        inner = codeCoOccurrencesHtml(sa.config, item.options)
        break
      case 'code-orders':
        inner = codeOrdersHtml(sa.config, item.options)
        break
      case 'word-frequencies':
        inner = wordFrequenciesHtml(sa.config, item.options)
        break
      case 'word-combinations':
        inner = wordCombinationsHtml(sa.config)
        break
      case 'relationship-map':
        inner = relationshipMapHtml(sa.config)
        break
      case 'intercoder-agreement':
        inner = intercoderHtml(sa.config)
        break
      default:
        inner = `<div class="empty">${escHtml(t('reports.comingSoon', { name: sa.name, tool: toolLabel }))}</div>`
    }
  } catch {
    inner = `<div class="empty">${escHtml(t('reports.couldNotRegenerate'))}</div>`
  }
  return `<div class="report-block" id="${anchor}">${head}${inner}</div>`
}
