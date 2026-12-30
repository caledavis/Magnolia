import { describe, expect, it } from 'vitest'
import { treemap } from '../../src/renderer/utils/treemap'

const of = (values: number[], w = 600, h = 400) => treemap(values, (v) => v, w, h)

describe('treemap', () => {
  it('gives each value its share of the area', () => {
    const values = [6, 6, 4, 3, 2, 2, 1]
    for (const b of of(values)) expect(b.width * b.height).toBeCloseTo((b.item / 24) * 240000, 4)
  })

  it('fills the rectangle, without blocks overlapping or leaving it', () => {
    const blocks = of([32, 14, 9, 7.5, 3, 1, 0.4, 0.1])
    expect(blocks.reduce((s, b) => s + b.width * b.height, 0)).toBeCloseTo(240000, 4)
    for (const a of blocks) {
      expect(Math.min(a.x, a.y)).toBeGreaterThanOrEqual(-1e-6)
      expect(a.x + a.width).toBeLessThanOrEqual(600 + 1e-6)
      expect(a.y + a.height).toBeLessThanOrEqual(400 + 1e-6)
      for (const b of blocks) {
        if (a === b) continue
        const apart = a.x + a.width <= b.x + 1e-6 || b.x + b.width <= a.x + 1e-6 || a.y + a.height <= b.y + 1e-6 || b.y + b.height <= a.y + 1e-6
        expect(apart).toBe(true)
      }
    }
  })

  it('keeps similar values near square', () => {
    for (const b of of(new Array(24).fill(1))) expect(Math.max(b.width / b.height, b.height / b.width)).toBeLessThan(2)
  })

  it('puts the largest first and leaves out zeros', () => {
    const blocks = of([0, 2, 5, 0, 1])
    expect(blocks.map((b) => b.item)).toEqual([5, 2, 1])
    expect(blocks[0]).toMatchObject({ x: 0, y: 0 })
  })

  it('has nothing to draw without values or room', () => {
    expect(of([])).toEqual([])
    expect(of([0, 0])).toEqual([])
    expect(of([1], 0, 400)).toEqual([])
  })
})
