import { describe, expect, it } from 'vitest'
import { chartCodes, chartValues, layoutChart, percentOfConfig } from '../../src/renderer/components/Analysis/code-frequency-chart'

const codes = ['a', 'b', 'c', 'd'].map((guid) => ({ guid, name: `Code ${guid}`, color: '#336699' }))

describe('Code Frequencies’ chart', () => {
  it('keeps the document as 100% for analyses saved before the choice', () => {
    expect(percentOfConfig({ guid: 'x' })).toBe('document')
    expect(percentOfConfig({}, true)).toBe('document')
    expect(percentOfConfig({ guid: 'x', percentOf: 'coding' })).toBe('coding')
    expect(percentOfConfig(undefined)).toBe('coding')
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
    expect(order(false).map((b) => b.code.guid)).toEqual(['q', 'b', 'a'])
    // The parent, unused, still heads them: together they're more than q.
    expect(order(true).map((b) => b.code.guid)).toEqual(['p', 'b', 'a', 'q'])
    expect(order(true).map((b) => b.width > 0)).toEqual([false, true, true, true])
    expect(order(true)[1].texts[0].x).toBeGreaterThan(order(true)[0].texts[0].x)
  })

  it('draws bars longest first, to scale, without the codes not used', () => {
    for (const rtl of [false, true]) {
      const { items, ticks, height } = layoutChart('bars', codes, [10, 40, 0, 20], 600, 400, rtl)
      expect(items.map((b) => b.code.guid)).toEqual(['b', 'd', 'a'])
      expect(items[1].width / items[0].width).toBeCloseTo(0.5)
      expect(height).toBe(54)
      // To a round number, the longest being that far along.
      expect(ticks.map((k) => k.label)).toEqual(['0%', '10%', '20%', '30%', '40%'])
      expect(Math.abs(ticks[4].x - ticks[0].x)).toBeCloseTo(items[0].width)
      for (const b of items) {
        expect(b.x).toBeGreaterThanOrEqual(0)
        expect(b.x + b.width).toBeLessThanOrEqual(600)
      }
    }
  })
})
