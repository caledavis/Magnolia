import { describe, expect, it } from 'vitest'
import { barsPages, chartCodes, chartValues, layoutChart, percentOfConfig, viewOfConfig } from '../../src/renderer/components/Analysis/code-frequency-chart'

const codes = ['a', 'b', 'c', 'd'].map((guid) => ({ guid, name: `Code ${guid}`, color: '#336699' }))

describe('Code Frequencies’ chart', () => {
  it('keeps the document as 100% for analyses saved before the choice', () => {
    expect(percentOfConfig({ guid: 'x' })).toBe('document')
    expect(percentOfConfig({}, true)).toBe('document')
    expect(percentOfConfig({ guid: 'x', percentOf: 'coding' })).toBe('coding')
    expect(percentOfConfig(undefined)).toBe('coding')
  })

  it('starts as bars, but one saved before there was a choice of view stays a table', () => {
    expect(viewOfConfig(undefined)).toBe('bars')
    expect(viewOfConfig({ guid: 'x' })).toBe('table')
    expect(viewOfConfig({ guid: 'x', view: 'grid' })).toBe('grid')
  })

  it('has shares that add up to 100, and covers as they are', () => {
    const covers = [[30, 0], [10, 0], [0, 0]]
    expect(chartValues(covers, 'coding')).toEqual([[75, 0], [25, 0], [0, 0]])
    expect(chartValues(covers, 'document')).toBe(covers)
  })

  it('nests subcodes under the nearest code above them in the chart', () => {
    const all = new Map([
      ['p', { name: 'Parent' }], ['q', { name: 'Other' }], ['gone', { name: 'Not in it', parentGuid: 'p' }],
      ['a', { name: 'A', parentGuid: 'p' }], ['b', { name: 'B', parentGuid: 'gone' }], ['none', { name: 'Unused' }]
    ])
    const guids = ['q', 'a', 'none', 'b', 'p']
    const order = (nest: boolean) => layoutChart('bars', chartCodes(guids, all, nest), [25, 10, 0, 20, 0], 600, 400, false).items
    expect(order(false).map((b) => b.code.guid)).toEqual(['q', 'b', 'a', 'none', 'p'])
    // The parent, unused, heads them: together they're more than q.
    expect(order(true).map((b) => b.code.guid)).toEqual(['p', 'b', 'a', 'q', 'none'])
    expect(order(true).map((b) => b.width > 0)).toEqual([false, true, true, true, false])
    expect(order(true)[1].texts[0].x).toBeGreaterThan(order(true)[0].texts[0].x)
  })

  it('draws bars longest first, to scale, with the codes not used last', () => {
    for (const rtl of [false, true]) {
      const { items, ticks, height } = layoutChart('bars', codes, [10, 40, 0, 20], 600, 400, rtl)
      expect(items.map((b) => b.code.guid)).toEqual(['b', 'd', 'a', 'c'])
      expect([items[3].width, items[3].label]).toEqual([0, '0.0%'])
      expect(items[1].width / items[0].width).toBeCloseTo(0.5)
      expect(height).toBe(72)
      // To a round number, the longest being that far along.
      expect(ticks.map((k) => k.label)).toEqual(['0%', '10%', '20%', '30%', '40%'])
      expect(Math.abs(ticks[4].x - ticks[0].x)).toBeCloseTo(items[0].width)
      for (const b of items) {
        expect(b.x).toBeGreaterThanOrEqual(0)
        expect(b.x + b.width).toBeLessThanOrEqual(600)
      }
    }
  })

  it('has them all, without a scale, when none are used', () => {
    const { items, ticks } = layoutChart('bars', codes, [0, 0, 0, 0], 600, 400, false)
    expect(items.map((b) => b.label)).toEqual(['0.0%', '0.0%', '0.0%', '0.0%'])
    expect(items.every((b) => b.width === 0 && Number.isFinite(b.x))).toBe(true)
    expect(ticks).toEqual([])
    expect(layoutChart('grid', codes, [0, 0, 0, 0], 600, 400, false).items).toEqual([])
  })

  it('has a block in the grid for what isn’t coded, with nothing to remove', () => {
    const grid = (value: number, values = [20, 10, 0, 0]) => layoutChart('grid', codes, values, 600, 400, false, { removable: true, notCoded: { name: 'Not coded', value } }).items
    const items = grid(70)
    expect(items.map((b) => [b.code.name, !!b.notCoded, !!b.remove])).toEqual([['Not coded', true, false], ['Code a', false, true], ['Code b', false, true]])
    expect((items[0].width * items[0].height) / (600 * 400)).toBeCloseTo(0.7, 1)
    expect(grid(0.01).some((b) => b.notCoded)).toBe(false)
    expect(grid(100, [0, 0, 0, 0])).toEqual([])
  })

  it('is cut for paper between bars, none of them lost', () => {
    const many = Array.from({ length: 45 }, (_, i) => ({ guid: `g${i}`, name: `Code ${i}`, color: '#336699' }))
    const pages = barsPages(layoutChart('bars', many, many.map((_, i) => 45 - i), 600, 400, false))
    expect(pages.map((p) => p.match(/>Code \d+</g)?.length)).toEqual([40, 5])
  })
})
