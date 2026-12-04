/**
 * The Results Map window: a dot for every place the documents behind the
 * current query's results come from, with how many documents share a dot
 * beside it (when more than one). The main window sends the places
 * (ResultsMapData) and sends them again whenever the query or the
 * documents' locations change. Click a dot to see its documents.
 */
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Map as MlMap, GeoJSONSource, Popup } from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'
import type { ResultsMapData } from './results-map-data'
import { isDarkTheme, loadMapLibre, mapStyle } from './map-style'

function accent(): string {
  return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#007AFF'
}

function placesGeoJson(data: ResultsMapData | null): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: (data?.places ?? []).map((p, i) => ({
      type: 'Feature',
      properties: { i, count: p.documents.length },
      geometry: { type: 'Point', coordinates: [p.lon, p.lat] }
    }))
  }
}

/** The dots and their counts (again after a style change, which drops
 *  them). Dots close together at this zoom merge into one, counting the
 *  documents of all of them, and part again as the map zooms in. */
function addPlaces(map: MlMap, data: ResultsMapData | null): void {
  if (map.getSource('places')) return
  map.addSource('places', {
    type: 'geojson', data: placesGeoJson(data),
    cluster: true, clusterRadius: 40, clusterMaxZoom: 14,
    clusterProperties: { count: ['+', ['get', 'count']] }
  })
  map.addLayer({
    id: 'places', type: 'circle', source: 'places',
    paint: {
      'circle-radius': ['case', ['has', 'point_count'], 9, 7],
      'circle-color': accent(), 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2
    }
  })
  // How many documents a dot holds, beside it, when more than one.
  map.addLayer({
    id: 'place-counts', type: 'symbol', source: 'places', filter: ['>', ['get', 'count'], 1],
    layout: {
      'text-field': ['number-format', ['get', 'count'], {}], 'text-font': ['Metropolis Bold'], 'text-size': 13,
      'text-anchor': 'left', 'text-offset': [0.9, 0], 'text-allow-overlap': true, 'text-ignore-placement': true
    },
    paint: { 'text-color': isDarkTheme() ? '#ffffff' : '#1f2937', 'text-halo-color': isDarkTheme() ? '#111827' : '#ffffff', 'text-halo-width': 2 }
  })
}

/** Fit the view to the dots: all of them, a little way round. */
function fit(map: MlMap, data: ResultsMapData | null): void {
  const places = data?.places ?? []
  if (places.length === 0) return
  if (places.length === 1) {
    map.jumpTo({ center: [places[0].lon, places[0].lat], zoom: 10 })
    return
  }
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
  for (const p of places) {
    w = Math.min(w, p.lon); e = Math.max(e, p.lon)
    s = Math.min(s, p.lat); n = Math.max(n, p.lat)
  }
  map.fitBounds([[w, s], [e, n]], { padding: 60, animate: false, maxZoom: 12 })
}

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
        addPlaces(map, dataRef.current)
        if (first) fit(map, dataRef.current)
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
        popup.current?.remove()
        const el = document.createElement('div')
        el.className = 'results-map-popup'
        const title = document.createElement('div')
        title.className = 'results-map-popup-place'
        title.textContent = place.name
        el.appendChild(title)
        for (const d of place.documents) {
          const row = document.createElement('div')
          row.textContent = d.name
          el.appendChild(row)
        }
        popup.current = new ml.Popup({ closeButton: true, maxWidth: '320px' }).setLngLat([place.lon, place.lat]).setDOMContent(el).addTo(map)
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
    fit(map, data)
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
