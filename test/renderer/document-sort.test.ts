import { describe, expect, it } from 'vitest'
import { sortForPane } from '../../src/renderer/utils/document-sort'
import type { NameSort } from '../../src/renderer/utils/pane-sort'

const docs = ['Interview 10', 'ben', 'Ana', 'Interview 2'].map((name) => ({ name }))
const order = (sort: NameSort) => sortForPane(docs, () => null, sort, {}).map((d) => d.name)

describe('sorting the Documents pane', () => {
  it('sorts by name both ways, whatever the case, numbers by value', () => {
    expect(order('alphabetical')).toEqual(['Ana', 'ben', 'Interview 2', 'Interview 10'])
    expect(order('reverse')).toEqual(['Interview 10', 'Interview 2', 'ben', 'Ana'])
  })
  it('leaves the project order alone', () => {
    expect(order('manual')).toEqual(['Interview 10', 'ben', 'Ana', 'Interview 2'])
    expect(docs[0].name).toBe('Interview 10')
  })
  it('gives one folder an order of its own', () => {
    const folderOf = (d: { name: string }) => (d.name.startsWith('Interview') ? 'Interviews' : null)
    const within = (inFolder: boolean) => sortForPane(docs, folderOf, 'manual', { Interviews: 'alphabetical' }).filter((d) => !!folderOf(d) === inFolder).map((d) => d.name)
    expect(within(true)).toEqual(['Interview 2', 'Interview 10'])
    expect(within(false)).toEqual(['ben', 'Ana'])
  })
})
