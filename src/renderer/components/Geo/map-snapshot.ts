/**
 * A picture of the Results Map's dots, for a report: the map is drawn
 * offscreen (light, as a report's page is), waited on until its tiles and
 * labels are in, and taken as a PNG data URL. Null when it can't be drawn
 * (no internet, say), so the report says so instead.
 */
import { loadMapLibre, mapStyle } from './map-style'
import { addPlaces, fitPlaces } from './results-map-layers'
import type { ResultsMapData } from './results-map-data'

/** Longest a picture may take (tiles over a slow connection). */
const TIMEOUT_MS = 20000

export async function snapshotResultsMap(data: ResultsMapData, width: number, height: number): Promise<string | null> {
  let host: HTMLDivElement | null = null
  let map: import('maplibre-gl').Map | null = null
  try {
    const ml = await loadMapLibre()
    const style = await mapStyle('light')
    host = document.createElement('div')
    // Offscreen, at the picture's size.
    Object.assign(host.style, { position: 'fixed', left: '-10000px', top: '0', width: `${width}px`, height: `${height}px` })
    document.body.appendChild(host)
    const m = new ml.Map({
      container: host, style, interactive: false, attributionControl: false, fadeDuration: 0,
      // Sharp in print.
      pixelRatio: 2,
      canvasContextAttributes: { preserveDrawingBuffer: true }
    })
    map = m
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('map timed out')), TIMEOUT_MS)
      m.once('style.load', () => {
        addPlaces(m, data, false)
        if (data.places.length) fitPlaces(m, data, 30)
        m.once('idle', () => { clearTimeout(timer); resolve() })
      })
      m.on('error', (e) => console.warn('report map:', e.error?.message ?? e))
    })
    return m.getCanvas().toDataURL('image/png')
  } catch (err) {
    console.warn('report map:', err)
    return null
  } finally {
    map?.remove()
    host?.remove()
  }
}
