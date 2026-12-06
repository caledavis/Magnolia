/**
 * Zooming a map in to a dot that was clicked (the Results Map, and Results
 * in Documents' Map view).
 */
import type { Map as MlMap } from 'maplibre-gl'

/** Bring `center` to the middle of the map at `zoom`, panning and zooming
 *  as one: each frame the spot is as much nearer the middle as the zoom is
 *  nearer its end. (easeTo's zoom outruns its pan, and flyTo's pan
 *  outruns its zoom: either looks like one, then the other.) Touching the
 *  map stops it. `done` runs when it ends, or is stopped by a touch (not
 *  when another zoom takes over). */
export function zoomTo(map: MlMap, center: [number, number], zoom: number, done?: () => void): void {
  stopZoom?.()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const z0 = map.getZoom()
  const canvas = map.getCanvas()
  const p = map.project(center)
  const v0 = [p.x - canvas.clientWidth / 2, p.y - canvas.clientHeight / 2]
  if (reduced) { map.jumpTo({ center, zoom }); done?.(); return }
  const start = performance.now()
  const DURATION = 700
  let frame = 0
  const stop = (): void => {
    cancelAnimationFrame(frame)
    canvas.removeEventListener('pointerdown', end)
    canvas.removeEventListener('wheel', end)
    if (stopZoom === stop) stopZoom = null
  }
  const end = (): void => { stop(); done?.() }
  const step = (now: number): void => {
    // Its map was closed (or switched away from): stop, and do nothing more.
    if (!canvas.isConnected) { stop(); return }
    const t = Math.min(1, (now - start) / DURATION)
    // Ease in and out.
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    // `offset` puts the spot that far from the middle.
    map.easeTo({ center, zoom: z0 + (zoom - z0) * e, offset: [v0[0] * (1 - e), v0[1] * (1 - e)], duration: 0 })
    if (t < 1) frame = requestAnimationFrame(step)
    else end()
  }
  canvas.addEventListener('pointerdown', end)
  canvas.addEventListener('wheel', end, { passive: true })
  stopZoom = stop
  frame = requestAnimationFrame(step)
}
let stopZoom: (() => void) | null = null

/** Zoom in to a place: a point close up, a region as close as shows all of
 *  it (its `bbox`). Never out from where the view already is: then it's
 *  only brought to the middle. The dot ends in the middle (not a region's
 *  bounds' middle: a country's take in far islands). */
export function zoomToPlace(map: MlMap, place: { lat: number; lon: number; bbox?: [number, number, number, number] }, done?: () => void): void {
  let zoom = Math.max(map.getZoom(), 13)
  if (place.bbox) {
    const [w, s, e, n] = place.bbox
    const cam = map.cameraForBounds([[w, s], [e, n]], { padding: 60, maxZoom: 14 })
    zoom = Math.max(map.getZoom(), cam?.zoom ?? 0)
  }
  zoomTo(map, [place.lon, place.lat], zoom, done)
}
