/**
 * Results in Documents' Map view: a dot for every place the documents each
 * query finds come from, in the query's colour (a dot more than one query
 * found documents at is split between their colours), with a key above.
 * Click a dot to zoom in to it and list its documents by query (with the
 * groups each is in); click a document to see that query's results in it
 * in Query Results. With Group by in use, a checkbox for each group above,
 * all ticked to begin with: unticking one hides its documents.
 *
 * MapLibre is loaded the first time a map is shown. Without internet the
 * map can't be drawn, and a notice stands in its place.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Map as MlMap, Marker, Popup } from 'maplibre-gl'
import type { GeoLocation } from '../../models/types'
import { useTranslation } from 'react-i18next'
import { t as translate } from '../../i18n'
import { loadMapLibre, mapStyle, mapTheme, type MapLibre } from './map-style'
import { zoomToPlace } from './map-zoom'
import { buildQueriesMapData, inContrastColours, locatedIn, placeFill, type QueriesMapGroup, type QueriesMapPlace, type QueriesMapSeries } from './queries-map-data'

interface Props {
  series: QueriesMapSeries[]
  sources: { guid: string; name: string; sourceType?: string; location?: GeoLocation }[]
  /** Group by's groups (none without it). */
  groups: QueriesMapGroup[]
  /** A document clicked in a dot's list, under one of its queries. */
  onDocumentClick: (seriesId: string, documentGuid: string) => void
  height?: number
}

/** Bounds of every place, for fitting the view to them. */
function boundsOf(places: QueriesMapPlace[]): [[number, number], [number, number]] | null {
  if (places.length === 0) return null
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
  for (const p of places) {
    w = Math.min(w, p.lon); e = Math.max(e, p.lon)
    s = Math.min(s, p.lat); n = Math.max(n, p.lat)
  }
  return [[w, s], [e, n]]
}

export function QueriesMap({ series: given, sources, groups, onDocumentClick, height = 460 }: Props) {
  const { t } = useTranslation()
  // On the High Contrast map, the queries take colours of its own (the
  // presets' darker ones are lost against the black), in the key too.
  const [theme, setTheme] = useState(mapTheme)
  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(mapTheme()))
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])
  const series = useMemo(() => (theme === 'contrast' ? inContrastColours(given) : given), [theme, given])
  // The groups unticked: every group is shown to begin with, and a new one
  // (Group by changed) is too. All ticked shows every document (those in
  // no group as well).
  const [unticked, setUnticked] = useState<string[]>([])
  const shown = useMemo(() => groups.filter((g) => !unticked.includes(g.id)), [groups, unticked])
  const allShown = shown.length === groups.length
  const data = useMemo(
    () => buildQueriesMapData(series, sources, groups, allShown ? undefined : shown),
    [series, sources, groups, shown, allShown]
  )
  // Every place the queries' documents are at, ticked or not: the view is
  // fitted to these, so ticking groups doesn't move it.
  const allPlaces = useMemo(() => (allShown ? data.places : buildQueriesMapData(series, sources).places), [allShown, data, series, sources])
  const toggle = (id: string): void => setUnticked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const mlRef = useRef<MapLibre | null>(null)
  const markers = useRef<Marker[]>([])
  const popup = useRef<Popup | null>(null)
  const [ready, setReady] = useState(false)
  const [offline, setOffline] = useState(false)
  const latest = useRef({ series, onDocumentClick })
  latest.current = { series, onDocumentClick }

  // Make the map once.
  useEffect(() => {
    let cancelled = false
    let observer: MutationObserver | null = null
    void (async () => {
      let ml: MapLibre, style
      try {
        ml = await loadMapLibre()
        style = await mapStyle(mapTheme())
      } catch {
        if (!cancelled) setOffline(true)
        return
      }
      if (cancelled || !box.current) return
      mlRef.current = ml
      const map = new ml.Map({
        container: box.current, style, center: [0, 20], zoom: 1,
        attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, touchPitch: false
      })
      map.touchZoomRotate?.disableRotation()
      map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right')
      mapRef.current = map
      // For the screenshot scripts: the map, found from its element.
      if (import.meta.env.DEV) (box.current as unknown as { map?: MlMap }).map = map
      map.once('load', () => setReady(true))
      map.on('error', (e) => console.warn('map:', e.error?.message ?? e))
      // Restyle with the theme (the dots are elements of their own, and
      // stay).
      let theme = mapTheme()
      observer = new MutationObserver(() => {
        if (mapTheme() === theme) return
        theme = mapTheme()
        mapStyle(theme).then((s) => map.setStyle(s)).catch(() => {})
      })
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    })()
    return () => {
      cancelled = true
      observer?.disconnect()
      popup.current?.remove()
      mapRef.current?.remove()
      mapRef.current = null
    }
  }, [])

  // The places' layout, so the view is fitted again only when they change
  // (not when a count does, or groups are ticked).
  const placesKey = useMemo(() => allPlaces.map((p) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`).sort().join(';'), [allPlaces])

  // Draw the dots.
  useEffect(() => {
    const map = mapRef.current
    const ml = mlRef.current
    if (!map || !ml || !ready) return
    for (const m of markers.current) m.remove()
    markers.current = []
    popup.current?.remove()
    const colourOf = new Map(series.map((q) => [q.id, q.colour]))
    const labelOf = new Map(series.map((q) => [q.id, q.label]))
    for (const place of data.places) {
      const el = document.createElement('div')
      el.className = 'queries-map-marker'
      const dot = document.createElement('div')
      dot.className = 'queries-map-dot'
      dot.style.background = placeFill(place.seriesIds.map((id) => colourOf.get(id) ?? '#888'))
      dot.setAttribute('role', 'button')
      dot.tabIndex = 0
      dot.setAttribute('aria-label', translate('resultsInDocs.mapDot', { place: place.name, count: place.documents.length }))
      el.appendChild(dot)
      if (place.documents.length > 1) {
        const count = document.createElement('span')
        count.className = 'queries-map-count'
        count.textContent = String(place.documents.length)
        el.appendChild(count)
      }
      // The list opens once the dot has come to the middle, so it opens on
      // whichever side has room.
      const open = (): void => {
        popup.current?.remove()
        zoomToPlace(map, place, () => showList())
      }
      const showList = (): void => {
        popup.current?.remove()
        const body = document.createElement('div')
        body.className = 'results-map-popup'
        const title = document.createElement('div')
        title.className = 'results-map-popup-place'
        title.textContent = place.name
        body.appendChild(title)
        // The documents, under each query that found them.
        for (const id of place.seriesIds) {
          const head = document.createElement('div')
          head.className = 'queries-map-popup-query'
          const swatch = document.createElement('span')
          swatch.className = 'queries-map-swatch'
          swatch.style.background = colourOf.get(id) ?? '#888'
          head.append(swatch, document.createTextNode(labelOf.get(id) ?? ''))
          body.appendChild(head)
          for (const d of place.documents) {
            const n = d.counts[id]
            if (!n) continue
            const link = document.createElement('button')
            link.type = 'button'
            link.className = 'results-map-popup-doc'
            link.textContent = `${d.name} (${n})`
            link.title = translate('resultsInDocs.mapDocTitle')
            // Its groups, after it on the same line.
            const row = document.createElement('div')
            row.className = 'queries-map-doc'
            row.appendChild(link)
            if (d.groups.length > 0) {
              const inGroups = document.createElement('span')
              inGroups.className = 'queries-map-doc-groups'
              inGroups.textContent = d.groups.join(' · ')
              row.appendChild(inGroups)
            }
            link.addEventListener('click', () => latest.current.onDocumentClick(id, d.guid))
            body.appendChild(row)
          }
        }
        popup.current = new ml.Popup({ closeButton: true, maxWidth: '340px', focusAfterOpen: false, offset: 12 })
          .setLngLat([place.lon, place.lat]).setDOMContent(body).addTo(map)
      }
      dot.addEventListener('click', (e) => { e.stopPropagation(); open() })
      dot.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } })
      markers.current.push(new ml.Marker({ element: el, anchor: 'left', offset: [-9, 0] }).setLngLat([place.lon, place.lat]).addTo(map))
    }
  }, [data, series, ready])

  // Fit the view to the places when they change.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const b = boundsOf(allPlaces)
    if (!b) return
    map.fitBounds(b, { padding: 60, maxZoom: 10, animate: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placesKey, ready])

  return (
    <div>
      {/* The key: each query's colour, and how many of its documents are
          on the map. */}
      <div className="queries-map-key" role="list" aria-label={t('resultsInDocs.mapKey')}>
        {series.map((q) => (
          <span key={q.id} role="listitem" className="queries-map-key-item">
            <span className="queries-map-swatch" style={{ background: q.colour }} />
            <span className="queries-map-key-name">{q.label}</span>
            <span className="queries-map-key-count">{t('resultsInDocs.mapDocs', { count: data.located[q.id] ?? 0 })}</span>
          </span>
        ))}
      </div>
      <div role="status" style={{ fontSize: 11, color: 'var(--text-muted)', margin: '8px 0 10px' }}>
        {t('resultsInDocs.mapWith', { count: data.withLocation })} · {t('resultsInDocs.mapWithout', { count: data.withoutLocation })}
      </div>
      {/* The map, and beside it (as the Document Selector's Selected
          Documents) Group by's groups to tick. */}
      <div style={{ display: 'flex', gap: 10 }}>
        {offline ? (
          <div
            role="status"
            style={{ flex: 1, minWidth: 0, height, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 12, border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', color: 'var(--text-muted)', fontSize: 12, background: 'var(--bg-secondary)' }}
          >
            {t('geo.offline')}
          </div>
        ) : (
          <div
            ref={box}
            role="application"
            aria-label={t('resultsInDocs.mapLabel')}
            style={{ flex: 1, minWidth: 0, height, borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}
          />
        )}
        {groups.length > 0 && (
          <div className="queries-map-groups" style={{ height }}>
            <div className="queries-map-groups-head">{t('resultsInDocs.mapGroups')}</div>
            <div className="queries-map-groups-list" role="group" aria-label={t('resultsInDocs.mapGroups')}>
              {groups.map((g, i) => {
                const n = locatedIn(g, series, sources)
                const name = g.band ? `${g.band}: ${g.label}` : g.label
                const on = shown.some((x) => x.id === g.id)
                return (
                  <div key={g.id}>
                    {g.band && g.band !== groups[i - 1]?.band && <div className="queries-map-groups-band">{g.band}</div>}
                    <label
                      title={t('resultsInDocs.mapGroupTitle', { group: name })}
                      className={`queries-map-check${g.band ? ' in-band' : ''}${n === 0 ? ' empty' : ''}`}
                    >
                      <input type="checkbox" checked={on} onChange={() => toggle(g.id)} aria-label={`${name} (${n})`} />
                      <span className="queries-map-check-name">{g.label}</span>
                      <span className="queries-map-check-count">{n}</span>
                    </label>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
