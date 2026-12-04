/**
 * The Results Map window: a dot for every place the documents behind the
 * current query's results come from, with how many documents share a dot
 * beside it (when more than one). The main window sends the places
 * (ResultsMapData) and sends them again whenever the query or the
 * documents' locations change. Click a dot to zoom in to it and see its
 * place and documents; click a document to see its results in Query
 * Results.
 */
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { t as translate } from '../../i18n'
import type { Map as MlMap, GeoJSONSource, Popup } from 'maplibre-gl'
import type { ResultsMapData } from './results-map-data'
import { isDarkTheme, loadMapLibre, mapStyle } from './map-style'
import { addPlaces, fitPlaces, placesGeoJson } from './results-map-layers'

/** Bring `center` to the middle of the map at `zoom`, panning and zooming
 *  as one: each frame the spot is as much nearer the middle as the zoom is
 *  nearer its end. (easeTo's zoom outruns its pan, and flyTo's pan
 *  outruns its zoom: either looks like one, then the other.) Touching the
 *  map stops it. */
function zoomTo(map: MlMap, center: [number, number], zoom: number): void {
  stopZoom?.()
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const z0 = map.getZoom()
  const canvas = map.getCanvas()
  const p = map.project(center)
  const v0 = [p.x - canvas.clientWidth / 2, p.y - canvas.clientHeight / 2]
  if (reduced) { map.jumpTo({ center, zoom }); return }
  const start = performance.now()
  const DURATION = 700
  let frame = 0
  const stop = (): void => {
    cancelAnimationFrame(frame)
    canvas.removeEventListener('pointerdown', stop)
    canvas.removeEventListener('wheel', stop)
    if (stopZoom === stop) stopZoom = null
  }
  const step = (now: number): void => {
    const t = Math.min(1, (now - start) / DURATION)
    // Ease in and out.
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
    // `offset` puts the spot that far from the middle.
    map.easeTo({ center, zoom: z0 + (zoom - z0) * e, offset: [v0[0] * (1 - e), v0[1] * (1 - e)], duration: 0 })
    if (t < 1) frame = requestAnimationFrame(step)
    else stop()
  }
  canvas.addEventListener('pointerdown', stop)
  canvas.addEventListener('wheel', stop, { passive: true })
  stopZoom = stop
  frame = requestAnimationFrame(step)
}
let stopZoom: (() => void) | null = null

export function ResultsMapWindow() {
  const { t } = useTranslation()
  const [data, setData] = useState<ResultsMapData | null>(null)
  const [offline, setOffline] = useState(false)
  const [ready, setReady] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const dataRef = useRef<ResultsMapData | null>(null)
  dataRef.current = data
  const popup = useRef<Popup | null>(null)

  useEffect(() => {
    const apply = (d: ResultsMapData | null) => {
      if (!d) return
      setData(d)
      if (d.theme) document.documentElement.setAttribute('data-theme', d.theme)
    }
    void window.api.getResultsMapData().then(apply)
    return window.api.onResultsMapData(apply)
  }, [])

  // Make the map once.
  useEffect(() => {
    let cancelled = false
    let observer: MutationObserver | null = null
    void (async () => {
      let ml, style
      try {
        ml = await loadMapLibre()
        style = await mapStyle(isDarkTheme())
      } catch {
        if (!cancelled) setOffline(true)
        return
      }
      if (cancelled || !box.current) return
      const map = new ml.Map({
        container: box.current, style, center: [0, 20], zoom: 1,
        attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false
      })
      map.touchZoomRotate?.disableRotation()
      map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right')
      mapRef.current = map
      if (import.meta.env.DEV) (box.current as unknown as { map?: MlMap }).map = map
      let first = true
      map.on('style.load', () => {
        addPlaces(map, dataRef.current, isDarkTheme())
        if (first) fitPlaces(map, dataRef.current)
        first = false
        setReady(true)
      })
      map.on('error', (e) => console.warn('map:', e.error?.message ?? e))
      // A dot's documents, on clicking it.
      map.on('click', 'places', (e) => {
        const f = e.features?.[0]
        // A merged dot: zoom in until it parts.
        const cluster = f?.properties?.cluster_id as number | undefined
        if (f && cluster !== undefined) {
          const src = map.getSource('places') as GeoJSONSource
          void src.getClusterExpansionZoom(cluster).then((zoom) => {
            map.easeTo({ center: e.lngLat, zoom })
          })
          return
        }
        const i = f?.properties?.i as number | undefined
        const place = i === undefined ? undefined : dataRef.current?.places[i]
        if (!place) return
        // In to the dot, which ends in the middle: a point close up, a
        // region as close as shows all of it (never out from where the
        // view already is: then it's only brought to the middle). Not the
        // middle of a region's bounds: a country's take in far islands.
        let zoom = Math.max(map.getZoom(), 13)
        if (place.bbox) {
          const [w, s, e2, n] = place.bbox
          const cam = map.cameraForBounds([[w, s], [e2, n]], { padding: 60, maxZoom: 14 })
          zoom = Math.max(map.getZoom(), cam?.zoom ?? 0)
        }
        const to = { center: [place.lon, place.lat] as [number, number], zoom }
        zoomTo(map, to.center, to.zoom)
        popup.current?.remove()
        const el = document.createElement('div')
        el.className = 'results-map-popup'
        const title = document.createElement('div')
        title.className = 'results-map-popup-place'
        title.textContent = place.name
        el.appendChild(title)
        // Each document's name shows its results in Query Results.
        for (const d of place.documents) {
          const link = document.createElement('button')
          link.type = 'button'
          link.className = 'results-map-popup-doc'
          link.textContent = d.name
          link.title = translate('geo.resultsMap.showResults')
          link.addEventListener('click', () => window.api.sendResultsMapAction('show-document', d.guid))
          el.appendChild(link)
        }
        popup.current = new ml.Popup({ closeButton: true, maxWidth: '320px', focusAfterOpen: false }).setLngLat([place.lon, place.lat]).setDOMContent(el).addTo(map)
      })
      map.on('mouseenter', 'places', () => { map.getCanvas().style.cursor = 'pointer' })
      map.on('mouseleave', 'places', () => { map.getCanvas().style.cursor = '' })
      // Restyle with the theme.
      let dark = isDarkTheme()
      observer = new MutationObserver(() => {
        if (isDarkTheme() === dark) return
        dark = isDarkTheme()
        mapStyle(dark).then((s) => { setReady(false); map.setStyle(s) }).catch(() => {})
      })
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    })()
    return () => {
      cancelled = true
      observer?.disconnect()
      mapRef.current?.remove()
      mapRef.current = null
    }
  }, [])

  // New results: new dots, and the view fitted to them.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    popup.current?.remove()
    void (map.getSource('places') as GeoJSONSource | undefined)?.setData(placesGeoJson(data))
    fitPlaces(map, data)
  }, [data, ready])

  return (
    <div className="panel">
      <div className="panel-header">
        <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {data?.queryName ?? t('geo.resultsMap.title')}
        </span>
      </div>
      <div className="panel-content" style={{ display: 'flex', flexDirection: 'column', padding: '0 12px 12px', gap: 8 }}>
        <div role="status" style={{ display: 'flex', gap: 16, fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)' }}>
          <span>{t('geo.resultsMap.with', { count: data?.withLocation ?? 0 })}</span>
          <span>{t('geo.resultsMap.without', { count: data?.withoutLocation ?? 0 })}</span>
        </div>
        <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
          <div
            ref={box}
            role="application"
            aria-label={t('geo.resultsMap.mapLabel')}
            style={{ position: 'absolute', inset: 0, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border-color)', visibility: offline ? 'hidden' : 'visible' }}
          />
          {offline && (
            <div role="status" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 12, color: 'var(--text-muted)', fontSize: 12 }}>
              {t('geo.offline')}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
