/**
 * How many times each Query Builder tab has been asked to load the current
 * query afresh (Edit Query again, after another query or Find ran): its
 * builder starts over with it (InlineAnalysisTab keys the builder on it).
 * Not part of the project.
 */
import { create } from 'zustand'

export const useQueryBuilderReloads = create<{ counts: Record<string, number>; reload: (tabId: string) => void }>((set) => ({
  counts: {},
  reload: (tabId) => set((s) => ({ counts: { ...s.counts, [tabId]: (s.counts[tabId] ?? 0) + 1 } }))
}))
