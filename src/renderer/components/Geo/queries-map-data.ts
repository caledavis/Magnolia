/**
 * Results in Documents' Map view: where the documents each query finds
 * come from. Documents at the same spot share a dot, which shows the
 * colour of every query that found any of them there.
 */
import type { GeoLocation } from '../../models/types'
import { bboxOf, polygonsOf } from '../../utils/geo'

/** One query: its colour, and the documents it finds, with how many
 *  results in each. */
export interface QueriesMapSeries {
  id: string
  label: string
  colour: string
  documents: { guid: string; count: number }[]
}

/** One dot: the documents at one place, and which queries found each. */
export interface QueriesMapPlace {
  lat: number
  lon: number
  /** The place's name (the first document's, when several share it). */
  name: string
  /** A region's bounds, for zooming to it. */
  bbox?: [number, number, number, number]
  /** The queries that found documents here, in the queries' order. */
  seriesIds: string[]
  /** `groups`: the labels of the groups (Group by) each is in. */
  documents: { guid: string; name: string; counts: Record<string, number>; groups: string[] }[]
}

/** A group of Group by, as the map shows it: a tag (under its category's
 *  name, `band`, when it's one of a category's), a folder or notebook, or
 *  the documents in none ("Other"). */
export interface QueriesMapGroup {
  id: string
  label: string
  band?: string
  /** The documents in it. */
  guids: string[]
}

/** The groups among the grid's columns. Surveys (their respondents can't
 *  have locations), subtotals and the columns of single documents with no
 *  grouping aren't groups. */
export function mapGroupsOf(
  columns: { id: string; label: string; sourceGuids: string[]; isSubtotal?: boolean }[],
  headerGroups: { id: string; label: string | null; span: number }[]
): QueriesMapGroup[] {
  const out: QueriesMapGroup[] = []
  let i = 0
  for (const h of headerGroups) {
    const cols = columns.slice(i, i + h.span).filter((c) => !c.isSubtotal)
    i += h.span
    if (h.id.startsWith('tag:') || h.id === '__other') {
      for (const c of cols) out.push({ id: c.id, label: c.label, guids: c.sourceGuids })
    } else if (h.id.startsWith('cat:')) {
      for (const c of cols) out.push({ id: c.id, label: c.label, band: h.label ?? undefined, guids: c.sourceGuids })
    } else if (h.id.startsWith('folder:') || h.id.startsWith('notebook:')) {
      // The whole folder or notebook, not each of its documents.
      out.push({ id: h.id, label: h.label ?? cols[0]?.label ?? '', guids: [...new Set(cols.flatMap((c) => c.sourceGuids))] })
    }
  }
  return out
}

export interface QueriesMapData {
  places: QueriesMapPlace[]
  /** Each query's documents that have a location (on the map). */
  located: Record<string, number>
  /** Documents found by any query, with a location and without one
   *  (surveys among the latter: they can't have one). Each once. */
  withLocation: number
  withoutLocation: number
}

export function buildQueriesMapData(
  series: QueriesMapSeries[],
  sources: { guid: string; name: string; sourceType?: string; location?: GeoLocation }[],
  /** The groups, for each document's list of them. */
  groups: QueriesMapGroup[] = [],
  /** Only the documents in these groups (any of them; none if it's
   *  empty); all without. */
  only?: QueriesMapGroup[]
): QueriesMapData {
  const onlyGuids = only ? new Set(only.flatMap((g) => g.guids)) : null
  const groupsOf = new Map<string, string[]>()
  for (const g of groups) for (const d of g.guids) groupsOf.set(d, [...(groupsOf.get(d) ?? []), g.label])
  const byGuid = new Map(sources.map((s) => [s.guid, s]))
  const places = new Map<string, QueriesMapPlace>()
  const located: Record<string, number> = {}
  const seenWith = new Set<string>()
  const seenWithout = new Set<string>()
  for (const q of series) {
    located[q.id] = 0
    for (const d of q.documents) {
      if (d.count <= 0 || (onlyGuids && !onlyGuids.has(d.guid))) continue
      const src = byGuid.get(d.guid)
      const loc = src && src.sourceType !== 'survey' ? src.location : undefined
      if (!src || !loc) { seenWithout.add(d.guid); continue }
      seenWith.add(d.guid)
      located[q.id]++
      const key = `${loc.lat.toFixed(5)},${loc.lon.toFixed(5)}`
      let place = places.get(key)
      if (!place) {
        const bbox = loc.kind !== 'region' ? undefined : polygonsOf(loc).length > 0 ? bboxOf(loc) : loc.bbox
        place = { lat: loc.lat, lon: loc.lon, name: loc.name, ...(bbox ? { bbox } : {}), seriesIds: [], documents: [] }
        places.set(key, place)
      }
      if (!place.seriesIds.includes(q.id)) place.seriesIds.push(q.id)
      let doc = place.documents.find((x) => x.guid === d.guid)
      if (!doc) { doc = { guid: d.guid, name: src.name, counts: {}, groups: groupsOf.get(d.guid) ?? [] }; place.documents.push(doc) }
      doc.counts[q.id] = d.count
    }
  }
  // A query's dots read in the queries' order, whichever found them first.
  const order = new Map(series.map((q, i) => [q.id, i]))
  for (const p of places.values()) p.seriesIds.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
  return { places: [...places.values()], located, withLocation: seenWith.size, withoutLocation: seenWithout.size }
}

/** How many of a group's documents with results have a location. */
export function locatedIn(group: QueriesMapGroup, series: QueriesMapSeries[], sources: { guid: string; sourceType?: string; location?: GeoLocation }[]): number {
  const found = new Set(series.flatMap((q) => q.documents.filter((d) => d.count > 0).map((d) => d.guid)))
  const located = new Set(sources.filter((s) => s.location && s.sourceType !== 'survey').map((s) => s.guid))
  return group.guids.filter((g) => found.has(g) && located.has(g)).length
}

/** A dot's fill: one colour, or equal slices of each query's. */
export function placeFill(colours: string[]): string {
  if (colours.length <= 1) return colours[0] ?? '#888'
  const step = 360 / colours.length
  return `conic-gradient(${colours.map((c, i) => `${c} ${i * step}deg ${(i + 1) * step}deg`).join(', ')})`
}

/** The queries' colours on the High Contrast theme's black map: Okabe and
 *  Ito's colour-blind-safe palette (the usual standard for categorical
 *  colours), its black left out. Against black: yellow 15.6:1, sky blue
 *  9.1:1, vermilion 5.3:1, bluish green 7.6:1, reddish purple 7.0:1,
 *  orange 9.6:1, blue 4.1:1; every one past the 3:1 a shape needs. Ordered
 *  so the first few are furthest apart. */
export const CONTRAST_QUERY_COLOURS: readonly string[] = [
  '#f0e442', '#56b4e9', '#d55e00', '#009e73', '#cc79a7', '#e69f00', '#0072b2'
]

/** The series in the High Contrast map's colours, one each in turn. */
export function inContrastColours(series: QueriesMapSeries[]): QueriesMapSeries[] {
  return series.map((q, i) => ({ ...q, colour: CONTRAST_QUERY_COLOURS[i % CONTRAST_QUERY_COLOURS.length] }))
}
