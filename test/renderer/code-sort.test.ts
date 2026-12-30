import { beforeEach, describe, expect, it } from 'vitest'
import type { Code } from '../../src/renderer/models/types'
import { useCodeStore } from '../../src/renderer/stores/code-store'
import { useProjectStore } from '../../src/renderer/stores/project-store'
import { flattenCodes } from '../../src/renderer/utils/code-tree'
import type { PaneSort } from '../../src/renderer/utils/pane-sort'

const code = (name: string, children: Code[] = []): Code => ({ guid: name, name, isCodable: true, color: '#888888', children })

const tree = [code('Money', [code('Rent'), code('Debt'), code('bills')]), code('wellbeing'), code('Belonging'), code('Theme 10'), code('Theme 2')]
const counts = new Map([['Money', 1], ['Debt', 2], ['Rent', 5], ['wellbeing', 3], ['Belonging', 3]])
const names = () => flattenCodes(useCodeStore.getState().codes).map((c) => c.name)
const order = (sort: PaneSort, parent?: string) => {
  useCodeStore.getState().sortCodes(sort, counts, parent)
  return names()
}

beforeEach(() => {
  useCodeStore.setState({ codes: tree })
  useProjectStore.setState({ isDirty: false })
})

describe('sorting codes', () => {
  it('sorts alphabetically at every level, whatever the case, numbers by value', () => {
    expect(order('alphabetical')).toEqual(['Belonging', 'Money', 'bills', 'Debt', 'Rent', 'Theme 2', 'Theme 10', 'wellbeing'])
    expect(useProjectStore.getState().isDirty).toBe(true)
  })
  it('sorts in reverse', () => {
    expect(order('reverse')).toEqual(['wellbeing', 'Theme 10', 'Theme 2', 'Money', 'Rent', 'Debt', 'bills', 'Belonging'])
  })
  it('sorts by each code\'s own count, then alphabetically', () => {
    expect(order('frequency')).toEqual(['Belonging', 'wellbeing', 'Money', 'Rent', 'Debt', 'bills', 'Theme 2', 'Theme 10'])
  })
  it('sorts one code\'s direct subcodes only', () => {
    expect(order('alphabetical', 'Money')).toEqual(['Money', 'bills', 'Debt', 'Rent', 'wellbeing', 'Belonging', 'Theme 10', 'Theme 2'])
    useCodeStore.setState({ codes: [code('A', [code('C', [code('z'), code('y')]), code('B')])] })
    expect(order('alphabetical', 'A')).toEqual(['A', 'B', 'C', 'z', 'y'])
    expect(order('alphabetical', 'C')).toEqual(['A', 'B', 'C', 'y', 'z'])
  })
  it('is no change at all when the codes are already in that order', () => {
    order('alphabetical')
    const sorted = useCodeStore.getState().codes
    useProjectStore.setState({ isDirty: false })
    order('alphabetical')
    order('alphabetical', 'Money')
    expect(useCodeStore.getState().codes).toBe(sorted)
    expect(useProjectStore.getState().isDirty).toBe(false)
  })
  it('doesn\'t keep them sorted: a new or renamed code stays where it is', () => {
    order('alphabetical')
    useCodeStore.getState().addCode('Aardvark', '#888888')
    useCodeStore.getState().renameCode('Belonging', 'Zeal')
    expect(names()).toEqual(['Zeal', 'Money', 'bills', 'Debt', 'Rent', 'Theme 2', 'Theme 10', 'wellbeing', 'Aardvark'])
  })
})
