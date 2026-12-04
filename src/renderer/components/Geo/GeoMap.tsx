/**
 * A map (MapLibre, OpenFreeMap tiles) showing one location: a point as a
 * dot, a region as its outline. Optionally, in red, a Within box's distance:
 * a circle around a point, or the band that far out from a region's edge (a
 * Within box's distance), and a click handler to pick a point.
 *
 * MapLibre is loaded the first time a map is shown, so it costs nothing
 * until someone uses geotags. Without internet the map can't be drawn:
 * `onOffline` is called and a notice stands in its place.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Map as MlMap, GeoJSONSource } from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'
import { useTranslation } from 'react-i18next'
import type { GeoLocation } from '../../models/types'
import { bandGeoJson, bboxOf, circleGeoJson, grownBbox, locationGeoJson, polygonsOf } from '../../utils/geo'
import { isDarkTheme, mapStyle } from './map-style'

type MapLibre = typeof import('maplibre-gl')
let loading: Promise<MapLibre> | null = null
function loadMapLibre(): Promise<MapLibre> {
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

/** The data's credit on a preview: names, not words to translate. */
const CREDIT = '© OpenStreetMap, OpenFreeMap'

/** The colour of a Within box's distance. */
const DISTANCE_RED = '#dc2626'

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] }

function accent(): string {
  return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#007AFF'
}

/** Add the layers that draw the location and circle (again after a style
 *  change, which drops them). */
function addOverlay(map: MlMap): void {
  if (map.getSource('loc')) return
  const colour = accent()
  map.addSource('loc', { type: 'geojson', data: EMPTY })
  // A Within box's distance: a circle around a point, a band around a
  // region (circleGeoJson, bandGeoJson), shaded red.
  map.addSource('circle', { type: 'geojson', data: EMPTY })
  map.addLayer({
    id: 'circle-fill', type: 'fill', source: 'circle', filter: ['==', ['get', 'part'], 'area'],
    // No antialiased outlines: the band's cells would show their seams.
    paint: { 'fill-color': DISTANCE_RED, 'fill-opacity': 0.3, 'fill-antialias': false }
  })
  map.addLayer({ id: 'loc-fill', type: 'fill', source: 'loc', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': colour, 'fill-opacity': 0.15 } })
  map.addLayer({ id: 'loc-line', type: 'line', source: 'loc', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'line-color': colour, 'line-width': 1 } })
  map.addLayer({
    id: 'loc-point', type: 'circle', source: 'loc', filter: ['==', ['geometry-type'], 'Point'],
    paint: { 'circle-radius': 7, 'circle-color': colour, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 }
  })
}

export interface GeoMapProps {
  location?: GeoLocation | null
  /** A Within box's distance: around a point, a circle of it; around a
   *  region, a band of it outside the edge. */
  radiusKm?: number
  /** Clicking the map picks a point there. Without it the map is a still
   *  preview: no panning, zooming or picking. */
  onPick?: (lat: number, lon: number) => void
  onOffline?: () => void
  height: number
  /** Accessible name for the map. */
  label: string
}

export function GeoMap({ location, radiusKm, onPick, onOffline, height, label }: GeoMapProps) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const [ready, setReady] = useState(false)
  const [offline, setOffline] = useState(false)
  const pick = useRef(onPick)
  // Where the map was last clicked: a point put there leaves the view be.
  const clicked = useRef<[number, number] | null>(null)
  pick.current = onPick
  const offlineCb = useRef(onOffline)
  offlineCb.current = onOffline
  const interactive = !!onPick

  // Make the map once.
  useEffect(() => {
    let cancelled = false
    let observer: MutationObserver | null = null
    const failed = (): void => {
      if (cancelled) return
      setOffline(true)
      offlineCb.current?.()
    }
    void (async () => {
      let ml: MapLibre, style
      try {
        ml = await loadMapLibre()
        style = await mapStyle(isDarkTheme())
      } catch {
        failed()
        return
      }
      if (cancelled || !box.current) return
      const map = new ml.Map({
        container: box.current,
        style,
        center: [0, 20],
        zoom: 1,
        interactive,
        // A preview is too small for the control: its credit is a line of
        // text instead (below).
        attributionControl: interactive ? { compact: true } : false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false
      })
      map.touchZoomRotate?.disableRotation()
      mapRef.current = map
      // For the screenshot scripts: the map, found from its element.
      if (import.meta.env.DEV) (box.current as unknown as { map?: MlMap }).map = map
      if (interactive) map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right')
      map.on('style.load', () => {
        addOverlay(map)
        setReady(true)
      })
      map.on('click', (e) => {
        if (!pick.current) return
        clicked.current = [e.lngLat.lat, e.lngLat.lng]
        pick.current(e.lngLat.lat, e.lngLat.lng)
      })
      map.on('error', (e) => console.warn('map:', e.error?.message ?? e))
      if (interactive) map.getCanvas().style.cursor = 'crosshair'
      // Restyle with the theme.
      let dark = isDarkTheme()
      observer = new MutationObserver(() => {
        if (isDarkTheme() === dark) return
        dark = isDarkTheme()
        mapStyle(dark).then((s) => {
          setReady(false)
          map.setStyle(s)
        }).catch(() => {})
      })
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    })()
    return () => {
      cancelled = true
      observer?.disconnect()
      mapRef.current?.remove()
      mapRef.current = null
    }
  }, [interactive])

  // A Within box's distance, worked out once per place and distance.
  const distance = useMemo(() => {
    if (!location || !radiusKm) return null
    return polygonsOf(location).length > 0 ? bandGeoJson(location, radiusKm) : circleGeoJson(location.lat, location.lon, radiusKm)
  }, [location, radiusKm])

  // Draw the location (and its distance), and fit the view to them.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    void (map.getSource('loc') as GeoJSONSource | undefined)?.setData(location ? locationGeoJson(location) : EMPTY)
    void (map.getSource('circle') as GeoJSONSource | undefined)?.setData(distance ?? EMPTY
    )
    if (!location) return
    const pad = Math.min(40, height / 6)
    if (radiusKm) {
      const [w, s, e, n] = grownBbox(location, radiusKm)
      map.fitBounds([[w, s], [e, n]], { padding: pad, animate: false, maxZoom: 14 })
    } else if (location.kind === 'region') {
      const [w, s, e, n] = bboxOf(location)
      map.fitBounds([[w, s], [e, n]], { padding: pad, animate: false, maxZoom: 14 })
    } else {
      // A point clicked on the map: the view stays as it is.
      const c = clicked.current
      if (c && Math.abs(c[0] - location.lat) < 1e-4 && Math.abs(((c[1] - location.lon + 540) % 360) - 180) < 1e-4) return
      map.jumpTo({ center: [location.lon, location.lat], zoom: Math.max(map.getZoom(), interactive ? 12 : 10) })
    }
  }, [location, radiusKm, distance, ready, height, interactive])

  if (offline) {
    return (
      <div
        role="status"
        style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 12, border: '1px solid var(--border-color)', borderRadius: 6, color: 'var(--text-muted)', fontSize: 12, background: 'var(--bg-secondary)' }}
      >
        {t('geo.offline')}
      </div>
    )
  }
  return (
    <div style={{ position: 'relative' }}>
      <div
        ref={box}
        role="application"
        aria-label={label}
        style={{ height, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}
      />
      {!interactive && (
        <div
          style={{ position: 'absolute', insetInlineEnd: 2, bottom: 2, fontSize: 7, lineHeight: '9px', padding: '0 3px', borderRadius: 3, background: 'rgba(255,255,255,0.75)', color: '#333', pointerEvents: 'none' }}
        >
          {CREDIT}
        </div>
      )}
    </div>
  )
}
