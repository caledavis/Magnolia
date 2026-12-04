/**
 * Reports — regenerate a saved query's results into HTML for the report
 * PDF. The query is re-run through the query engine against fresh init
 * data at export time (no stale data) and rendered as matches grouped by
 * document, mirroring the Query Results export.
 */
import { groupByDocument } from '../QueryResultViewer/QueryResultsBody'
import { escHtml } from '../../utils/pdf-export'
import { useQueryStore, runQueryLive } from '../../stores/query-store'
import { surveyCellCitation } from './report-survey-cite'
import { t } from '../../i18n'
import { useDocumentStore } from '../../stores/document-store'
import { buildResultsMapData, type ResultsMapData } from '../Geo/results-map-data'
import type { DocAsset } from './report-export'

export const REPORT_QUERY_CSS = `
  .report-query .report-query-meta { font-size: 10px; color: #666; margin: 0 0 8px 0; }
  .report-query .doc-group { margin-bottom: 12px; }
  .report-query h3.q-doc { font-size: 12px; margin: 0 0 5px; padding: 3px 8px; background: #f3f4f6; border-radius: 4px; font-weight: 600; break-after: avoid; page-break-after: avoid; }
  .report-query h3.q-doc .count { font-weight: 400; color: #666; font-size: 10px; }
  .report-query .q-result { padding: 4px 8px 4px 14px; border-bottom: 1px solid #eee; break-inside: avoid; page-break-inside: avoid; }
  .report-query .q-cite { font-size: 9.5px; color: #666; margin-bottom: 3px; }
  .report-query .codes { margin-bottom: 3px; }
  .report-query .code-badge { display: inline-block; font-size: 9px; padding: 1px 6px; margin-inline-end: 4px; background: #f3f4f6; border-radius: 3px; }
  .report-query .context { white-space: pre-wrap; font-size: 10.5px; unicode-bidi: plaintext; }
  .report-query .match { color: #222; }
  .report-query .q-map { margin: 0 0 12px; break-inside: avoid; page-break-inside: avoid; }
  .report-query .q-map img { display: block; width: 100%; border: 1px solid #ddd; border-radius: 4px; }
  .report-query .q-map-counts { font-size: 10px; color: #444; margin: 0 0 4px; }
  .report-query .q-map-credit { font-size: 8.5px; color: #888; margin-top: 2px; text-align: end; }
`

/** A query's map is this tall for its width. */
export const QUERY_MAP_ASPECT = 0.6

/** The data's credit under a map: names, not words to translate. */
const MAP_CREDIT = '© OpenStreetMap contributors, OpenFreeMap'

/** What a saved query's map shows (its results' places), or null when the
 *  query is gone or can't run. */
export function queryMapData(refGuid: string): ResultsMapData | null {
  const sq = useQueryStore.getState().savedQueries.find((q) => q.guid === refGuid)
  if (!sq?.query) return null
  try {
    return buildResultsMapData(runQueryLive(sq.query).results, useDocumentStore.getState().sources, sq.name)
  } catch {
    return null
  }
}

/** The key a query's map picture is kept under: what it shows, so a map
 *  is drawn again when (and only when) that changes. */
export function queryMapKey(data: ResultsMapData): string {
  const s = JSON.stringify(data.places.map((p) => [p.lat, p.lon, p.documents.length]))
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0
  return `map:${h.toString(36)}:${s.length}`
}

/** A query's map, with how many results have a location (from `assets`,
 *  drawn beforehand: report-export's resolveQueryMaps). */
function renderQueryMap(data: ResultsMapData, assets: Map<string, DocAsset>): string {
  const counts = `${escHtml(t('geo.resultsMap.with', { count: data.withLocation }))} · ${escHtml(t('geo.resultsMap.without', { count: data.withoutLocation }))}`
  const asset = assets.get(queryMapKey(data))
  const picture = asset?.kind === 'map' && asset.dataUrl
    ? `<img src="${asset.dataUrl}" alt="${escHtml(t('geo.resultsMap.mapLabel'))}"><div class="q-map-credit">${escHtml(MAP_CREDIT)}</div>`
    : `<div class="empty">${escHtml(t('reports.mapUnavailable'))}</div>`
  return `<div class="q-map"><div class="q-map-counts">${counts}</div>${picture}</div>`
}

/** Render a saved-query item: re-run it and render the matches, or a
 *  short placeholder if the query was deleted / is empty. */
/** `mapAssets`: show the query's map too (its picture drawn beforehand). */
export function renderQueryItemHtml(refGuid: string, anchor: string, prefix = '', mapAssets?: Map<string, DocAsset>): string {
  const sq = useQueryStore.getState().savedQueries.find((q) => q.guid === refGuid)
  if (!sq?.query) {
    return `<div class="report-block" id="${anchor}"><div class="report-item-head">${prefix}${escHtml(t('reports.query'))}</div><div class="empty">${escHtml(t('reports.deletedQuery'))}</div></div>`
  }

  // The same run as the Query panel's (runQueryLive): the whole project,
  // the code tree for "include subcodes", tags with their survey cells,
  // the document filter resolved live. A report's own trimmed copies of
  // these once found only the parent code's passages.
  let results
  try {
    results = runQueryLive(sq.query).results
  } catch {
    return `<div class="report-block" id="${anchor}"><div class="report-item-head">${prefix}${escHtml(t('reports.headWith', { kind: t('reports.query'), name: sq.name }))}</div><div class="empty">${escHtml(t('reports.couldNotRunQuery'))}</div></div>`
  }

  const groups = groupByDocument(results)
  const meta = escHtml(t('results.matchesInDocs', { matches: t('results.matchCount', { count: results.length }), documents: t('results.documentCount', { count: groups.length }) }))

  let body = `<div class="report-block report-query" id="${anchor}"><div class="report-item-head">${prefix}${escHtml(t('reports.headWith', { kind: t('reports.query'), name: sq.name }))}</div>`
  body += `<div class="report-query-meta">${meta}</div>`
  if (mapAssets) body += renderQueryMap(buildResultsMapData(results, useDocumentStore.getState().sources, sq.name), mapAssets)
  if (results.length === 0) {
    body += `<div class="empty">${escHtml(t('reports.noMatches'))}</div>`
  }
  for (const group of groups) {
    body += `<div class="doc-group"><h3 class="q-doc">${escHtml(group.sourceName)} <span class="count">(${escHtml(t('results.matchCount', { count: group.results.length }))})</span></h3>`
    for (const r of group.results) {
      const codes = r.matchedCodes
        .map((c) => `<span class="code-badge" style="border-inline-start:3px solid ${c.color || '#888'}">${escHtml(c.name)}</span>`)
        .join(' ')
      body += '<div class="q-result">'
      if (r.surveyCell) {
        // Survey matches cite the respondent + question, the same shared
        // way survey quotes do (the doc-group header already names the
        // survey, so the leading separator is dropped here).
        const cite = surveyCellCitation(r.sourceGuid, r.surveyCell)
        if (cite) body += `<div class="q-cite">${cite.replace(/^ · /, '')}</div>`
      }
      if (codes) body += `<div class="codes">${codes}</div>`
      const ctxB = r.contextBefore || ''
      const ctxA = r.contextAfter || ''
      body += '<div class="context">'
      body += `<span class="muted">${ctxB ? '…' + escHtml(ctxB) : ''}</span>`
      body += `<span class="match">${escHtml(r.matchedText || '')}</span>`
      body += `<span class="muted">${ctxA ? escHtml(ctxA) + '…' : ''}</span>`
      body += '</div></div>'
    }
    body += '</div>'
  }
  body += '</div>'
  return body
}
