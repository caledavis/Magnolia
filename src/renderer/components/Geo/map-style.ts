/**
 * The map's look: OpenFreeMap's "bright" style (or "dark", for the dark
 * themes) with the changes made for GPXRouteBuilder's "Bright" map: place
 * names in Metropolis, bold capitals in a soft warm brown; quieter road
 * casings, paths and water names; no buildings, points of interest or
 * neighbourhood names. A map that's about where documents are, not how to
 * get around.
 *
 * Tiles: OpenFreeMap (OpenMapTiles schema, OpenStreetMap data). Fonts: the
 * OpenMapTiles font server, which hosts Metropolis. Both free, both open.
 */
import type { StyleSpecification, LayerSpecification } from 'maplibre-gl'

const STYLE_URL = { light: 'https://tiles.openfreemap.org/styles/bright', dark: 'https://tiles.openfreemap.org/styles/dark' }

type Json = unknown
/** A layer as edited here: its layout and paint as plain records. */
type Layer = Omit<LayerSpecification, 'layout' | 'paint' | 'filter'> & { layout?: Record<string, Json>; paint?: Record<string, Json>; filter?: Json; 'source-layer'?: string }

/** Scale every size in a text-size value, leaving interpolate/step's own
 *  arguments (the interpolation type and the zoom input) alone. */
function scaleTextSize(expr: Json, factor: number): Json {
  if (typeof expr === 'number') return expr * factor
  if (!Array.isArray(expr)) return expr
  const op = expr[0]
  return expr.map((item, i) => {
    if (typeof item === 'number') {
      if ((op === 'interpolate' || op === 'step') && (i === 1 || i === 2)) return item
      return item * factor
    }
    return Array.isArray(item) ? scaleTextSize(item, factor) : item
  })
}

/** The dark style's colours for what the bright style's changes recolour. */
const INK = {
  light: { place: '#5a4e42', placeHalo: 'rgba(248,244,240,0.85)', water: 'rgba(100,140,180,0.7)', waterHalo: 'rgba(255,255,255,0.6)', path: 'rgba(180,155,130,0.25)', lineHalo: 'rgba(255,255,255,0.85)' },
  dark: { place: '#d9cfc2', placeHalo: 'rgba(20,20,24,0.85)', water: 'rgba(140,175,210,0.75)', waterHalo: 'rgba(20,20,24,0.6)', path: 'rgba(200,180,160,0.25)', lineHalo: 'rgba(20,20,24,0.85)' }
}

const FONTS: Record<string, string> = {
  'Noto Sans Bold Italic': 'Metropolis Bold Italic',
  'Noto Sans Bold': 'Metropolis Bold',
  'Noto Sans Italic': 'Metropolis Medium Italic',
  'Noto Sans Regular': 'Metropolis Regular'
}

function restyle(style: StyleSpecification, dark: boolean): StyleSpecification {
  const ink = dark ? INK.dark : INK.light
  style.glyphs = 'https://fonts.openmaptiles.org/{fontstack}/{range}.pbf'
  const fonts = (l: Layer): string[] | undefined => {
    const f = l.layout?.['text-font']
    return Array.isArray(f) && f.every((x) => typeof x === 'string') ? (f as string[]) : undefined
  }
  for (const layer of style.layers as Layer[]) {
    const f = fonts(layer)
    if (f) layer.layout!['text-font'] = f.map((x) => FONTS[x] || x)
    const src = layer['source-layer'] || ''
    const id = (layer.id || '').toLowerCase()

    // Places: bold capitals, softer ink; towns and villages smaller.
    if (src === 'place' && /city|town|village|place|country/.test(id)) {
      layer.layout = layer.layout || {}
      layer.layout['text-transform'] = 'uppercase'
      layer.layout['text-letter-spacing'] = 0.15
      const pf = fonts(layer)
      if (pf) layer.layout['text-font'] = pf.map((x) => x.replace('Regular', 'Bold').replace('Medium Italic', 'Bold Italic'))
      layer.paint = layer.paint || {}
      layer.paint['text-color'] = ink.place
      layer.paint['text-halo-color'] = ink.placeHalo
      const village = id.includes('village')
      if (village || id.includes('town')) {
        if (layer.layout['text-size'] !== undefined) layer.layout['text-size'] = scaleTextSize(layer.layout['text-size'], 0.78)
        const vf = fonts(layer)
        if (village && vf) layer.layout['text-font'] = vf.map((x) => x.replace('Bold Italic', 'Medium Italic').replace(/\bBold\b/, 'Regular'))
      }
    }

    // Water names: small, upright capitals.
    if ((src === 'water_name' || src === 'waterway') && layer.type === 'symbol') {
      layer.layout = layer.layout || {}
      if (layer.layout['text-size'] !== undefined) layer.layout['text-size'] = scaleTextSize(layer.layout['text-size'], 0.6)
      layer.layout['text-transform'] = 'uppercase'
      layer.layout['text-letter-spacing'] = 0.1
      const wf = fonts(layer)
      if (wf) layer.layout['text-font'] = wf.map((x) => x.replace('Medium Italic', 'Regular').replace('Bold Italic', 'Bold').replace(' Italic', ''))
      layer.paint = layer.paint || {}
      layer.paint['text-color'] = ink.water
      layer.paint['text-halo-color'] = ink.waterHalo
      layer.paint['text-halo-width'] = 1
      layer.paint['text-translate'] = [0, 2]
      layer.paint['text-translate-anchor'] = 'map'
    }

    // Road casings: faint.
    if (id.includes('casing') && layer.type === 'line') {
      layer.paint = layer.paint || {}
      const op = layer.paint['line-opacity']
      layer.paint['line-opacity'] = typeof op === 'number' ? op * 0.2 : 0.2
      const col = layer.paint['line-color']
      if (!dark && typeof col === 'string' && (col.includes('e9ac') || col.includes('cfcd'))) layer.paint['line-color'] = '#d4a876'
    }

    // Paths: a faint solid line.
    if (src === 'transportation' && layer.type === 'line') {
      const filter = JSON.stringify(layer.filter || '').toLowerCase()
      if (id.includes('path') || id.includes('pedestrian') || filter.includes('"path"') || filter.includes('"pedestrian"')) {
        layer.paint = layer.paint || {}
        delete layer.paint['line-dasharray']
        layer.paint['line-color'] = ink.path
        layer.paint['line-opacity'] = 1
      }
    }

    // Every label a little smaller; labels along lines sit on them.
    if (layer.type === 'symbol') {
      layer.layout = layer.layout || {}
      if (layer.layout['text-size'] !== undefined) layer.layout['text-size'] = scaleTextSize(layer.layout['text-size'], 0.85)
      const placement = layer.layout['symbol-placement']
      if (placement === 'line' || placement === 'line-center') {
        delete layer.layout['text-line-height']
        layer.paint = layer.paint || {}
        layer.paint['text-translate'] = [0, 2]
        layer.paint['text-translate-anchor'] = 'map'
        layer.paint['text-halo-color'] = ink.lineHalo
        layer.paint['text-halo-width'] = 1.5
      } else if (
        layer.layout['text-field'] !== undefined &&
        (src === 'transportation_name' || /motorway|trunk|primary|road-number|shield/.test(id))
      ) {
        // Road numbers in their shields: Metropolis sits high, nudge it down.
        layer.paint = layer.paint || {}
        if (!layer.paint['text-translate']) {
          layer.paint['text-translate'] = [0, 1]
          layer.paint['text-translate-anchor'] = 'viewport'
        }
      }
    }
  }

  // No buildings, points of interest or neighbourhood names.
  style.layers = (style.layers as Layer[]).filter((l): boolean => {
    const id = (l.id || '').toLowerCase()
    const src = (l['source-layer'] || '').toLowerCase()
    if (src === 'building' || id.includes('building')) return false
    if (src === 'poi' || id.includes('poi')) return false
    if (src === 'place' && l.type === 'symbol') {
      const lf = JSON.stringify(l.layout?.['text-font'] || '').toLowerCase()
      if (!id.includes('village') && lf.includes('italic')) return false
      const filter = JSON.stringify(l.filter || '').toLowerCase()
      if (/suburb|neighbourhood|quarter|subplace|district|allotments/.test(filter) || /suburb|neighbourhood|quarter|subplace/.test(id)) return false
    }
    return true
  }) as LayerSpecification[]
  return style
}

const cache = new Map<boolean, Promise<StyleSpecification>>()

/** The map style for a light or dark theme, fetched once per session. A
 *  failed fetch (no internet) isn't kept, so the next map tries again. */
export function mapStyle(dark: boolean): Promise<StyleSpecification> {
  let p = cache.get(dark)
  if (!p) {
    p = fetch(dark ? STYLE_URL.dark : STYLE_URL.light)
      .then((r) => {
        if (!r.ok) throw new Error(`map style: ${r.status}`)
        return r.json() as Promise<StyleSpecification>
      })
      .then((s) => restyle(s, dark))
    p.catch(() => cache.delete(dark))
    cache.set(dark, p)
  }
  return p.then((s) => structuredClone(s))
}

/** Whether the app is in a dark theme (Magnolia Dark, High Contrast). */
export function isDarkTheme(): boolean {
  const theme = document.documentElement.getAttribute('data-theme')
  return theme === 'magnolia-dark' || theme === 'high-contrast'
}

export type MapLibre = typeof import('maplibre-gl')
let loading: Promise<MapLibre> | null = null
/** MapLibre, loaded the first time a map is shown. */
export function loadMapLibre(): Promise<MapLibre> {
  if (!loading) {
    loading = Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')]).then(([m]) => {
      const ml = ((m as { default?: MapLibre }).default ?? m) as MapLibre
      // MapLibre looks for its worker beside its own module, which isn't
      // where the bundle puts it (nor an http URL in the app): say where.
      // As pdf.js's worker is found (utils/pdfjs.ts).
      ml.setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href)
      return ml
    })
  }
  return loading
}
