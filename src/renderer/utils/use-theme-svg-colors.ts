import { useCallback, useEffect, useMemo, useState } from 'react'
import { flushSync } from 'react-dom'

/**
 * Resolve a fixed set of theme CSS variables into concrete colours.
 *
 * Why: chart components save themselves as standalone SVG via
 * `chartRef.current.outerHTML`. SVG presentation attributes accept
 * `var(...)` while the SVG lives inside the app document (browser
 * resolves it from the cascade), but a standalone .svg file has no
 * stylesheet, so attribute values like `stroke="var(--border-color)"`
 * fall back to defaults — usually invisible (no stroke) or wrong
 * (black instead of theme text colour). Vector editors like Affinity
 * Designer / Inkscape exhibit the same problem.
 *
 * Passing the resolved colour into the SVG attribute keeps the
 * in-app render unchanged (same final colour) while making the
 * exported file self-contained.
 *
 * The hook re-reads on `data-theme` changes so the chart restyles
 * live when the user switches themes.
 */
/**
 * Proportional font stack for charts that leave the app: SVG files and
 * reports. On screen they're in the interface's font (see useChartFont).
 *
 * Why not the global `--font-family` stack: that one starts with
 * `-apple-system` / `BlinkMacSystemFont`, which are CSS keywords
 * the browser maps to the OS UI font. SVG / vector editors take
 * font-family literally — they skip those keywords, skip Segoe UI
 * (Windows), Roboto, Oxygen, and land on Ubuntu (often the first
 * one actually installed on a Mac) which looks nothing like the
 * in-app font. This stack uses real installed font names so
 * Affinity / Inkscape render in something close to the system UI
 * font on every platform.
 */
export const SVG_FONT_FAMILY =
  "'Helvetica Neue', Helvetica, Arial, sans-serif"

/** The interface's own font, as a list a canvas can measure with too. */
function interfaceFont(): string {
  return getComputedStyle(document.documentElement).getPropertyValue('--font-family').replace(/\s+/g, ' ').trim() || SVG_FONT_FAMILY
}

/** The font for a chart: the interface's (`onScreen`), except in
 *  `forExport`, which draws the chart in SVG_FONT_FAMILY while `read` takes
 *  a copy of it. */
export function useChartFont(): { font: string; onScreen: string; forExport: <T>(read: () => T) => T } {
  const [exporting, setExporting] = useState(false)
  const [onScreen] = useState(interfaceFont)
  const forExport = useCallback(<T,>(read: () => T): T => {
    flushSync(() => setExporting(true))
    try {
      return read()
    } finally {
      setExporting(false)
    }
  }, [])
  return { font: exporting ? SVG_FONT_FAMILY : onScreen, onScreen, forExport }
}

interface ThemeSvgColors {
  textPrimary: string
  textSecondary: string
  textMuted: string
  borderColor: string
  bgTertiary: string
  bgPanel: string
  accent: string
}

const FALLBACKS: ThemeSvgColors = {
  textPrimary: '#1a1a1a',
  textSecondary: '#525252',
  textMuted: '#888888',
  borderColor: '#d0d0d0',
  bgTertiary: '#f5f5f5',
  bgPanel: '#ffffff',
  accent: '#007AFF'
}

export function useThemeSvgColors(): ThemeSvgColors {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const el = document.documentElement
    const obs = new MutationObserver(() => setTick((t) => t + 1))
    obs.observe(el, { attributes: true, attributeFilter: ['data-theme'] })
    return () => obs.disconnect()
  }, [])
  return useMemo(() => {
    const cs = getComputedStyle(document.documentElement)
    const read = (name: string, fallback: string) =>
      cs.getPropertyValue(name).trim() || fallback
    return {
      textPrimary: read('--text-primary', FALLBACKS.textPrimary),
      textSecondary: read('--text-secondary', FALLBACKS.textSecondary),
      textMuted: read('--text-muted', FALLBACKS.textMuted),
      borderColor: read('--border-color', FALLBACKS.borderColor),
      bgTertiary: read('--bg-tertiary', FALLBACKS.bgTertiary),
      bgPanel: read('--bg-panel', FALLBACKS.bgPanel),
      accent: read('--accent', FALLBACKS.accent)
    }
    // The colours come from the page's CSS, which React can't see change:
    // `tick` (bumped when the theme does) says when to read them again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick])
}
