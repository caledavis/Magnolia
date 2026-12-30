import { beforeEach, describe, expect, it } from 'vitest'
import type { DocumentFolder, TextSource } from '../../src/renderer/models/types'
import { useDocumentStore } from '../../src/renderer/stores/document-store'
import { useProjectStore } from '../../src/renderer/stores/project-store'

const doc = (name: string, sourceType?: string) => ({ guid: name, name, sourceType, selections: [] }) as unknown as TextSource
const folder = (name: string, parentGuid: string | null = null, kind?: 'notebook') => ({ guid: name, name, parentGuid, kind }) as DocumentFolder
const docs = () => useDocumentStore.getState().sources.map((s) => s.name)
const folders = () => useDocumentStore.getState().folders.map((f) => f.name)
const sort = useDocumentStore.getState().sortDocuments

beforeEach(() => {
  useDocumentStore.setState({
    sources: [doc('Interview 10'), doc('ben'), doc('note z', 'note'), doc('Ana'), doc('note a', 'note'), doc('Interview 2')],
    folders: [folder('Interviews'), folder('Wave 2', 'Interviews'), folder('Diary', null, 'notebook'), folder('Wave 1', 'Interviews')],
    sourceFolder: { 'Interview 10': 'Interviews', 'Interview 2': 'Interviews', 'note z': 'Diary', 'note a': 'Diary' }
  })
  useProjectStore.setState({ isDirty: false })
})

describe('sorting documents', () => {
  it('sorts documents and folders within each folder, numbers by value, and leaves notes', () => {
    sort('alphabetical')
    expect(docs()).toEqual(['Interview 2', 'Ana', 'note z', 'ben', 'note a', 'Interview 10'])
    expect(folders()).toEqual(['Diary', 'Wave 1', 'Interviews', 'Wave 2'])
    expect(useProjectStore.getState().isDirty).toBe(true)
  })
  it('sorts in reverse', () => {
    sort('reverse')
    expect(docs()).toEqual(['Interview 10', 'ben', 'note z', 'Ana', 'note a', 'Interview 2'])
  })
  it('sorts one folder only', () => {
    sort('alphabetical', 'Interviews')
    expect(docs()).toEqual(['Interview 2', 'ben', 'note z', 'Ana', 'note a', 'Interview 10'])
    expect(folders()).toEqual(['Interviews', 'Wave 1', 'Diary', 'Wave 2'])
  })
  it('is no change at all when they are already in that order', () => {
    sort('alphabetical')
    const { sources, folders } = useDocumentStore.getState()
    useProjectStore.setState({ isDirty: false })
    sort('alphabetical')
    expect(useDocumentStore.getState().sources).toBe(sources)
    expect(useDocumentStore.getState().folders).toBe(folders)
    expect(useProjectStore.getState().isDirty).toBe(false)
  })
})
