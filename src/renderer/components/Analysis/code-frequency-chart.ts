/**
 * Code Frequencies' chart, laid out: the codes of one document (or group,
 * or all of them) as bars, or as a grid of blocks. The tool
 * (CodeFrequencyChart.tsx), its export and Reports all draw from this, so
 * they're the same.
 */
import { treemap } from '../../utils/treemap'
import { SVG_FONT_FAMILY } from '../../utils/use-theme-svg-colors'
import { formatNumber, formatPercent } from '../../i18n'
import { escHtml } from '../../utils/pdf-export'

export type ChartView = 'bars' | 'grid'
/** How the tool shows its results. */
export type FrequencyView = 'table' | 'visual' | ChartView

/** What 100% is: all the coding, of which each code has a
 *  share, or the document, of which each code covers some (and which, as
 *  codes overlap and leave gaps, they needn't add up to). */
export type PercentOf = 'coding' | 'document'

/** An analysis's choice. One saved before there was one goes on showing
 *  what it did. */
export function percentOfConfig(config: { percentOf?: PercentOf; guid?: string } | undefined, saved = !!config?.guid): PercentOf {
  return config?.percentOf ?? (saved ? 'document' : 'coding')
}

/** How an analysis is shown: a new one as bars. One saved before there was
 *  a choice stays the table it was. */
export function viewOfConfig(config: { view?: FrequencyView; guid?: string } | undefined): FrequencyView {
  return config?.view ?? (config?.guid ? 'table' : 'bars')
}

/** The space between blocks. */
const GAP = 3
const RADIUS = 8
/** From a block's corner to its text. */
const PADDING = 8
/** A bar's row, the bar in it, and its text. */
const ROW = 18
const BAR = 14
const BAR_FONT = 12
/** From a parent's name to its subcodes'. */
const INDENT = 14
/** The button that removes a code, for which bars leave room. */
export const REMOVE_SIZE = 14
/** The scale beneath the bars. */
export const SCALE_HEIGHT = 20
export const SCALE_FONT = 10

/** `parent`: the code whose bar this one's goes beneath. */
export interface ChartCode { guid: string; name: string; color?: string; parent?: string }

/** The chart's codes; to `nest`, each under the nearest code above it
 *  that's in the chart too, as in the table. */
export function chartCodes(guids: string[], codes: Map<string, { name: string; color?: string; parentGuid?: string }>, nest: boolean, unnamed = ''): ChartCode[] {
  const present = new Set(guids)
  return guids.map((guid) => {
    const code = codes.get(guid)
    let parent = nest ? code?.parentGuid : undefined
    while (parent && !present.has(parent)) parent = codes.get(parent)?.parentGuid
    return { guid, name: code?.name ?? unnamed, color: code?.color, parent }
  })
}

export interface ChartText {
  text: string
  x: number
  y: number
  size: number
  bold: boolean
  /** None: the page's own text colour. */
  ink?: string
  direction: 'ltr' | 'rtl'
  anchor: 'start' | 'end'
  /** Kept clear of the scale's lines: from where, and how wide. */
  clear?: { x: number; width: number }
}

/** A code's bar or block. */
export interface ChartItem {
  code: ChartCode
  /** Its percentage (or count), as shown. */
  label: string
  x: number
  y: number
  width: number
  height: number
  radius: number
  fill: string
  /** Its colour at its top and at its foot. */
  shade: [string, string]
  texts: ChartText[]
  /** The grid's block for what none of the codes cover: plain, with
   *  nothing to open or remove. */
  notCoded?: boolean
  /** Its name and percentage are shown whole. */
  labelled: boolean
  /** The middle of the button that removes it, where there's to be one. */
  remove?: { x: number; y: number }
}

/** The percentages shown, by code and then column, from how much each
 *  code covers there: as they are, or as shares, which add up to 100. */
export function chartValues(covers: number[][], percentOf: PercentOf): number[][] {
  if (percentOf === 'document') return covers
  const totals = (covers[0] ?? []).map((_, j) => covers.reduce((sum, row) => sum + row[j], 0))
  return covers.map((row) => row.map((v, j) => (totals[j] > 0 ? (v / totals[j]) * 100 : 0)))
}

const hexOf = (colour: string | undefined): string => (colour && /^#[0-9a-f]{6}$/i.test(colour) ? colour : '#888888')

/** Black or white, whichever reads better on `hex` (WCAG contrast). */
function textOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return (light + 0.05) / 0.05 >= 1.05 / (light + 0.05) ? '#000000' : '#ffffff'
}

/** How far a bar's or block's gradient goes from its code's colour. */
const SHADE = 0.14

/** `hex` as a gentle gradient, lighter at the top. Its own colour is at one
 *  end and the other is further from that of a block's text, so that the
 *  text reads no worse for it. */
function shadeOf(hex: string): [string, string] {
  const dark = textOn(hex) === '#000000'
  const to = dark ? 255 : 0
  const mixed = '#' + [1, 3, 5].map((at) => {
    const c = parseInt(hex.slice(at, at + 2), 16)
    return Math.round(c + (to - c) * SHADE).toString(16).padStart(2, '0')
  }).join('')
  return dark ? [mixed, hex] : [hex, mixed]
}

/** The gradients of a chart's items, one for each colour. */
export function chartShades(items: ChartItem[]): { fill: string; shade: [string, string] }[] {
  return [...new Map(items.filter((b) => !b.notCoded).map((b) => [b.fill, { fill: b.fill, shade: b.shade }] as const)).values()]
}

/** What fills an item: its gradient, whose id starts with the chart's own
 *  `prefix`. */
export const shadeId = (prefix: string, fill: string): string => `${prefix}-${fill.slice(1)}`
export const paintOf = (prefix: string, { fill, notCoded }: ChartItem): string => (notCoded ? fill : `url(#${shadeId(prefix, fill)})`)

let ruler: CanvasRenderingContext2D | null = null
function widthOf(text: string, size: number, font: string): number {
  if (typeof document !== 'undefined') ruler ??= document.createElement('canvas').getContext('2d')
  if (!ruler) return text.length * size * 0.6
  ruler.font = `600 ${size}px ${font}`
  return ruler.measureText(text).width
}

/** `text` in at most `max` lines of `width`, cut short with an ellipsis
 *  where it doesn't fit. Empty when not even a few letters would show. */
function wrap(text: string, size: number, width: number, max: number, font: string): string[] {
  const lines: string[] = []
  let rest = text.trim()
  while (rest) {
    if (widthOf(rest, size, font) <= width) return [...lines, rest]
    const chars = [...rest]
    const fitting = (end: string): string => {
      let n = chars.length
      while (n > 0 && widthOf(chars.slice(0, n).join('') + end, size, font) > width) n--
      return chars.slice(0, n).join('')
    }
    const fits = fitting('')
    const space = rest[fits.length] === ' ' ? fits.length : fits.lastIndexOf(' ')
    // Chinese and Japanese break anywhere; other words are kept whole.
    const line = space > 0 ? fits.slice(0, space) : /[\u3040-\u30ff\u3400-\u9fff]/.test(fits) ? fits : ''
    if (!line || lines.length === max - 1) {
      const cut = fitting('…').trimEnd()
      if ([...cut].length >= 3) return [...lines, cut + '…']
      // No room for this word: the line before says there's more.
      return lines.length ? [...lines.slice(0, -1), lines[lines.length - 1] + '…'] : []
    }
    lines.push(line)
    rest = rest.slice(line.length).trim()
  }
  return lines
}

/** What none of the codes cover: its name, and its percentage. */
export interface NotCoded { name: string; value: number }
/** Its block's colour on paper. (On screen it's the theme's.) */
const NOT_CODED_FILL = '#e8e8e8'

const isRtl = (text: string): boolean => /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(text)

/** Text whose left (or right) edge is at `x`, reading in its own direction. */
function textAt(edge: 'left' | 'right', name: string, rest: Omit<ChartText, 'direction' | 'anchor'>): ChartText {
  const rtl = isRtl(name)
  return { ...rest, direction: rtl ? 'rtl' : 'ltr', anchor: (edge === 'right') === rtl ? 'start' : 'end' }
}

function blocks(codes: ChartCode[], values: number[], width: number, height: number, rtl: boolean, font: string, removable: boolean, notCoded?: NotCoded): ChartItem[] {
  // Each block's gap is after it, so the last ones' fall outside.
  const all: { code: ChartCode; value: number; rest?: boolean }[] = codes.map((code, i) => ({ code, value: values[i] ?? 0 }))
  // (Not one that would say 0.0%.)
  if (notCoded && notCoded.value >= 0.05 && all.some((c) => c.value > 0)) all.push({ code: { guid: '', name: notCoded.name }, value: notCoded.value, rest: true })
  const placed = treemap(all, (c) => c.value, width + GAP, height + GAP)
  return placed.map(({ item: { code, value, rest }, x, y, width: w, height: h }) => {
    const [bw, bh] = [Math.max(w - GAP, w / 2), Math.max(h - GAP, h / 2)]
    const fill = rest ? NOT_CODED_FILL : hexOf(code.color)
    const size = bw >= 110 && bh >= 60 ? 12 : 10
    const line = size * 1.3
    // The name, with its percentage beneath if there's room.
    const rows = Math.floor((bh - PADDING * 1.5) / line)
    const name = rows > 0 ? wrap(code.name, size, bw - PADDING * 2, Math.min(3, Math.max(1, rows - 1)), font) : []
    const percent = formatPercent(value)
    const both = name.length > 0 && rows > name.length && widthOf(percent, size, font) <= bw - PADDING * 2
    return {
      code, label: percent, x, y, width: bw, height: bh, fill, shade: shadeOf(fill),
      radius: Math.min(RADIUS, bw / 4, bh / 4),
      texts: (both ? [...name, percent] : name).map((text, i) =>
        textAt(rtl ? 'right' : 'left', code.name, {
          text, size, ink: rest ? undefined : textOn(fill),
          x: rtl ? x + bw - PADDING : x + PADDING,
          y: y + PADDING + size * 0.8 + i * line,
          bold: i < name.length
        })
      ),
      labelled: both && !(name[name.length - 1].endsWith('…') && !code.name.endsWith('…')),
      ...(rest && { notCoded: true }),
      ...(removable && !rest && Math.min(bw, bh) >= REMOVE_SIZE + 4 && { remove: { x: rtl ? x + 2 + REMOVE_SIZE / 2 : x + bw - 2 - REMOVE_SIZE / 2, y: y + 2 + REMOVE_SIZE / 2 } })
    }
  })
}

/** The scale's step: round, with at most `most` of them to reach `max`. */
function stepFor(max: number, most: number): number {
  const unit = 10 ** Math.floor(Math.log10(max / most))
  return unit * ([1, 2, 5].find((n) => max / (n * unit) <= most + 1e-9) ?? 10)
}

/** The codes' rows, longest first. Those with a parent are beneath it, and
 *  a family is placed by what it comes to. Those not used come last. */
function rowsOf(codes: ChartCode[], values: number[]): { code: ChartCode; value: number; depth: number }[] {
  const nodes = codes.map((code, i) => ({ code, value: values[i] ?? 0 }))
  type Node = (typeof nodes)[number]
  const under = new Map<string | undefined, Node[]>()
  for (const n of nodes) under.set(n.code.parent, [...(under.get(n.code.parent) ?? []), n])
  const total = (n: Node): number => (under.get(n.code.guid) ?? []).reduce((sum, c) => sum + total(c), n.value)
  const list = (parent: string | undefined, depth: number): { code: ChartCode; value: number; depth: number }[] =>
    (under.get(parent) ?? [])
      .map((n) => ({ n, total: total(n) }))
      .sort((a, b) => b.total - a.total)
      .flatMap(({ n }) => [{ ...n, depth }, ...list(n.code.guid, depth + 1)])
  return list(undefined, 0)
}

/** Each code's name, its bar, and its percentage, row by row; and the
 *  scale, from nothing to a round number no less than the longest. */
function bars(codes: ChartCode[], values: number[], width: number, rtl: boolean, font: string, counts: boolean, removable: boolean): { items: ChartItem[]; ticks: ChartTick[] } {
  const format = counts ? (v: number) => formatNumber(v) : formatPercent
  const shown = rowsOf(codes, values).map((r) => ({ ...r, percent: format(r.value), indent: r.depth * INDENT }))
  if (shown.length === 0 || width <= 0) return { items: [], ticks: [] }
  const longest = Math.max(...shown.map((c) => c.value))
  const names = Math.min(width * 0.4, Math.max(...shown.map((c) => c.indent + widthOf(c.code.name, BAR_FONT, font))))
  const percents = Math.max(...shown.map((c) => widthOf(c.percent, BAR_FONT, font)))
  // The buttons that remove them are in a column before their names.
  const lead = removable ? REMOVE_SIZE + 2 : 0
  const from = lead + names + 10
  const room = Math.max(10, width - from - percents - 8)
  // From the side reading starts on.
  const at = (x: number) => (rtl ? width - x : x)
  const edge = rtl ? 'right' : 'left'
  // With none used there's nothing to scale.
  const roundStep = stepFor(longest || 1, Math.min(5, Math.max(1, Math.floor(room / 50))))
  // There's no half of a count.
  const step = counts ? Math.max(1, roundStep) : roundStep
  const steps = Math.ceil(longest / step - 1e-9)
  const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
  const ticks = longest === 0 ? [] : Array.from({ length: steps + 1 }, (_, i) => ({ x: at(from + (i / steps) * room), label: format(i * step, digits) }))
  const items = shown.map(({ code, value, percent, indent }, i) => {
    const long = value > 0 ? Math.max(2, (value / (steps * step)) * room) : 0
    const y = i * ROW + (ROW - BAR) / 2
    const base = i * ROW + ROW / 2 + BAR_FONT * 0.35
    const name = wrap(code.name, BAR_FONT, names - indent + 1, 1, font)[0] ?? ''
    const fill = hexOf(code.color)
    return {
      code, label: percent, x: rtl ? width - from - long : from, y, width: long, height: BAR, fill, shade: shadeOf(fill),
      radius: Math.min(3, long / 2),
      texts: [
        textAt(edge, code.name, { text: name, size: BAR_FONT, x: at(lead + indent), y: base, bold: false }),
        textAt(edge, percent, {
          text: percent, size: BAR_FONT, x: at(from + long + 6), y: base, bold: false,
          clear: { x: rtl ? width - from - long - 8 - widthOf(percent, BAR_FONT, font) : from + long + 4, width: widthOf(percent, BAR_FONT, font) + 4 }
        })
      ],
      labelled: name === code.name.trim(),
      ...(removable && { remove: { x: at(REMOVE_SIZE / 2), y: i * ROW + ROW / 2 } })
    }
  })
  return { items, ticks }
}

/** A line of the bars' scale, and the percentage it's at. */
export interface ChartTick { x: number; label: string }

/** (`height` is without the scale, SCALE_HEIGHT more, which only bars have.) */
export interface Chart { items: ChartItem[]; ticks: ChartTick[]; width: number; height: number }

/** The chart of `values` (one per code), `width` wide: the grid `height`
 *  high, the bars as high as they need. A right-to-left interface (`rtl`)
 *  has it the other way round. `font` is what it will be
 *  drawn in; with `counts`, bars' values are counts, not percentages; and
 *  `removable` ones have a button to remove them. The grid has a block for
 *  what's `notCoded`, if it's given. */
export function layoutChart(view: ChartView, codes: ChartCode[], values: number[], width: number, height: number, rtl: boolean, { font = SVG_FONT_FAMILY, counts = false, removable = false, notCoded }: { font?: string; counts?: boolean; removable?: boolean; notCoded?: NotCoded } = {}): Chart {
  if (view === 'grid') return { items: blocks(codes, values, width, height, rtl, font, removable, notCoded), ticks: [], width, height }
  const { items, ticks } = bars(codes, values, width, rtl, font, counts, removable)
  return { items, ticks, width, height: items.length * ROW }
}

/** The bars for paper: a drawing for every so many, each with the scale
 *  beneath it, as one that's taller than a page would be cut. */
export function barsPages(chart: Chart): string[] {
  const PER_PAGE = 40
  return Array.from({ length: Math.ceil(chart.items.length / PER_PAGE) }, (_, page) => {
    const top = page * PER_PAGE * ROW
    const items = chart.items.slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((b) => ({ ...b, y: b.y - top, texts: b.texts.map((l) => ({ ...l, y: l.y - top })) }))
    return chartSvg({ ...chart, items, height: items.length * ROW })
  })
}

/** Each chart's gradients have their own ids: one in a hidden tab with the
 *  same ids would leave the items of the one in sight unpainted. */
let drawings = 0

/** The chart as SVG, for a page of paper, beneath `heading` if there is one. */
export function chartSvg({ items, ticks, width, height: high }: Chart, heading?: string): string {
  const height = high + (ticks.length ? SCALE_HEIGHT : 0)
  const n = (v: number) => v.toFixed(1)
  const font = `font-family="${escHtml(SVG_FONT_FAMILY)}"`
  const scale = ticks.map((k) =>
    `<line x1="${n(k.x)}" y1="0" x2="${n(k.x)}" y2="${high + 4}" stroke="#dddddd"/>` +
    `<text x="${n(k.x)}" y="${high + 15}" text-anchor="middle" font-size="${SCALE_FONT}" ${font} fill="#666666">${escHtml(k.label)}</text>`
  ).join('')
  const prefix = `chart-shade-${++drawings}`
  const shades = chartShades(items).map(({ fill, shade: [top, foot] }) =>
    `<linearGradient id="${shadeId(prefix, fill)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${foot}"/></linearGradient>`
  ).join('')
  const drawn = (shades && `<defs>${shades}</defs>`) + scale + items.map((b) =>
    `<rect x="${n(b.x)}" y="${n(b.y)}" width="${n(b.width)}" height="${n(b.height)}" rx="${n(b.radius)}" fill="${paintOf(prefix, b)}"/>` +
    b.texts.map((l) => `${l.clear ? `<rect x="${n(l.clear.x)}" y="${n(b.y)}" width="${n(l.clear.width)}" height="${n(b.height)}" fill="#ffffff"/>` : ''}<text x="${n(l.x)}" y="${n(l.y)}" direction="${l.direction}" text-anchor="${l.anchor}" font-size="${l.size}" font-weight="${l.bold ? 600 : 400}" ${font} fill="${l.ink ?? '#222222'}">${escHtml(l.text)}</text>`).join('')
  ).join('')
  if (heading === undefined) return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" class="wf-viz">${drawn}</svg>`
  const h = height + 32
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}" viewBox="0 0 ${width} ${h}"><rect width="${width}" height="${h}" fill="#ffffff"/>` +
    `<text x="0" y="18" font-size="14" font-weight="600" ${font} fill="#222222">${escHtml(heading)}</text><g transform="translate(0, 32)">${drawn}</g></svg>`
}
