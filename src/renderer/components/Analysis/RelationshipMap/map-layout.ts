/**
 * Relationship Map layouts.
 *
 * Codes dropped together with some of their descendants can be connected
 * as a hierarchy: each code to its nearest dropped ancestor, laid out as
 * a tree that grows sideways — the parent on the left, its children in a
 * column to its right (mirrored for right-to-left languages).
 *
 * Tidy Layout arranges a whole map the same way: each connected group as
 * a sideways tree, the unconnected boxes in rows underneath.
 */
import type { Code } from '../../../models/types'

export interface HierarchyBox {
  id: string
  /** The code's guid. */
  entityGuid: string
  width: number
  height: number
}

export interface HierarchyLink {
  parentId: string
  childId: string
}

/** Gap between a parent's column and its children's. */
export const H_GAP = 40
/** Gap between boxes stacked in one column. */
export const V_GAP = 8
/** Gap between separate trees, stacked one above the other. */
export const TREE_GAP = 20

/** Each box's nearest ancestor among the other boxes, in codebook order.
 *  Empty when no dropped code descends from another. A code dropped
 *  twice counts once (its first box). */
export function findHierarchy(boxes: HierarchyBox[], codes: Code[]): HierarchyLink[] {
  const parentOf = new Map<string, string | undefined>()
  const order = new Map<string, number>()
  const walk = (list: Code[], parent: string | undefined): void => {
    for (const c of list) {
      parentOf.set(c.guid, parent)
      order.set(c.guid, order.size)
      walk(c.children, c.guid)
    }
  }
  walk(codes, undefined)

  const boxOf = new Map<string, HierarchyBox>()
  for (const b of boxes) if (!boxOf.has(b.entityGuid)) boxOf.set(b.entityGuid, b)

  const links: HierarchyLink[] = []
  for (const b of boxOf.values()) {
    let p = parentOf.get(b.entityGuid)
    while (p && !boxOf.has(p)) p = parentOf.get(p)
    if (p) links.push({ parentId: boxOf.get(p)!.id, childId: b.id })
  }
  const rank = (id: string): number => order.get(boxes.find((b) => b.id === id)!.entityGuid) ?? 0
  return links.sort((a, b) => rank(a.childId) - rank(b.childId))
}

/** Top-left positions for every box, centred on `centre`. Children sit
 *  in a column beside their parent, in the order of `links`, and the
 *  parent is centred on its children. Trees are stacked one above the
 *  other, then the boxes with no relatives, in the parents' column (so
 *  nothing dropped with them lands on top of them). `rtl` puts children
 *  to the left. */
export function layoutHierarchy(
  boxes: HierarchyBox[],
  links: HierarchyLink[],
  centre: { x: number; y: number },
  rtl: boolean
): Map<string, { x: number; y: number }> {
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const children = new Map<string, string[]>()
  const hasParent = new Set<string>()
  for (const l of links) {
    if (!children.has(l.parentId)) children.set(l.parentId, [])
    children.get(l.parentId)!.push(l.childId)
    hasParent.add(l.childId)
  }
  const roots = [
    ...boxes.filter((b) => children.has(b.id) && !hasParent.has(b.id)),
    ...boxes.filter((b) => !children.has(b.id) && !hasParent.has(b.id))
  ].map((b) => b.id)

  // Each depth gets one column, as wide as its widest box.
  const depthOf = new Map<string, number>()
  const colWidth: number[] = []
  const setDepth = (id: string, d: number): void => {
    depthOf.set(id, d)
    colWidth[d] = Math.max(colWidth[d] ?? 0, byId.get(id)!.width)
    for (const c of children.get(id) ?? []) setDepth(c, d + 1)
  }
  for (const r of roots) setDepth(r, 0)
  const colX: number[] = []
  for (let d = 0, x = 0; d < colWidth.length; d++) {
    colX[d] = x
    x += colWidth[d] + H_GAP
  }
  const totalWidth = colX[colX.length - 1] + colWidth[colWidth.length - 1]

  // Height of each subtree's block: its children stacked, or itself.
  const blockH = new Map<string, number>()
  const measure = (id: string): number => {
    const kids = children.get(id) ?? []
    const own = byId.get(id)!.height
    const stacked = kids.reduce((s, c) => s + measure(c), 0) + V_GAP * Math.max(0, kids.length - 1)
    const h = Math.max(own, stacked)
    blockH.set(id, h)
    return h
  }
  const totalHeight = roots.reduce((s, r) => s + measure(r), 0) + TREE_GAP * Math.max(0, roots.length - 1)

  const out = new Map<string, { x: number; y: number }>()
  const left = centre.x - totalWidth / 2
  const place = (id: string, top: number): void => {
    const b = byId.get(id)!
    const d = depthOf.get(id)!
    const h = blockH.get(id)!
    // Left-aligned in its column; in RTL the columns run right to left
    // and each box is right-aligned in its column.
    const x = rtl ? left + totalWidth - colX[d] - b.width : left + colX[d]
    out.set(id, { x, y: top + (h - b.height) / 2 })
    const kids = children.get(id) ?? []
    const stacked = kids.reduce((s, c) => s + blockH.get(c)!, 0) + V_GAP * Math.max(0, kids.length - 1)
    let y = top + (h - stacked) / 2
    for (const c of kids) {
      place(c, y)
      y += blockH.get(c)! + V_GAP
    }
  }
  let top = centre.y - totalHeight / 2
  for (const r of roots) {
    place(r, top)
    top += blockH.get(r)! + TREE_GAP
  }
  return out
}

export interface TidyBox {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export interface TidyLink {
  fromId: string
  toId: string
}

/** Gap between boxes in a row of unconnected boxes. */
export const ROW_GAP = 12
/** Widest a row of unconnected boxes grows before wrapping. */
export const ROW_MAX_WIDTH = 900

/** New top-left positions for every box: each connected group as a
 *  sideways tree, rooted at the box its connections start from (a parent
 *  code; else the box with the most of them), branches in their current
 *  top-to-bottom order; groups stacked in their current order, then the
 *  unconnected boxes in rows. The whole starts at the top-left the boxes
 *  started at. `rtl` mirrors it. */
export function tidyLayout(boxes: TidyBox[], links: TidyLink[], rtl: boolean): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>()
  if (boxes.length === 0) return out
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const valid = links.filter((l) => l.fromId !== l.toId && byId.has(l.fromId) && byId.has(l.toId))
  const nbrs = new Map<string, Set<string>>()
  const indeg = new Map<string, number>()
  const outdeg = new Map<string, number>()
  for (const l of valid) {
    for (const [a, b] of [[l.fromId, l.toId], [l.toId, l.fromId]]) {
      if (!nbrs.has(a)) nbrs.set(a, new Set())
      nbrs.get(a)!.add(b)
    }
    indeg.set(l.toId, (indeg.get(l.toId) ?? 0) + 1)
    outdeg.set(l.fromId, (outdeg.get(l.fromId) ?? 0) + 1)
  }
  // Reading order: top to bottom, then along the line.
  const reading = (a: TidyBox, b: TidyBox): number => (a.y - b.y) || (rtl ? b.x - a.x : a.x - b.x)
  const ordered = [...boxes].sort(reading)

  // Connected groups, in the order their first box is read.
  const seen = new Set<string>()
  const groups: TidyBox[][] = []
  for (const b of ordered) {
    if (seen.has(b.id) || !nbrs.has(b.id)) continue
    const group: TidyBox[] = []
    const stack = [b.id]
    seen.add(b.id)
    while (stack.length) {
      const id = stack.pop()!
      group.push(byId.get(id)!)
      for (const n of nbrs.get(id) ?? []) if (!seen.has(n)) { seen.add(n); stack.push(n) }
    }
    groups.push(group)
  }

  // Each group's spanning tree, breadth first from its root.
  const treeLinks: HierarchyLink[] = []
  const treeBoxes: HierarchyBox[] = []
  for (const group of groups) {
    const score = (b: TidyBox): number => ((indeg.get(b.id) ?? 0) === 0 ? 1e6 : 0) + (outdeg.get(b.id) ?? 0) * 1e3 + (nbrs.get(b.id)?.size ?? 0)
    const root = [...group].sort((a, b) => score(b) - score(a) || reading(a, b))[0]
    const visited = new Set([root.id])
    const queue = [root.id]
    treeBoxes.push({ id: root.id, entityGuid: root.id, width: root.width, height: root.height })
    while (queue.length) {
      const id = queue.shift()!
      const kids = [...(nbrs.get(id) ?? [])].filter((n) => !visited.has(n)).map((n) => byId.get(n)!).sort(reading)
      for (const k of kids) {
        visited.add(k.id)
        queue.push(k.id)
        treeLinks.push({ parentId: id, childId: k.id })
        treeBoxes.push({ id: k.id, entityGuid: k.id, width: k.width, height: k.height })
      }
    }
  }

  // Trees first (laid out around 0,0, moved below), then rows.
  const left = Math.min(...boxes.map((b) => b.x))
  const right = Math.max(...boxes.map((b) => b.x + b.width))
  const top = Math.min(...boxes.map((b) => b.y))
  let bottom = top
  if (treeBoxes.length) {
    const pos = layoutHierarchy(treeBoxes, treeLinks, { x: 0, y: 0 }, rtl)
    const minX = Math.min(...treeBoxes.map((b) => pos.get(b.id)!.x))
    const maxX = Math.max(...treeBoxes.map((b) => pos.get(b.id)!.x + b.width))
    const minY = Math.min(...treeBoxes.map((b) => pos.get(b.id)!.y))
    // Start at the map's left edge (its right edge, right to left).
    const dx = rtl ? right - maxX : left - minX
    const dy = top - minY
    for (const b of treeBoxes) {
      const p = pos.get(b.id)!
      out.set(b.id, { x: p.x + dx, y: p.y + dy })
      bottom = Math.max(bottom, p.y + dy + b.height)
    }
    bottom += TREE_GAP
  }
  let x = 0
  let rowH = 0
  let y = bottom
  for (const b of ordered) {
    if (out.has(b.id)) continue
    if (x > 0 && x + b.width > ROW_MAX_WIDTH) {
      y += rowH + V_GAP
      x = 0
      rowH = 0
    }
    out.set(b.id, { x: rtl ? right - x - b.width : left + x, y })
    x += b.width + ROW_GAP
    rowH = Math.max(rowH, b.height)
  }
  return out
}
