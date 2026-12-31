import { describe, expect, it } from 'vitest'
import { cloudSvg, layoutCloud, layoutWordBars, topWords, wordBarsPages, type WordCount } from '../../src/renderer/components/Analysis/word-frequency-chart'

const words = (n: number): WordCount[] => Array.from({ length: n }, (_, i) => [`word${i}`, n - i])

describe('Word Frequencies’ charts', () => {
  it('takes the most frequent words, in order', () => {
    expect(topWords(new Map([['a', 1], ['b', 5], ['c', 3]]), 2)).toEqual([['b', 5], ['c', 3]])
  })

  it('draws the bars longest first, to scale, labelled with counts', () => {
    const { items } = layoutWordBars([['rent', 4], ['work', 8]], 600, '#2563eb', false)
    expect(items.map((b) => [b.code.name, b.label])).toEqual([['work', '8'], ['rent', '4']])
    expect(items[0].width / items[1].width).toBeCloseTo(2)
  })

  it('has only whole counts on the scale, however few there are', () => {
    for (const most of [1, 2, 3, 7, 23, 1200]) {
      const labels = layoutWordBars([['rent', most]], 600, '#2563eb', false).ticks.map((k) => k.label)
      expect(labels.length).toBeGreaterThan(1)
      expect(new Set(labels).size).toBe(labels.length)
      for (const l of labels) expect(l).toMatch(/^[\d,]+$/)
    }
  })

  it('splits long charts for paper, with every word once', () => {
    const pages = wordBarsPages(words(90), 698, false)
    expect(pages).toHaveLength(3)
    const all = pages.join('')
    for (const [w] of words(90)) expect(all.split(`>${w}<`)).toHaveLength(2)
    expect(all).not.toContain('NaN')
    expect(wordBarsPages([], 698, false)).toEqual([])
  })

  it('fits every word of the cloud in its box, apart, the most frequent biggest', () => {
    for (const [n, width] of [[1, 700], [8, 700], [30, 600], [200, 900]]) {
      const cloud = layoutCloud(words(n), width, 420, '#2563eb')
      expect(cloud.map((c) => c.word)).toEqual(words(n).map(([w]) => w))
      expect(cloud[0].colour).toBe('#2563eb')
      // (As measured without a canvas: see measureInk.)
      const boxes = cloud.map((c) => {
        const half = (c.word.length * c.size * 0.55) / 2
        return { left: c.x - half, right: c.x + half, top: c.y - c.size * 0.75, bottom: c.y + c.size * 0.2 }
      })
      for (const [i, a] of boxes.entries()) {
        expect(a.left >= 0 && a.right <= width && a.top >= 0 && a.bottom <= 420).toBe(true)
        if (i > 0) expect(cloud[i].size).toBeLessThanOrEqual(cloud[i - 1].size)
        for (const b of boxes.slice(i + 1)) expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true)
      }
    }
    expect(layoutCloud([], 700, 420, '#2563eb')).toEqual([])
  })

  it('gives words with the same count the same size and colour', () => {
    const cloud = layoutCloud([['a', 9], ['b', 4], ['c', 4], ['d', 1]], 700, 420, '#5B8FFF')
    expect([cloud[1].size, cloud[1].colour]).toEqual([cloud[2].size, cloud[2].colour])
    for (const c of cloud) expect(c.colour).toMatch(/^#[0-9a-f]{6}$/i)
    expect(cloudSvg([['a & b', 1]], 698, 420)).toContain('a &amp; b')
  })
})
