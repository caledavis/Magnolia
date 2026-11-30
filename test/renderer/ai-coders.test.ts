import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { formatDate, formatDateTime, i18n } from '../../src/renderer/i18n'
import { useAiStore, type AiProposal } from '../../src/renderer/stores/ai-store'
import { useCodeStore } from '../../src/renderer/stores/code-store'
import { useDocumentStore } from '../../src/renderer/stores/document-store'
import { usePreferencesStore } from '../../src/renderer/stores/preferences-store'
import { useProjectStore } from '../../src/renderer/stores/project-store'
import { addedByLine, approve } from '../../src/renderer/utils/ai/apply'
import { appName } from '../../src/renderer/utils/ai/apps'
import { aiCodingGuids } from '../../src/renderer/utils/ai/ai-codings'
import type { AiChange } from '../../src/renderer/utils/ai/tools'

const SOURCE = '40000000-0000-0000-0000-000000000001'
const TEXT = 'Diet and health.'

function propose(change: AiChange): AiProposal {
  return { id: crypto.randomUUID(), chatId: 'app:s', change, reason: '', status: 'pending', createdAt: new Date().toISOString(), model: 'Claude Desktop' }
}

beforeEach(() => {
  useAiStore.getState().clearAll()
  useCodeStore.getState().clearAll()
  useDocumentStore.getState().clearAll()
  useProjectStore.setState({ users: [] })
  usePreferencesStore.setState({ userName: '' })
  useDocumentStore.setState({
    sources: [{ guid: SOURCE, name: 'Interview.txt', sourceType: 'text', selections: [] } as never],
    sourceContents: { [SOURCE]: TEXT }
  })
})

afterEach(() => { void i18n.changeLanguage('en') })

/** Approve a new code and a coding with it; the coding's coder. */
function approveCodeAndCoding(description?: string) {
  const code = propose({ type: 'newCode', ref: 'N1', name: 'Diet', description })
  const coding = propose({ type: 'addCoding', sourceGuid: SOURCE, start: 0, end: 4, codeRef: 'N1', text: 'Diet' })
  useAiStore.setState({ proposals: [code, coding] })
  expect(approve([code.id, coding.id])).toEqual({ applied: 2, failed: 0 })
  const sel = useDocumentStore.getState().sources[0].selections[0]
  const coder = useProjectStore.getState().users.find((u) => u.guid === sel.codings[0].creatingUser)
  return { sel, coder, diet: useCodeStore.getState().flatCodes().find((c) => c.name === 'Diet')! }
}

describe('codings an AI app proposed', () => {
  it('are made by a coder named for the person who approved them and the app', () => {
    usePreferencesStore.setState({ userName: 'Dr Cale Davis' })
    const { coder } = approveCodeAndCoding()
    expect(coder?.name).toBe('Dr Cale Davis (AI: Claude Desktop)')
    expect(useAiStore.getState().coders).toEqual([coder!.guid])
    expect(useAiStore.getState().projectAi().coders).toEqual([coder!.guid])
  })

  it('are made by "AI (app)" while the person has no name set', () => {
    expect(approveCodeAndCoding().coder?.name).toBe('AI (Claude Desktop)')
  })

  it('reuse the coder next time, but not a person who happens to have its name', () => {
    usePreferencesStore.setState({ userName: 'Dr Cale Davis' })
    useProjectStore.setState({ users: [{ guid: 'PERSON', name: 'Dr Cale Davis (AI: Claude Desktop)' }] })
    const first = approveCodeAndCoding().coder!
    expect(first.guid).not.toBe('PERSON')
    const again = propose({ type: 'addCoding', sourceGuid: SOURCE, start: 9, end: 15, codeGuid: useCodeStore.getState().flatCodes()[0].guid, text: 'health' })
    useAiStore.setState((s) => ({ proposals: [...s.proposals, again] }))
    approve([again.id])
    const users = useProjectStore.getState().users
    expect(users.filter((u) => u.name === first.name)).toHaveLength(2)
    expect(useAiStore.getState().coders).toEqual([first.guid])
  })

  it('are told apart from the user\'s own codings by their coder', () => {
    const { sel, coder } = approveCodeAndCoding()
    const mine = { codings: [{ guid: 'MINE', codeGuid: 'X', creatingUser: 'SOMEONE' }] }
    expect([...aiCodingGuids([sel, mine], [coder!.guid])]).toEqual([sel.codings[0].guid])
    expect(aiCodingGuids([sel], []).size).toBe(0)
  })
})

describe('a new code an AI app proposed', () => {
  it('says in its description which app added it, and when', () => {
    const { diet } = approveCodeAndCoding('What people eat.')
    expect(diet.description).toMatch(/^What people eat\.\n\n\[Added by Claude Desktop on .+ at .+\]$/)
  })

  it('has only that line when the app gave no description', () => {
    expect(approveCodeAndCoding().diet.description).toMatch(/^\[Added by Claude Desktop on .+\]$/)
  })

  it('writes the date in full, in the interface language and the region\'s order', () => {
    const when = new Date(2026, 10, 30, 14, 5)
    const date = () => formatDate(when, { day: '2-digit', month: 'long', year: 'numeric' })
    const time = () => formatDateTime(when, { hour: '2-digit', minute: '2-digit' })
    expect(date()).toMatch(/30/)
    expect(date()).toMatch(/November/)
    expect(addedByLine('Claude Desktop', when)).toBe(`[Added by Claude Desktop on ${date()} at ${time()}]`)
    void i18n.changeLanguage('de')
    expect(date()).toBe('30. November 2026')
    expect(addedByLine('Claude Desktop', when)).toBe(`[Hinzugefügt von Claude Desktop am 30. November 2026 um ${time()}]`)
  })
})

describe("an AI app's name", () => {
  it('is plain words on one line, however the app describes itself', () => {
    expect(appName('claude-ai')).toBe('Claude Desktop')
    expect(appName('[Click](javascript:alert(1))')).toBe('Click javascript:alert 1')
    expect(appName('My\nApp <b>x</b>')).toBe('My App b x /b')
    expect(Array.from(appName('a'.repeat(100)))).toHaveLength(40)
    expect(appName('  \u0000 ')).toBe('An AI app')
  })
})
