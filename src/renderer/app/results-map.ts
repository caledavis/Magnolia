/**
 * The main window's side of the Results Map window: opening it (Show Map,
 * from Query Results in the pane or popped out), and keeping it up to date
 * with where the current results' documents come from.
 */
import { useEffect, useRef } from 'react'
import { create } from 'zustand'
import { t } from '../i18n'
import { useQueryStore } from '../stores/query-store'
import { useDocumentStore } from '../stores/document-store'
import { useCodeStore } from '../stores/code-store'
import { useTagStore } from '../stores/tag-store'
import { describeQuery } from './query-description'
import { buildResultsMapData, type ResultsMapData } from '../components/Geo/results-map-data'

/** What the map shows now. */
function resultsMapData(): ResultsMapData {
  const qs = useQueryStore.getState()
  const sources = useDocumentStore.getState().sources
  const q = qs.isActive ? qs.currentQuery : null
  const saved = q ? qs.savedQueries.find((sq) => JSON.stringify(sq.query) === JSON.stringify(q)) : undefined
  const name = !q
    ? t('geo.resultsMap.title')
    : saved?.name ?? describeQuery(q, useCodeStore.getState().findCode, sources, useTagStore.getState().tags)
  const theme = document.documentElement.getAttribute('data-theme') || ''
  return buildResultsMapData(qs.isActive ? qs.results : [], sources, name, theme)
}

export const useResultsMapStore = create<{ open: boolean; show: () => void; closed: () => void }>((set) => ({
  open: false,
  show: () => {
    window.api.openResultsMapWindow(resultsMapData())
    set({ open: true })
  },
  closed: () => set({ open: false })
}))

/** A document whose results the Query Results pane should scroll to (the
 *  Results Map's document names). `seq` counts asks, so the same document
 *  asked for again scrolls again. */
export const useQueryResultsReveal = create<{ target: { guid: string; seq: number } | null; reveal: (guid: string) => void }>((set, get) => ({
  target: null,
  reveal: (guid) => set({ target: { guid, seq: (get().target?.seq ?? 0) + 1 } })
}))

/** Act on the Results Map: a document's name clicked shows its results in
 *  Query Results, popped out (that window comes to the front) or in the
 *  pane (opened if closed, the main window to the front). */
export function useResultsMapMessages(poppedOut: boolean, openPane: () => void): void {
  const latest = useRef({ poppedOut, openPane })
  latest.current = { poppedOut, openPane }
  useEffect(() => window.api.onResultsMapAction(({ action, payload }) => {
    if (action !== 'show-document') return
    if (latest.current.poppedOut) {
      window.api.revealInQueryResultsWindow(payload)
    } else {
      latest.current.openPane()
      window.api.focusMainWindow()
      useQueryResultsReveal.getState().reveal(payload)
    }
  }), [])
}

/** While the Results Map is open, send it the results' places whenever the
 *  query, its results, or the documents (and their locations) change. */
export function useResultsMapUpdates(): void {
  const open = useResultsMapStore((s) => s.open)
  const results = useQueryStore((s) => s.results)
  const isActive = useQueryStore((s) => s.isActive)
  const currentQuery = useQueryStore((s) => s.currentQuery)
  const savedQueries = useQueryStore((s) => s.savedQueries)
  const sources = useDocumentStore((s) => s.sources)

  useEffect(() => window.api.onResultsMapClosed(() => useResultsMapStore.getState().closed()), [])

  useEffect(() => {
    if (open) window.api.updateResultsMapWindow(resultsMapData())
  }, [open, results, isActive, currentQuery, savedQueries, sources])
}
