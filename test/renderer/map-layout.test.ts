import { describe, it, expect } from 'vitest'
import {
  findHierarchy,
  layoutHierarchy,
  H_GAP,
  V_GAP,
  TREE_GAP,
  type HierarchyBox
} from '../../src/renderer/components/Analysis/RelationshipMap/map-layout'
import type { Code } from '../../src/renderer/models/types'

const code = (guid: string, children: Code[] = []): Code => ({ guid, name: guid, isCodable: true, children })

// A ─┬─ B ── C
//    └─ D
// E
const codes = [code('A', [code('B', [code('C')]), code('D')]), code('E')]
const box = (g: string): HierarchyBox => ({ id: 'el-' + g, entityGuid: g, width: 160, height: 28 })

describe('findHierarchy', () => {
  it('links each code to its parent, in codebook order', () => {
    const links = findHierarchy(['D', 'A', 'B'].map(box), codes)
    expect(links).toEqual([
      { parentId: 'el-A', childId: 'el-B' },
      { parentId: 'el-A', childId: 'el-D' }
    ])
  })

  it('skips a missing middle generation', () => {
    expect(findHierarchy(['A', 'C'].map(box), codes)).toEqual([{ parentId: 'el-A', childId: 'el-C' }])
  })

  it('finds nothing among unrelated codes', () => {
    expect(findHierarchy(['B', 'D', 'E'].map(box), codes)).toEqual([])
  })
})

describe('layoutHierarchy', () => {
  const boxes = ['A', 'B', 'C', 'D', 'E'].map(box)
  const links = findHierarchy(boxes, codes)
  const centre = { x: 0, y: 0 }

  it('puts children in a column to the right, centred on the parent', () => {
    const pos = layoutHierarchy(boxes, links, centre, false)
    const a = pos.get('el-A')!, b = pos.get('el-B')!, c = pos.get('el-C')!, d = pos.get('el-D')!
    expect(b.x).toBe(a.x + 160 + H_GAP)
    expect(c.x).toBe(b.x + 160 + H_GAP)
    expect(d.x).toBe(b.x)
    expect(d.y).toBe(b.y + 28 + V_GAP)
    expect(a.y).toBe((b.y + d.y) / 2)
    expect(c.y).toBe(b.y)
    // E has no relatives: below the tree, in the parents' column.
    const e = pos.get('el-E')!
    expect(e.x).toBe(a.x)
    expect(e.y).toBe(d.y + 28 + TREE_GAP)
    // The whole arrangement is centred on the drop point.
    expect(a.x + (c.x + 160)).toBe(0)
    expect(b.y + (e.y + 28)).toBe(0)
  })

  it('mirrors for right-to-left languages', () => {
    const ltr = layoutHierarchy(boxes, links, centre, false)
    const rtl = layoutHierarchy(boxes, links, centre, true)
    for (const [id, p] of ltr) {
      expect(rtl.get(id)!.x).toBe(-(p.x + 160))
      expect(rtl.get(id)!.y).toBe(p.y)
    }
  })

  it('puts lone codes after the trees, whatever the drop order', () => {
    const bs = ['E', 'A', 'B'].map(box)
    const pos = layoutHierarchy(bs, findHierarchy(bs, codes), centre, false)
    expect(pos.get('el-E')!.y).toBeGreaterThan(pos.get('el-B')!.y)
  })

  it('stacks separate trees without overlap', () => {
    const two = [code('P', [code('Q')]), code('R', [code('S'), code('T')])]
    const bs = ['P', 'Q', 'R', 'S', 'T'].map(box)
    const pos = layoutHierarchy(bs, findHierarchy(bs, two), centre, false)
    expect(pos.get('el-S')!.y).toBe(pos.get('el-Q')!.y + 28 + TREE_GAP)
  })
})

describe('distributePortsForElement', () => {
  it('spreads lines out of the left side in the order of their targets', async () => {
    const { distributePortsForElement } = await import('../../src/renderer/components/Analysis/RelationshipMap/bezier-utils')
    const el = { x: 400, y: 0, width: 160, height: 28 }
    // Three boxes to the left: above, level, below (the layout in RTL).
    const targets = new Map([['up', { x: 80, y: -26 }], ['level', { x: 80, y: 14 }], ['down', { x: 80, y: 54 }]])
    const ports = distributePortsForElement(el, ['down', 'up', 'level'], targets, 14)
    expect(ports.get('up')!.x).toBeLessThan(414)
    expect(ports.get('up')!.y).toBeLessThan(ports.get('level')!.y)
    expect(ports.get('level')!.y).toBeLessThan(ports.get('down')!.y)
  })
})

describe('ports on a pill’s rounded end', () => {
  it('sit on the half-circle when several lines leave it', async () => {
    const { distributePortsForElement } = await import('../../src/renderer/components/Analysis/RelationshipMap/bezier-utils')
    const el = { x: 0, y: 0, width: 160, height: 28 }
    const ids = ['a', 'b', 'c', 'd']
    const targets = new Map(ids.map((id, i) => [id, { x: 300, y: -46 + i * 40 }]))
    const ports = distributePortsForElement(el, ids, targets, 14)
    const ys = ids.map((id) => ports.get(id)!.y)
    expect([...ys].sort((p, q) => p - q)).toEqual(ys)
    for (const id of ids) {
      const p = ports.get(id)!
      // On the circle round the end cap's centre (146, 14), radius 14.
      expect(Math.hypot(p.x - 146, p.y - 14)).toBeCloseTo(14)
      expect(p.x).toBeGreaterThan(146)
    }
  })
})

describe('tidyLayout', () => {
  const b = (id: string, x: number, y: number, width = 160, height = 28) => ({ id, x, y, width, height })
  it('lays a connected group out as a tree from the box its arrows start at, then rows of the rest', async () => {
    const { tidyLayout, H_GAP: HG, ROW_GAP } = await import('../../src/renderer/components/Analysis/RelationshipMap/map-layout')
    const boxes = [b('lone1', 500, 0), b('child2', 300, 400), b('root', 900, 300), b('child1', 50, 200), b('lone2', 10, 10)]
    const links = [{ fromId: 'root', toId: 'child2' }, { fromId: 'root', toId: 'child1' }]
    const pos = tidyLayout(boxes, links, false)
    const p = (id: string) => pos.get(id)!
    // Starts at the map's top-left.
    expect(Math.min(...[...pos.values()].map((q) => q.x))).toBe(10)
    expect(Math.min(...[...pos.values()].map((q) => q.y))).toBe(0)
    // The tree: root left, children right in their old top-to-bottom order.
    expect(p('child1').x).toBe(p('root').x + 160 + HG)
    expect(p('child1').y).toBeLessThan(p('child2').y)
    // Unconnected below, in a row in reading order (lone1 is higher).
    expect(p('lone2').y).toBeGreaterThan(p('child2').y)
    expect(p('lone1').y).toBe(p('lone2').y)
    expect(p('lone2').x).toBe(p('lone1').x + 160 + ROW_GAP)
  })

  it('mirrors for right-to-left languages, from the right edge', async () => {
    const { tidyLayout } = await import('../../src/renderer/components/Analysis/RelationshipMap/map-layout')
    const boxes = [b('p', 0, 0), b('c', 400, 0)]
    const pos = tidyLayout(boxes, [{ fromId: 'p', toId: 'c' }], true)
    expect(pos.get('p')!.x + 160).toBe(560)
    expect(pos.get('c')!.x).toBeLessThan(pos.get('p')!.x)
  })
})
