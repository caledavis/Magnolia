/**
 * Word Frequencies' charts, laid out: the bars, which are Code
 * Frequencies' with counts for percentages, and the word cloud. The tool,
 * its exports and Reports all draw from this, so they're the same.
 */
import { chartSvg, layoutChart, type Chart } from './code-frequency-chart'
import { SVG_FONT_FAMILY } from '../../utils/use-theme-svg-colors'
import { measureTextWidth } from '../../utils/measure-text'
import { escHtml } from '../../utils/pdf-export'

/** A word and how often it occurs. */
export type WordCount = [word: string, count: number]

/** The charts' colour on paper, where there's no theme. */
export const PAPER_ACCENT = '#2d5bd2'

/** The `most` most frequent words of `freq`, in order. */
export function topWords(freq: Map<string, number>, most = Infinity): WordCount[] {
  return [...freq].sort((a, b) => b[1] - a[1]).slice(0, most)
}

/** The words as bars, `width` wide and as high as they need. */
export function layoutWordBars(words: WordCount[], width: number, colour: string, rtl: boolean, font = SVG_FONT_FAMILY): Chart {
  return layoutChart('bars', words.map(([word]) => ({ guid: word, name: word, color: colour })), words.map(([, count]) => count), width, 0, rtl, { font, counts: true })
}

/** The bars for paper: a drawing for every so many words, each with the
 *  scale beneath it, as one that's taller than a page would be cut. */
export function wordBarsPages(words: WordCount[], width: number, rtl: boolean): string[] {
  const PER_PAGE = 40
  const chart = layoutWordBars(words, width, PAPER_ACCENT, rtl)
  const count = Math.ceil(chart.items.length / PER_PAGE)
  const rowHeight = chart.height / Math.max(1, chart.items.length)
  return Array.from({ length: count }, (_, page) => {
    const top = page * PER_PAGE * rowHeight
    const items = chart.items.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((b) => ({ ...b, y: b.y - top, texts: b.texts.map((l) => ({ ...l, y: l.y - top })) }))
    return chartSvg({ ...chart, items, height: items.length * rowHeight })
  })
}

export interface CloudWord {
  word: string
  count: number
  x: number
  y: number
  size: number
  weight: number
  colour: string
}

/** A colour (#rrggbb) between `hex` and grey: `share` of its saturation,
 *  and as light as the grey is without it. As #rrggbb too, since vector
 *  editors don't take hsl(). */
function faded(hex: string, share: number): string {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)]
  const light = (max + min) / 2
  const d = max - min
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * light - 1))
  const hue = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  const [s, l] = [sat * share, light + (1 - share) * (0.6 - light)]
  const channel = (n: number) => {
    const k = (n + hue * 2) % 12
    const v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(v * 255).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

/** The words as a cloud, the most frequent biggest and in the middle, in
 *  `colour`, which fades towards grey for the least frequent. */
export function layoutCloud(words: WordCount[], width: number, height: number, colour: string, font = SVG_FONT_FAMILY): CloudWord[] {
  const accent = /^#[0-9a-f]{6}$/i.test(colour) ? colour : PAPER_ACCENT
  const most = Math.max(1, ...words.map(([, count]) => count))
  const [smallest, biggest] = [11, 48]
  // Around each word: enough to tell it from the next.
  const padding = 1
  const placed: { x: number; y: number; w: number; h: number }[] = []
  return words.flatMap(([word, count], i): CloudWord[] => {
    const size = smallest + (count / most) ** 0.6 * (biggest - smallest)
    const weight = size > 30 ? 700 : size > 20 ? 600 : 500
    const w = Math.max(word.length * size * 0.55, measureTextWidth(word, `${weight} ${size}px ${font}`)) + padding * 2
    const h = size * 0.95 + padding * 2
    // Out along a spiral, wider than it's high, to the first gap it fits.
    for (let step = 0; step < 1600; step++) {
      const [angle, radius] = [step * 0.18, step * 0.22]
      const x = width / 2 + Math.cos(angle) * radius
      const y = height / 2 + Math.sin(angle) * radius * 0.65
      const box = { x: x - w / 2, y: y - h / 2, w, h }
      if (box.x < 2 || box.y < 2 || box.x + w > width - 2 || box.y + h > height - 2) continue
      if (placed.some((p) => box.x < p.x + p.w && box.x + w > p.x && box.y < p.y + p.h && box.y + h > p.y)) continue
      placed.push(box)
      return [{ word, count, x, y, size, weight, colour: faded(accent, words.length > 1 ? 1 - i / (words.length - 1) : 1) }]
    }
    return []
  })
}

/** The cloud as SVG, for a page of paper, beneath `heading` if there is one. */
export function cloudSvg(words: WordCount[], width: number, height: number, heading?: string): string {
  const font = `font-family="${escHtml(SVG_FONT_FAMILY)}"`
  const drawn = layoutCloud(words, width, height, PAPER_ACCENT).map((c) =>
    `<text x="${c.x.toFixed(1)}" y="${c.y.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="${c.size.toFixed(1)}" font-weight="${c.weight}" ${font} fill="${c.colour}">${escHtml(c.word)}</text>`
  ).join('')
  if (heading === undefined) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" class="wf-viz">${drawn}</svg>`
  const h = height + 32
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}" viewBox="0 0 ${width} ${h}"><rect width="${width}" height="${h}" fill="#ffffff"/>` +
    `<text x="0" y="18" font-size="14" font-weight="600" ${font} fill="#222222">${escHtml(heading)}</text><g transform="translate(0, 32)">${drawn}</g></svg>`
}
