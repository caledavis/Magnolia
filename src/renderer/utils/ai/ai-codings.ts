/**
 * Which codings an AI coder made (approved in the AI Assistance Viewer;
 * see apply.ts aiCoder), for the sparkle beside their code names in the
 * document margins.
 */
import { useMemo } from 'react'
import { useAiStore } from '../../stores/ai-store'
import type { PlainTextSelection } from '../../models/types'

const NONE: string[] = []

/** The guids of the codings in `selections` made by one of the project's
 *  AI coders. */
export function aiCodingGuids(selections: readonly Pick<PlainTextSelection, 'codings'>[], coders: readonly string[]): Set<string> {
  const out = new Set<string>()
  if (coders.length === 0) return out
  const ai = new Set(coders)
  for (const sel of selections) {
    for (const c of sel.codings) if (c.creatingUser && ai.has(c.creatingUser)) out.add(c.guid)
  }
  return out
}

export function useAiCodings(selections: readonly Pick<PlainTextSelection, 'codings'>[]): Set<string> {
  const coders = useAiStore((s) => s.coders ?? NONE)
  return useMemo(() => aiCodingGuids(selections, coders), [selections, coders])
}
