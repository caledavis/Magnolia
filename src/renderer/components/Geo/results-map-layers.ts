/**
 * The Results Map's dots, shared by its window (ResultsMapWindow) and by
 * the map a report can show under a query (map-snapshot.ts): a dot per
 * place, merged with its neighbours when zoomed out, with how many
 * documents it holds beside it when more than one.
 */
import type { Map as MlMap } from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'
import type { ResultsMapData } from './results-map-data'

function accent(): string {
  return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#007AFF'
}

export function placesGeoJson(data: ResultsMapData | null): FeatureCollection {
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
export function addPlaces(map: MlMap, data: ResultsMapData | null, dark: boolean): void {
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
    paint: { 'text-color': dark ? '#ffffff' : '#1f2937', 'text-halo-color': dark ? '#111827' : '#ffffff', 'text-halo-width': 2 }
  })
}

/** Fit the view to the dots: all of them, a little way round. */
export function fitPlaces(map: MlMap, data: ResultsMapData | null, padding = 60): void {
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
  map.fitBounds([[w, s], [e, n]], { padding, animate: false, maxZoom: 12 })
}

