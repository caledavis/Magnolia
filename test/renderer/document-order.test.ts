import { beforeEach, describe, expect, it } from 'vitest'
import type { DocumentFolder, TextSource } from '../../src/renderer/models/types'
import { useDocumentStore } from '../../src/renderer/stores/document-store'
import { rowGuid, rowsByFolder } from '../../src/renderer/utils/document-order'

const doc = (name: string, sourceType?: string) => ({ guid: name, name, sourceType, selections: [] }) as unknown as TextSource
const folder = (name: string, parentGuid: string | null = null, kind?: 'notebook') => ({ guid: name, name, parentGuid, ...(kind && { kind }) }) as DocumentFolder
const store = useDocumentStore.getState
const listed = (parent: string | null = null) => (rowsByFolder(store()).get(parent) ?? []).map(rowGuid).join()

beforeEach(() => {
  useDocumentStore.setState({
    sources: [doc('a'), doc('x'), doc('b'), doc('n', 'note'), doc('c'), doc('y')],
    folders: [folder('F'), folder('N', null, 'notebook'), folder('G', 'F')],
    sourceFolder: { x: 'F', y: 'F', n: 'N' }
  })
})

describe('the order of documents and folders', () => {
  it('puts folders on top unless they have been moved', () => {
    expect(listed()).toBe('F,N,a,b,c')
    expect(listed('F')).toBe('G,x,y')
  })
  it('lets a document go above a folder, and a folder anywhere', () => {
    store().moveNear('b', 'F', 'before')
    expect(listed()).toBe('b,F,N,a,c')
    store().moveNear('F', 'c', 'after')
    expect(listed()).toBe('b,N,a,c,F')
    store().moveNear('F', 'a', 'before')
    expect(listed()).toBe('b,N,F,a,c')
    store().moveNear('F', 'N', 'before')
    expect(listed()).toBe('b,F,N,a,c')
    expect(listed('F')).toBe('G,x,y')
  })
  it('moves between folders to the exact place', () => {
    store().moveNear('a', 'G', 'before')
    expect([listed(), listed('F')]).toEqual(['F,N,b,c', 'a,G,x,y'])
    store().moveNear('G', 'b', 'after')
    expect([listed(), listed('F')]).toEqual(['F,N,b,G,c', 'a,x,y'])
  })
  it('keeps folders where they are when documents around them go or come', () => {
    store().moveNear('F', 'b', 'after')
    expect(listed()).toBe('N,a,b,F,c')
    store().removeSource('a')
    expect(listed()).toBe('N,b,F,c')
    store().moveSourceToFolder('b', 'F')
    expect(listed()).toBe('N,F,c')
    store().moveSourceToFolder('x', null)
    expect(listed()).toBe('N,F,x,c')
    store().addSource('new', '')
    expect(listed()).toMatch(/^N,F,x,c,/)
  })
  it('keeps the other folders where they are when one is deleted', () => {
    store().moveNear('N', 'b', 'after')
    expect(listed()).toBe('F,a,b,N,c')
    store().removeFolder('F')
    expect(listed().split(',').indexOf('N')).toBeGreaterThan(listed().split(',').indexOf('b'))
    expect(listed().split(',').indexOf('N')).toBeLessThan(listed().split(',').indexOf('c'))
  })
  it('refuses a folder inside itself or a notebook, and a note outside one', () => {
    const before = store().folders
    store().moveNear('F', 'G', 'after')
    store().moveNear('F', 'x', 'after')
    store().moveNear('F', 'n', 'after')
    store().moveNear('n', 'a', 'after')
    store().moveNear('a', 'n', 'after')
    expect(store().folders).toBe(before)
    expect(listed()).toBe('F,N,a,b,c')
  })
  it('sorting puts folders back on top', () => {
    store().moveNear('F', 'c', 'after')
    store().moveNear('G', 'y', 'after')
    store().sortDocuments('reverse', 'F')
    expect([listed(), listed('F')]).toEqual(['N,a,b,c,F', 'G,y,x'])
    store().sortDocuments('alphabetical')
    expect([listed(), listed('F')]).toEqual(['F,N,a,b,c', 'G,x,y'])
    expect(store().folders.every((f) => !('docsAbove' in f))).toBe(true)
  })
})
