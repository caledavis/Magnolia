/**
 * What the Results Map window shows: where the documents behind a query's
 * results come from. Built in the main window from the results and the
 * documents' locations, and sent to the map window whenever either changes.
 */
import type { GeoLocation, QueryResult } from '../../models/types'
import { bboxOf, polygonsOf } from '../../utils/geo'

/** One dot: the documents found at one location. */
export interface ResultsMapPlace {
  lat: number
  lon: number
  /** The location's name (the first document's, when several share it). */
  name: string
  /** A region's bounds [west, south, east, north] (the first document's,
   *  when several share the dot): clicking the dot zooms to them. */
  bbox?: [number, number, number, number]
  documents: { guid: string; name: string }[]
}

export interface ResultsMapData {
  theme?: string
  /** What the results are of: the query's name or description. */
  queryName: string
  /** Results whose document has a location, and results whose doesn't
   *  (survey answers among them: surveys can't have locations). */
  withLocation: number
  withoutLocation: number
  places: ResultsMapPlace[]
}

/** Documents at the same spot (to about a metre) share a dot. A region's
 *  dot is its centre. */
export function buildResultsMapData(
  results: QueryResult[],
  sources: { guid: string; name: string; sourceType?: string; location?: GeoLocation }[],
  queryName: string,
  theme?: string
): ResultsMapData {
  const byGuid = new Map(sources.map((s) => [s.guid, s]))
  const places = new Map<string, ResultsMapPlace>()
  const placed = new Set<string>()
  let withLocation = 0
  let withoutLocation = 0
  for (const r of results) {
    const src = byGuid.get(r.sourceGuid)
    const loc = src && src.sourceType !== 'survey' ? src.location : undefined
    if (!src || !loc) { withoutLocation++; continue }
    withLocation++
    if (placed.has(src.guid)) continue
    placed.add(src.guid)
    const key = `${loc.lat.toFixed(5)},${loc.lon.toFixed(5)}`
    const place = places.get(key)
    if (place) place.documents.push({ guid: src.guid, name: src.name })
    else {
      const bbox = loc.kind !== 'region' ? undefined : polygonsOf(loc).length > 0 ? bboxOf(loc) : loc.bbox
      places.set(key, { lat: loc.lat, lon: loc.lon, name: loc.name, ...(bbox ? { bbox } : {}), documents: [{ guid: src.guid, name: src.name }] })
    }
  }
  return { theme, queryName, withLocation, withoutLocation, places: [...places.values()] }
}
