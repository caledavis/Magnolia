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

  it('places the cloud’s words apart, the most frequent biggest', () => {
    const cloud = layoutCloud(words(30), 700, 420, '#2563eb')
    expect(cloud).toHaveLength(30)
    expect(cloud[0].size).toBeGreaterThan(cloud[29].size)
    expect(cloud[0].colour).toBe('#2563eb')
    for (const c of cloud) expect(c.colour).toMatch(/^#[0-9a-f]{6}$/)
    for (const [i, a] of cloud.entries()) for (const b of cloud.slice(i + 1)) {
      const [w, h] = [((a.word.length * a.size + b.word.length * b.size) * 0.55) / 2, ((a.size + b.size) * 0.95) / 2]
      expect(Math.abs(a.x - b.x) >= w || Math.abs(a.y - b.y) >= h).toBe(true)
    }
    expect(cloudSvg([['a & b', 1]], 698, 420)).toContain('a &amp; b')
  })
})
