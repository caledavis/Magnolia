/**
 * Geotags: places on Earth, and the tests the Document Selector's Location
 * box makes with them. Pure (no React, no map), so the query engine and the
 * analysis windows resolve a Location box exactly as the selector does.
 *
 * Geometry is done in longitude/latitude degrees, which is exact for
 * "is this point inside that outline" and close enough for distances of the
 * size people filter by (a city, a region). Outlines that cross the 180°
 * meridian aren't handled specially: there are few, and they're islands.
 */
import type { Feature, FeatureCollection } from 'geojson'
import type { GeoLocation, GeoOutline } from '../models/types'

type Ring = number[][]
/** An outer ring followed by its holes. */
type Polygon = Ring[]
type BBox = [number, number, number, number] // west, south, east, north

const EARTH_KM = 6371.0088
const rad = (d: number): number => (d * Math.PI) / 180

/** Great-circle distance between two points, in km. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1)
  const dLon = rad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)))
}

/** A location's polygons: its outline, or its bounds when it has none.
 *  Empty for a point. */
export function polygonsOf(loc: Pick<GeoLocation, 'kind' | 'outline' | 'bbox'>): Polygon[] {
  if (loc.kind !== 'region') return []
  if (loc.outline?.type === 'Polygon') return [loc.outline.coordinates]
  if (loc.outline?.type === 'MultiPolygon') return loc.outline.coordinates
  if (loc.bbox) {
    const [w, s, e, n] = loc.bbox
    return [[[[w, s], [e, s], [e, n], [w, n], [w, s]]]]
  }
  return []
}

/** The bounds of a location: a point's is the point itself. */
export function bboxOf(loc: GeoLocation): BBox {
  const polys = polygonsOf(loc)
  if (polys.length === 0) return [loc.lon, loc.lat, loc.lon, loc.lat]
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
  for (const poly of polys) for (const [x, y] of poly[0] ?? []) {
    if (x < w) w = x
    if (x > e) e = x
    if (y < s) s = y
    if (y > n) n = y
  }
  return [w, s, e, n]
}

function bboxesMeet(a: BBox, b: BBox): boolean {
  return a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]
}

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function inPolygon(x: number, y: number, poly: Polygon): boolean {
  if (!poly[0] || !inRing(x, y, poly[0])) return false
  for (let h = 1; h < poly.length; h++) if (inRing(x, y, poly[h])) return false
  return true
}

/** Whether a point (lon, lat) lies inside a region. */
export function pointInRegion(lon: number, lat: number, region: GeoLocation): boolean {
  const [w, s, e, n] = bboxOf(region)
  if (lon < w || lon > e || lat < s || lat > n) return false
  return polygonsOf(region).some((p) => inPolygon(lon, lat, p))
}

function cross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
}

function segmentsCross(p: number[], q: number[], r: number[], s: number[]): boolean {
  const d1 = cross(r[0], r[1], s[0], s[1], p[0], p[1])
  const d2 = cross(r[0], r[1], s[0], s[1], q[0], q[1])
  const d3 = cross(p[0], p[1], q[0], q[1], r[0], r[1])
  const d4 = cross(p[0], p[1], q[0], q[1], s[0], s[1])
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0))
}

/** Each edge of the polygons, with its bounds, for the overlap test. */
function edges(polys: Polygon[]): { a: number[]; b: number[]; box: BBox }[] {
  const out: { a: number[]; b: number[]; box: BBox }[] = []
  for (const poly of polys) for (const ring of poly) {
    for (let i = 0; i + 1 < ring.length; i++) {
      const a = ring[i], b = ring[i + 1]
      out.push({ a, b, box: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])] })
    }
  }
  return out
}

/** Whether a location lies (at least partly) inside a region: a point
 *  inside its outline, or a region that overlaps it. */
export function overlapsRegion(loc: GeoLocation, region: GeoLocation): boolean {
  const docPolys = polygonsOf(loc)
  if (docPolys.length === 0) return pointInRegion(loc.lon, loc.lat, region)
  const regionPolys = polygonsOf(region)
  if (regionPolys.length === 0) return false
  const box = bboxOf(region)
  if (!bboxesMeet(bboxOf(loc), box)) return false
  // One inside the other: a corner of either lies in the other.
  for (const poly of docPolys) for (const [x, y] of poly[0] ?? []) {
    if (pointInRegion(x, y, region)) return true
  }
  for (const poly of regionPolys) for (const [x, y] of poly[0] ?? []) {
    if (docPolys.some((p) => inPolygon(x, y, p))) return true
  }
  // Or their edges cross.
  const theirs = edges(regionPolys)
  for (const e of edges(docPolys)) {
    if (!bboxesMeet(e.box, box)) continue
    for (const f of theirs) {
      if (bboxesMeet(e.box, f.box) && segmentsCross(e.a, e.b, f.a, f.b)) return true
    }
  }
  return false
}

/** Shortest distance (km) from a point to a segment, measured on a flat
 *  map centred on the point: exact enough at the distances filtered by. */
function toSegmentKm(lat: number, lon: number, a: number[], b: number[]): number {
  const k = (Math.PI / 180) * EARTH_KM
  const c = Math.cos(rad(lat))
  const wrap = (d: number): number => ((d + 540) % 360) - 180
  const ax = wrap(a[0] - lon) * c * k, ay = (a[1] - lat) * k
  const bx = wrap(b[0] - lon) * c * k, by = (b[1] - lat) * k
  const dx = bx - ax, dy = by - ay
  const len = dx * dx + dy * dy
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len))
  return Math.hypot(ax + t * dx, ay + t * dy)
}

/** Distance (km) from a point to a location: to its point, or to the
 *  nearest part of its region (0 inside it). */
export function distanceToKm(lat: number, lon: number, loc: GeoLocation): number {
  const polys = polygonsOf(loc)
  if (polys.length === 0) return distanceKm(lat, lon, loc.lat, loc.lon)
  if (pointInRegion(lon, lat, loc)) return 0
  let best = Infinity
  for (const e of edges(polys)) best = Math.min(best, toSegmentKm(lat, lon, e.a, e.b))
  return best
}

/** Whether any part of a location lies within `km` of a place: of its
 *  point, or of its region's edge (anything inside the region counts).
 *  Measured straight out from the edge, so a region's distance band
 *  follows its outline. */
export function withinKm(loc: GeoLocation, place: GeoLocation, km: number): boolean {
  const mine = polygonsOf(loc), theirs = polygonsOf(place)
  if (theirs.length === 0) return distanceToKm(place.lat, place.lon, loc) <= km
  if (mine.length === 0) return distanceToKm(loc.lat, loc.lon, place) <= km
  // Two regions: quickly out if their bounds are further apart than km…
  if (!bboxesMeet(grow(bboxOf(loc), km), bboxOf(place))) return false
  // …in if they overlap; else the nearest corner of either to the
  // other's edges (the nearest points of two outlines include a corner).
  if (overlapsRegion(loc, place)) return true
  const near = (from: Polygon[], to: GeoLocation): boolean => {
    for (const poly of from) for (const ring of poly) for (const [x, y] of ring) {
      if (distanceToKm(y, x, to) <= km) return true
    }
    return false
  }
  return near(mine, place) || near(theirs, loc)
}

/** Bounds widened by `km` on every side. */
function grow([w, s, e, n]: BBox, km: number): BBox {
  const dLat = km / 111.2
  const dLon = km / (111.2 * Math.max(0.01, Math.cos(rad(Math.max(Math.abs(s), Math.abs(n))))))
  // MapLibre refuses a latitude past a pole.
  return [w - dLon, Math.max(-90, s - dLat), e + dLon, Math.min(90, n + dLat)]
}

/** A location's bounds widened by `km`: what a Within box's map shows. */
export function grownBbox(loc: GeoLocation, km: number): BBox {
  return grow(bboxOf(loc), km)
}

/* ── Nominatim answers ─────────────────────────────────────────────── */

/** Every `step`th point of a ring, for fewer points; a small ring (an
 *  island beside a big one) keeps at least four, so it stays a shape. */
function everyNth(r: Ring, step: number): Ring {
  const s = Math.max(1, Math.min(step, Math.floor(r.length / 4)))
  return s === 1 ? r : r.filter((_, i) => i % s === 0)
}

/** Coordinates to 5 decimals (about a metre): plenty, and much smaller. */
const r5 = (v: number): number => Math.round(v * 1e5) / 1e5

/** Most points an outline keeps: enough for a country's shape, small
 *  enough to save with every document and filter that uses it. */
const MAX_OUTLINE_POINTS = 4000

function thin(outline: GeoOutline): GeoOutline {
  const polys: Polygon[] = outline.type === 'Polygon' ? [outline.coordinates] : outline.coordinates
  const total = polys.reduce((n, p) => n + p.reduce((m, r) => m + r.length, 0), 0)
  const step = Math.max(1, Math.ceil(total / MAX_OUTLINE_POINTS))
  const ring = (r: Ring): Ring => {
    const kept = everyNth(r, step)
    const out = kept.map(([x, y]) => [r5(x), r5(y)])
    const [fx, fy] = out[0], [lx, ly] = out[out.length - 1]
    if (fx !== lx || fy !== ly) out.push([fx, fy])
    return out
  }
  const thinned = polys.map((p) => p.map(ring).filter((r) => r.length >= 4)).filter((p) => p.length > 0)
  return outline.type === 'Polygon' ? { type: 'Polygon', coordinates: thinned[0] ?? [] } : { type: 'MultiPolygon', coordinates: thinned }
}

/** One of Nominatim's places (jsonv2). */
export interface NominatimPlace {
  lat: string
  lon: string
  display_name?: string
  name?: string
  boundingbox?: [string, string, string, string] // south, north, west, east
  geojson?: { type: string; coordinates: unknown }
  addresstype?: string
  type?: string
  category?: string
}

/** A Nominatim place as a location: a region when it comes with an outline
 *  (a country, county, city, park), otherwise a point. */
export function locationFromNominatim(p: NominatimPlace): GeoLocation | null {
  const lat = parseFloat(p.lat), lon = parseFloat(p.lon)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  const name = (p.display_name || p.name || `${r5(lat)}, ${r5(lon)}`).trim()
  const g = p.geojson
  if (g && (g.type === 'Polygon' || g.type === 'MultiPolygon') && Array.isArray(g.coordinates)) {
    const outline = thin(g as GeoOutline)
    const region: GeoLocation = { kind: 'region', name, lat: r5(lat), lon: r5(lon), outline }
    const box = bboxOf(region)
    region.bbox = [r5(box[0]), r5(box[1]), r5(box[2]), r5(box[3])]
    return region
  }
  return { kind: 'point', name, lat: r5(lat), lon: r5(lon) }
}

/** A clicked point as a location, named from Nominatim's answer if it gave
 *  one. */
export function pointLocation(lat: number, lon: number, name?: string): GeoLocation {
  const wrapped = ((lon + 540) % 360) - 180
  return { kind: 'point', name: name?.trim() || `${r5(lat)}, ${r5(wrapped)}`, lat: r5(lat), lon: r5(wrapped) }
}

/** The location as GeoJSON, for drawing on a map. */
export function locationGeoJson(loc: GeoLocation): FeatureCollection {
  const polys = polygonsOf(loc)
  const features: Feature[] = polys.length
    ? [{ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: polys } }]
    : [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [loc.lon, loc.lat] } }]
  return { type: 'FeatureCollection', features }
}

/** A circle of `km` around a point, for drawing: its area (`part:
 *  'area'`) and its edge (`part: 'edge'`). */
export function circleGeoJson(lat: number, lon: number, km: number, steps = 96): FeatureCollection {
  const ring: number[][] = []
  const d = km / EARTH_KM
  for (let i = 0; i <= steps; i++) {
    const brg = (2 * Math.PI * i) / steps
    const la = Math.asin(Math.sin(rad(lat)) * Math.cos(d) + Math.cos(rad(lat)) * Math.sin(d) * Math.cos(brg))
    const lo = rad(lon) + Math.atan2(Math.sin(brg) * Math.sin(d) * Math.cos(rad(lat)), Math.cos(d) - Math.sin(rad(lat)) * Math.sin(la))
    ring.push([(lo * 180) / Math.PI, (la * 180) / Math.PI])
  }
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { part: 'area' }, geometry: { type: 'Polygon', coordinates: [ring] } },
      { type: 'Feature', properties: { part: 'edge' }, geometry: { type: 'LineString', coordinates: ring } }
    ]
  }
}

/** Most edges the band's distances are measured to: plenty for a map
 *  preview, few enough to draw at once. */
const BAND_EDGES = 400

/** The land within `km` of a region, for drawing: its area and, traced
 *  where the distance from the edge is exactly `km`, its outer edge (the
 *  same parts as circleGeoJson). Worked out on a grid of `cells` across
 *  the region's bounds grown by `km` (marching squares). */
export function bandGeoJson(region: GeoLocation, km: number, cells = 120): FeatureCollection {
  // Fewer points for speed: every nth of each ring.
  const polys = polygonsOf(region)
  const total = polys.reduce((n, p) => n + p.reduce((m, r) => m + r.length, 0), 0)
  const step = Math.max(1, Math.ceil(total / BAND_EDGES))
  const coarse: GeoLocation = {
    ...region,
    outline: {
      type: 'MultiPolygon',
      coordinates: polys.map((p) => p.map((r) => {
        const kept = everyNth(r, step)
        return [...kept, kept[0]]
      }))
    }
  }
  const [w, s, e, n] = grow(bboxOf(region), km * 1.05)
  const nx = cells, ny = Math.max(8, Math.round(cells * ((n - s) / Math.max(1e-9, e - w)) / Math.max(0.2, Math.cos(rad((s + n) / 2)))))
  const dx = (e - w) / nx, dy = (n - s) / ny
  // How far inside (<0) or outside (>0) the band each grid point is.
  const at = (i: number, j: number): number => distanceToKm(s + j * dy, w + i * dx, coarse) - km
  const v: number[][] = []
  for (let j = 0; j <= ny; j++) {
    const row: number[] = []
    for (let i = 0; i <= nx; i++) row.push(at(i, j))
    v.push(row)
  }
  // The edge: where the distance crosses km, cell by cell.
  const lines: number[][][] = []
  const cross = (i0: number, j0: number, i1: number, j1: number): number[] => {
    const a = v[j0][i0], b = v[j1][i1]
    const t = a === b ? 0.5 : a / (a - b)
    return [w + (i0 + t * (i1 - i0)) * dx, s + (j0 + t * (j1 - j0)) * dy]
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const c = (v[j][i] <= 0 ? 1 : 0) | (v[j][i + 1] <= 0 ? 2 : 0) | (v[j + 1][i + 1] <= 0 ? 4 : 0) | (v[j + 1][i] <= 0 ? 8 : 0)
      if (c === 0 || c === 15) continue
      const bottom = (): number[] => cross(i, j, i + 1, j)
      const right = (): number[] => cross(i + 1, j, i + 1, j + 1)
      const top = (): number[] => cross(i, j + 1, i + 1, j + 1)
      const left = (): number[] => cross(i, j, i, j + 1)
      const segs: Record<number, (() => number[])[][]> = {
        1: [[left, bottom]], 2: [[bottom, right]], 3: [[left, right]], 4: [[right, top]],
        5: [[left, top], [bottom, right]], 6: [[bottom, top]], 7: [[left, top]], 8: [[top, left]],
        9: [[top, bottom]], 10: [[bottom, left], [top, right]], 11: [[top, right]], 12: [[right, left]],
        13: [[right, bottom]], 14: [[bottom, left]]
      }
      for (const [p, q] of segs[c]) lines.push([p(), q()])
    }
  }
  // The edge closes on itself (the grid reaches past it on every side):
  // its rings are the band's outer edge and any holes in it.
  const rings = joined(lines)
    .filter((r) => r.length >= 4)
    .map((r) => (r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r : [...r, r[0]]))
  // The area starts at the region's edge: the band's outer rings, with the
  // band's own holes and the region itself (its exact outline) cut out.
  const within = (r: Ring, outer: Ring): boolean => inRing(r[0][0], r[0][1], outer)
  const outers = rings.filter((r) => !rings.some((o) => o !== r && within(r, o)))
  const area: Polygon[] = outers.map((o) => [ccw(o)])
  const holeOf = (r: Ring): void => {
    const i = outers.findIndex((o) => within(r, o))
    if (i >= 0) area[i].push(ccw(r).reverse())
  }
  for (const r of rings) if (!outers.includes(r)) holeOf(r)
  for (const poly of polys) if (poly[0]) holeOf(poly[0])
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { part: 'area' }, geometry: { type: 'MultiPolygon', coordinates: area } },
      { type: 'Feature', properties: { part: 'edge' }, geometry: { type: 'MultiLineString', coordinates: rings } }
    ]
  }
}

/** A ring anticlockwise (GeoJSON's way for an outline; reversed, a hole's). */
function ccw(r: Ring): Ring {
  return ringArea(r) < 0 ? [...r].reverse() : [...r]
}

/** Signed area of a ring (positive: anticlockwise). */
function ringArea(r: number[][]): number {
  let a = 0
  for (let i = 0; i + 1 < r.length; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]
  return a / 2
}

/** Short segments joined end to end into as few lines as possible, so a
 *  dashed line's pattern runs on along them instead of restarting at
 *  every grid cell. */
function joined(segments: number[][][]): number[][][] {
  const key = (p: number[]): string => `${p[0].toFixed(9)},${p[1].toFixed(9)}`
  const ends = new Map<string, number[]>()
  const used = new Array<boolean>(segments.length).fill(false)
  const add = (k: string, i: number): void => { const l = ends.get(k); if (l) l.push(i); else ends.set(k, [i]) }
  segments.forEach((sg, i) => { add(key(sg[0]), i); add(key(sg[1]), i) })
  const next = (p: number[]): number[] | null => {
    for (const i of ends.get(key(p)) ?? []) {
      if (used[i]) continue
      used[i] = true
      const [a, b] = segments[i]
      return key(a) === key(p) ? b : a
    }
    return null
  }
  const lines: number[][][] = []
  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue
    used[i] = true
    const line = [...segments[i]]
    for (let p = next(line[line.length - 1]); p; p = next(line[line.length - 1])) line.push(p)
    for (let p = next(line[0]); p; p = next(line[0])) line.unshift(p)
    lines.push(line)
  }
  return lines
}
