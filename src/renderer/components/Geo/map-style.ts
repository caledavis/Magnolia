/**
 * The map's look: OpenFreeMap's "bright" style (or "dark", for the dark
 * themes) with the changes made for GPXRouteBuilder's "Bright" map: place
 * names in Metropolis, bold capitals in a soft warm brown; quieter road
 * casings, paths and water names; no buildings, points of interest or
 * neighbourhood names. A map that's about where documents are, not how to
 * get around.
 *
 * The High Contrast theme has a map of its own, after Stamen's Toner (the
 * best-known high-contrast map) turned round to the theme's black: black
 * land, place names in bold white, white borders, roads in shades of grey
 * (lighter the bigger), water edged and named in cyan; no land cover,
 * paths, railways or road names. Every line at least 3:1 against the black and every label
 * at least 4.5:1 (WCAG 1.4.11 and 1.4.3).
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

/** The High Contrast theme's colours (its own: --text-primary white,
 *  --quote-icon-color cyan). Contrast against the black: white 21:1,
 *  cyan 16.7:1, #d9d9d9 14.6:1, #cccccc 13.1:1, #a6a6a6 8.4:1, #8c8c8c
 *  6.4:1. Borders
 *  white and roads grey, so the borders and names stand out. */
const HC = {
  land: '#000000',
  water: '#04161c',
  coast: '#00ffff',
  border: '#ffffff',
  state: '#cccccc',
  road: '#a6a6a6',
  street: '#8c8c8c',
  motorway: '#d9d9d9',
  label: '#ffffff',
  halo: '#000000'
}

/** The dark style, restyled, recoloured for High Contrast (see above). */
function contrast(style: StyleSpecification): StyleSpecification {
  const out: Layer[] = []
  for (const layer of style.layers as Layer[]) {
    const src = layer['source-layer'] || ''
    const id = (layer.id || '').toLowerCase()
    const paint = (layer.paint = layer.paint || {})
    if (layer.type === 'background') {
      paint['background-color'] = HC.land
    } else if (layer.type === 'fill') {
      // Water, and its edge in cyan (the line, not the fill, against the
      // black). No land cover, parks, airports or piers: low-contrast
      // patches that say nothing about where documents are.
      if (src !== 'water') continue
      paint['fill-color'] = HC.water
      delete paint['fill-outline-color']
      out.push(layer)
      out.push({
        id: 'hc-coastline', type: 'line', source: (layer as { source?: string }).source, 'source-layer': 'water',
        ...(layer.filter ? { filter: layer.filter } : {}),
        paint: { 'line-color': HC.coast, 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.6, 8, 1.2, 14, 1.8] }
      } as unknown as Layer)
      continue
    } else if (layer.type === 'line') {
      if (src === 'waterway') {
        paint['line-color'] = HC.coast
        paint['line-opacity'] = 1
      } else if (src === 'boundary') {
        // Land borders only (sea borders would be a second coast), sharp:
        // countries solid white, states dashed.
        layer.filter = ['all', layer.filter ?? true, ['!=', ['get', 'maritime'], 1]]
        const state = id.includes('state')
        paint['line-color'] = state ? HC.state : HC.border
        paint['line-opacity'] = 1
        delete paint['line-blur']
        paint['line-width'] = state
          ? ['interpolate', ['linear'], ['zoom'], 3, 0.8, 10, 1.2, 16, 2]
          : ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 1.5, 12, 2.5]
        if (state) paint['line-dasharray'] = [3, 2]
        else delete paint['line-dasharray']
      } else if (src === 'transportation') {
        // Motorways from zoom 6, main roads from 9 (the 'subtle' layer to
        // 11, then the full one), streets from 12; thin, without casings.
        // Not the motorways' own low-zoom copy, paths or railways.
        if (id.includes('casing')) continue
        const motorway = id.includes('motorway')
        const major = id.includes('major')
        const street = id === 'highway_minor'
        if (!motorway && !major && !street) continue
        if (motorway && id.includes('subtle')) continue
        layer.minzoom = Math.max(layer.minzoom ?? 0, motorway ? 6 : major ? 9 : 12)
        paint['line-color'] = motorway ? HC.motorway : major ? HC.road : HC.street
        paint['line-opacity'] = 1
        paint['line-width'] = street
          ? ['interpolate', ['linear'], ['zoom'], 12, 0.5, 14, 1, 18, 4]
          : ['interpolate', ['linear'], ['zoom'], 6, 0.6, 10, 1.2, 14, 2.5, 18, 6]
      } else {
        continue
      }
    } else if (layer.type === 'symbol') {
      // No road names, shields or one-way arrows.
      if (src === 'transportation' || src === 'transportation_name') continue
      paint['text-color'] = src === 'water_name' || src === 'waterway' ? HC.coast : HC.label
      paint['text-halo-color'] = HC.halo
      paint['text-halo-width'] = 2
      paint['text-halo-blur'] = 0
      delete paint['text-opacity']
      if (src === 'place') {
        const f = layer.layout?.['text-font']
        if (Array.isArray(f)) layer.layout!['text-font'] = (f as string[]).map((x) => x.replace('Regular', 'Bold').replace('Medium Italic', 'Bold Italic'))
      }
    } else {
      continue
    }
    out.push(layer)
  }
  style.layers = out as LayerSpecification[]
  return style
}

/** A theme's map: light, dark or High Contrast. */
export type MapTheme = 'light' | 'dark' | 'contrast'

const cache = new Map<MapTheme, Promise<StyleSpecification>>()

/** The map style for a theme, fetched once per session. A failed fetch (no
 *  internet) isn't kept, so the next map tries again. */
export function mapStyle(theme: MapTheme): Promise<StyleSpecification> {
  let p = cache.get(theme)
  if (!p) {
    const dark = theme !== 'light'
    p = fetch(dark ? STYLE_URL.dark : STYLE_URL.light)
      .then((r) => {
        if (!r.ok) throw new Error(`map style: ${r.status}`)
        return r.json() as Promise<StyleSpecification>
      })
      .then((s) => restyle(s, dark))
      .then((s) => (theme === 'contrast' ? contrast(s) : s))
    p.catch(() => cache.delete(theme))
    cache.set(theme, p)
  }
  return p.then((s) => structuredClone(s))
}

/** The map for the app's theme. */
export function mapTheme(): MapTheme {
  const theme = document.documentElement.getAttribute('data-theme')
  return theme === 'high-contrast' ? 'contrast' : theme === 'magnolia-dark' ? 'dark' : 'light'
}

/** Whether the app is in a dark theme (Magnolia Dark, High Contrast). */
export function isDarkTheme(): boolean {
  return mapTheme() !== 'light'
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
