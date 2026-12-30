/**
 * A squarified treemap (Bruls, Huizing & van Wijk): a rectangle filled
 * with one block per value, each block's area in proportion to its value
 * and as near square as it can be. The largest starts at the top left.
 */
export interface TreemapBlock<T> {
  item: T
  x: number
  y: number
  width: number
  height: number
}

/** The blocks for `items`, largest first. Those with no value have none. */
export function treemap<T>(items: T[], valueOf: (item: T) => number, width: number, height: number): TreemapBlock<T>[] {
  const left = items.map((item) => ({ item, value: valueOf(item) })).filter((v) => v.value > 0)
  left.sort((a, b) => b.value - a.value)
  const total = left.reduce((sum, v) => sum + v.value, 0)
  if (total <= 0 || width <= 0 || height <= 0) return []
  const scale = (width * height) / total
  const areas = left.map((v) => v.value * scale)

  const out: TreemapBlock<T>[] = []
  let [x, y, w, h] = [0, 0, width, height]
  let from = 0
  while (from < areas.length) {
    // A strip along the shorter side, taking blocks for as long as that
    // makes the least square of them squarer.
    const side = Math.min(w, h)
    const worst = (sum: number, largest: number, smallest: number): number =>
      Math.max((side * side * largest) / (sum * sum), (sum * sum) / (side * side * smallest))
    let to = from + 1
    let sum = areas[from]
    while (to < areas.length && worst(sum + areas[to], areas[from], areas[to]) <= worst(sum, areas[from], areas[to - 1])) {
      sum += areas[to]
      to++
    }
    const across = w >= h
    // The last strip takes what's left, so rounding leaves no gap.
    const depth = to === areas.length ? (across ? w : h) : sum / side
    let at = 0
    for (let i = from; i < to; i++) {
      const length = (areas[i] / sum) * side
      out.push(across
        ? { item: left[i].item, x, y: y + at, width: depth, height: length }
        : { item: left[i].item, x: x + at, y, width: length, height: depth })
      at += length
    }
    if (across) { x += depth; w -= depth } else { y += depth; h -= depth }
    from = to
  }
  return out
}
