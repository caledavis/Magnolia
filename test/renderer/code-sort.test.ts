import { describe, expect, it } from 'vitest'
import type { Code } from '../../src/renderer/models/types'
import { flattenCodes, parentGuidOf, sortCodeTree } from '../../src/renderer/utils/code-tree'
import type { PaneSort } from '../../src/renderer/utils/pane-sort'

const code = (name: string, children: Code[] = []): Code => ({ guid: name, name, isCodable: true, color: '#888888', children })

const tree = [code('Money', [code('Rent'), code('Debt'), code('bills')]), code('wellbeing'), code('Belonging'), code('Theme 10'), code('Theme 2')]
const counts = new Map([['Money', 1], ['Debt', 2], ['Rent', 5], ['wellbeing', 3], ['Belonging', 3]])
const order = (sort: PaneSort) => flattenCodes(sortCodeTree(tree, sort, counts)).map((c) => c.name)

describe('sorting the Codes pane', () => {
  it('leaves the project order alone', () => {
    const before = JSON.stringify(tree)
    order('alphabetical')
    expect(JSON.stringify(tree)).toBe(before)
    expect(sortCodeTree(tree, 'manual', counts)).toBe(tree)
  })
  it('sorts alphabetically at every level, whatever the case, numbers by value', () => {
    expect(order('alphabetical')).toEqual(['Belonging', 'Money', 'bills', 'Debt', 'Rent', 'Theme 2', 'Theme 10', 'wellbeing'])
  })
  it('sorts in reverse', () => {
    expect(order('reverse')).toEqual(['wellbeing', 'Theme 10', 'Theme 2', 'Money', 'Rent', 'Debt', 'bills', 'Belonging'])
  })
  it('sorts by each code\'s own count, then alphabetically', () => {
    expect(order('frequency')).toEqual(['Belonging', 'wellbeing', 'Money', 'Rent', 'Debt', 'bills', 'Theme 2', 'Theme 10'])
  })
  it('gives one code\'s subcodes an order of their own', () => {
    const names = (sort: PaneSort, own: PaneSort) => flattenCodes(sortCodeTree(tree, sort, counts, { Money: own })).map((c) => c.name)
    expect(names('manual', 'alphabetical')).toEqual(['Money', 'bills', 'Debt', 'Rent', 'wellbeing', 'Belonging', 'Theme 10', 'Theme 2'])
    expect(names('alphabetical', 'manual')).toEqual(['Belonging', 'Money', 'Rent', 'Debt', 'bills', 'Theme 2', 'Theme 10', 'wellbeing'])
  })
  it('applies it to direct subcodes only', () => {
    const deep = [code('A', [code('C', [code('z'), code('y')]), code('B')])]
    expect(flattenCodes(sortCodeTree(deep, 'manual', counts, { A: 'alphabetical' })).map((c) => c.name)).toEqual(['A', 'B', 'C', 'z', 'y'])
  })
  it('knows a code\'s parent', () => {
    expect(parentGuidOf(tree, 'Rent')).toBe('Money')
    expect(parentGuidOf(tree, 'Money')).toBe(null)
  })
})
