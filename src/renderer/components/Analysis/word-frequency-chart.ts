/**
 * Word Frequencies' charts, laid out: the bars, which are Code
 * Frequencies' with counts for percentages, and the word cloud. The tool,
 * its exports and Reports all draw from this, so they're the same.
 */
import { chartSvg, layoutChart, type Chart } from './code-frequency-chart'
import { SVG_FONT_FAMILY } from '../../utils/use-theme-svg-colors'
import { measureInk } from '../../utils/measure-text'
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
  /** Its middle, and its baseline. */
  x: number
  y: number
  size: number
  weight: number
  colour: string
}

/** A colour (#rrggbb) between `hex` and grey: `share` of its saturation,
 *  and as light as the grey is without it, which can be read on what `hex`
 *  can. As #rrggbb too, since vector editors don't take hsl(). */
function faded(hex: string, share: number): string {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)]
  const light = (max + min) / 2
  const d = max - min
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * light - 1))
  const hue = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  const [s, l] = [sat * share, light + (1 - share) * ((light > 0.6 ? 0.66 : 0.46) - light)]
  const channel = (n: number) => {
    const k = (n + hue * 2) % 12
    const v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(v * 255).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

/** The clear space between words, beside each other and one above another,
 *  before the cloud is sized to its box. */
const [BESIDE, ABOVE] = [9, 6]
/** The sizes of the least and most frequent words, likewise, and the most
 *  the biggest is drawn at, however few there are. */
const [SMALLEST, BIGGEST, LARGEST] = [10, 64, 84]

interface Box { left: number; right: number; top: number; bottom: number }

/**
 * The words as a cloud, the most frequent biggest and in the middle, in
 * `colour`, which fades towards grey for the least frequent.
 *
 * Each word goes against one that's there already, its edge or baseline in
 * line with that one's, wherever that leaves the whole most compact; so
 * they lock together, with even space between them. The whole is then sized
 * to the box, so every word is there however many there are.
 */
export function layoutCloud(words: WordCount[], width: number, height: number, colour: string, font = SVG_FONT_FAMILY): CloudWord[] {
  if (words.length === 0) return []
  const accent = /^#[0-9a-f]{6}$/i.test(colour) ? colour : PAPER_ACCENT
  const [least, most] = [words[words.length - 1][1], words[0][1]]
  const inks = words.map(([word, count]) => {
    const size = SMALLEST + (count / most) ** 0.85 * (BIGGEST - SMALLEST)
    const weight = size > 34 ? 700 : size > 20 ? 600 : 500
    return { size, weight, ink: measureInk(word, `${weight} ${size}px ${font}`) }
  })
  // Long and short words fill a shape differently: the one that lets them
  // be drawn biggest.
  const lockups = [0.75, 1, 1.35, 1.8].map((stretch) => lockUp(inks.map((i) => i.ink), (width / height) * stretch, width, height))
  const { at, scale } = lockups.reduce((best, l) => (l.scale > best.scale ? l : best))
  return words.map(([word, count], i) => ({
    word, count, ...at[i], size: inks[i].size * scale, weight: inks[i].weight,
    // The same for the same count.
    colour: faded(accent, most > least ? 0.2 + 0.8 * ((count - least) / (most - least)) ** 0.6 : 1)
  }))
}

/** Where each word goes (its middle and baseline), given its ink: gathered
 *  in a `shape` so many times as wide as it's high, and then sized by
 *  `scale` to `width` and `height`. */
function lockUp(inks: Box[], shape: number, width: number, height: number): { at: { x: number; y: number }[]; scale: number } {
  /** How far out a box reaches, in the shape of the space there is: a
   *  rectangle with its corners well rounded. */
  const reach = (b: Box): number => {
    const x = Math.max(Math.abs(b.left), Math.abs(b.right)) / shape
    const y = Math.max(Math.abs(b.top), Math.abs(b.bottom))
    return (x ** 3 + y ** 3) ** (1 / 3)
  }
  const placed: (Box & { base: number })[] = []
  const drawn = inks.map((ink) => {
    const [w, h] = [ink.right - ink.left, ink.bottom - ink.top]
    let best: Box | null = null
    let score = Infinity
    const offer = (left: number, top: number): void => {
      const box = { left, right: left + w, top, bottom: top + h }
      const far = reach(box) + 0.15 * Math.hypot((box.left + box.right) / 2 / shape, (box.top + box.bottom) / 2)
      if (far >= score) return
      if (placed.some((p) => left < p.right + BESIDE - 0.01 && box.right > p.left - BESIDE + 0.01 && top < p.bottom + ABOVE - 0.01 && box.bottom > p.top - ABOVE + 0.01)) return
      best = box
      score = far
    }
    if (placed.length === 0) offer(-w / 2, -h / 2)
    for (const p of placed) {
      for (const left of [p.left, p.right - w, (p.left + p.right - w) / 2, p.right + BESIDE, p.left - BESIDE - w]) {
        offer(left, p.top - ABOVE - h)
        offer(left, p.bottom + ABOVE)
      }
      offer(p.right + BESIDE, p.base + ink.top)
      offer(p.left - BESIDE - w, p.base + ink.top)
    }
    // (There's always somewhere: outside them all.)
    const box: Box = best!
    placed.push({ ...box, base: box.top - ink.top })
    return { x: box.left - ink.left, y: box.top - ink.top }
  })
  const [left, right] = [Math.min(...placed.map((p) => p.left)), Math.max(...placed.map((p) => p.right))]
  const [top, bottom] = [Math.min(...placed.map((p) => p.top)), Math.max(...placed.map((p) => p.bottom))]
  const margin = 6
  const scale = Math.min((width - margin * 2) / (right - left), (height - margin * 2) / (bottom - top), LARGEST / BIGGEST)
  return { scale, at: drawn.map((d) => ({ x: width / 2 + (d.x - (left + right) / 2) * scale, y: height / 2 + (d.y - (top + bottom) / 2) * scale })) }
}

/** The cloud as SVG, for a page of paper, beneath `heading` if there is one. */
export function cloudSvg(words: WordCount[], width: number, height: number, heading?: string): string {
  const font = `font-family="${escHtml(SVG_FONT_FAMILY)}"`
  const drawn = layoutCloud(words, width, height, PAPER_ACCENT).map((c) =>
    `<text x="${c.x.toFixed(1)}" y="${c.y.toFixed(1)}" text-anchor="middle" font-size="${c.size.toFixed(1)}" font-weight="${c.weight}" ${font} fill="${c.colour}">${escHtml(c.word)}</text>`
  ).join('')
  if (heading === undefined) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" class="wf-viz">${drawn}</svg>`
  const h = height + 32
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}" viewBox="0 0 ${width} ${h}"><rect width="${width}" height="${h}" fill="#ffffff"/>` +
    `<text x="0" y="18" font-size="14" font-weight="600" ${font} fill="#222222">${escHtml(heading)}</text><g transform="translate(0, 32)">${drawn}</g></svg>`
}
