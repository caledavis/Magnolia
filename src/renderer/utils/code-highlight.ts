import type React from 'react'

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const full = h.length === 3
    ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2]
    : h
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16)
  ]
}

export function blendColors(colors: string[], alpha: number): string {
  if (colors.length === 0) return 'transparent'
  if (colors.length === 1) {
    const [r, g, b] = hexToRgb(colors[0])
    return `rgba(${r}, ${g}, ${b}, ${alpha})`
  }
  let rSum = 0, gSum = 0, bSum = 0
  for (const c of colors) {
    const [r, g, b] = hexToRgb(c)
    rSum += r; gSum += g; bSum += b
  }
  const n = colors.length
  return `rgba(${Math.round(rSum / n)}, ${Math.round(gSum / n)}, ${Math.round(bSum / n)}, ${alpha})`
}

export function multiColorUnderline(colors: string[]): React.CSSProperties {
  if (colors.length === 0) return {}
  if (colors.length === 1) {
    return {
      borderBottom: `2px solid ${colors[0]}`,
      paddingBottom: 1
    }
  }
  const segmentWidth = 4
  const stops: string[] = []
  for (let i = 0; i < colors.length; i++) {
    const start = i * segmentWidth
    const end = (i + 1) * segmentWidth
    stops.push(`${colors[i]} ${start}px, ${colors[i]} ${end}px`)
  }
  const totalWidth = colors.length * segmentWidth
  return {
    backgroundImage: `repeating-linear-gradient(90deg, ${stops.join(', ')})`,
    backgroundSize: `${totalWidth}px 2.5px`,
    backgroundPosition: 'bottom left',
    backgroundRepeat: 'repeat-x',
    paddingBottom: 3
  }
}

/** A highlight's fill, as if drawn with a highlighter: barely any ink at
 *  the top of each line, a touch more along the bottom. `alpha` is its
 *  strength through the
 *  middle; text documents and PDFs share this, so they look alike. */
export function highlightFill(colors: string[], alpha: number): string {
  return `linear-gradient(to bottom, ${blendColors(colors, 0.01)}, ${blendColors(colors, alpha)} 45%, ${blendColors(colors, alpha + 0.07)})`
}

/** How round a highlight's ends are, as if drawn with a highlighter. */
export const HIGHLIGHT_RADIUS = 4

/** Rounded corners at a highlight's start and/or end, in the text's own
 *  direction (logical corners: a right-to-left line starts on the right).
 *  An end that runs on into the next coded span stays square, so a
 *  passage with several codes reads as one stroke. */
export function highlightCorners(start: boolean, end: boolean): React.CSSProperties {
  const s = start ? HIGHLIGHT_RADIUS : 0
  const e = end ? HIGHLIGHT_RADIUS : 0
  return { borderStartStartRadius: s, borderEndStartRadius: s, borderStartEndRadius: e, borderEndEndRadius: e }
}

/** The whole style of a coded stretch of text outside the document viewer
 *  (query results, the AI Assistance Viewer): the highlighter fill, its
 *  rounded ends, each wrapped line drawn as its own stroke, and the code's
 *  underline. `joins` says whether the stretch runs on into coded text
 *  before and after it, whose ends stay square. */
export function highlightStyle(colors: string[], alpha: number, joins: { before?: boolean; after?: boolean } = {}): React.CSSProperties {
  const underline = multiColorUnderline(colors)
  const fill = highlightFill(colors, alpha)
  return {
    ...underline,
    ...(underline.backgroundImage
      ? {
          backgroundImage: `${underline.backgroundImage as string}, ${fill}`,
          backgroundSize: `${(underline.backgroundSize as string) || '4px 2.5px'}, 100% 100%`,
          backgroundPosition: 'bottom left, top left',
          backgroundRepeat: 'repeat-x, no-repeat'
        }
      : { backgroundImage: fill }),
    WebkitBoxDecorationBreak: 'clone',
    boxDecorationBreak: 'clone',
    ...highlightCorners(!joins.before, !joins.after)
  }
}
