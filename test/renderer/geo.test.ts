import { describe, expect, it } from 'vitest'
import type { GeoLocation } from '../../src/renderer/models/types'
import { bandGeoJson, distanceKm, distanceToKm, grownBbox, locationFromNominatim, overlapsRegion, pointInRegion, withinKm } from '../../src/renderer/utils/geo'
import { resolveDocGraph, type DNode, type DocGraphData } from '../../src/renderer/utils/document-graph'

const box = (name: string, w: number, s: number, e: number, n: number): GeoLocation => ({
  kind: 'region', name, lat: (s + n) / 2, lon: (w + e) / 2, bbox: [w, s, e, n],
  outline: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] }
})
const point = (name: string, lat: number, lon: number): GeoLocation => ({ kind: 'point', name, lat, lon })

// Rough boxes, enough to test with.
const uk = box('United Kingdom', -8, 50, 2, 59)
const yorkshire = box('Yorkshire', -2.6, 53.3, -0.1, 54.6)
const leedsArea = box('Leeds', -1.8, 53.7, -1.3, 53.95)
const france = box('France', -5, 42, 8, 51)
const leeds = point('Leeds', 53.7974, -1.5438)
const york = point('York', 53.959, -1.0815)
const paris = point('Paris', 48.8566, 2.3522)

describe('geometry', () => {
  it('measures great-circle distances', () => {
    expect(distanceKm(leeds.lat, leeds.lon, york.lat, york.lon)).toBeCloseTo(35.2, 0)
    expect(distanceKm(51.5074, -0.1278, 48.8566, 2.3522)).toBeCloseTo(344, -1)
  })

  it('knows a point inside a region, and one with a hole', () => {
    expect(pointInRegion(leeds.lon, leeds.lat, yorkshire)).toBe(true)
    expect(pointInRegion(paris.lon, paris.lat, uk)).toBe(false)
    const ring: GeoLocation = {
      kind: 'region', name: 'ring', lat: 0, lon: 0,
      outline: { type: 'Polygon', coordinates: [[[-2, -2], [2, -2], [2, 2], [-2, 2], [-2, -2]], [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]] }
    }
    expect(pointInRegion(0, 0, ring)).toBe(false)
    expect(pointInRegion(1.5, 0, ring)).toBe(true)
  })

  it('takes a region in when it overlaps, either way round', () => {
    expect(overlapsRegion(yorkshire, uk)).toBe(true) // inside
    expect(overlapsRegion(uk, leedsArea)).toBe(true) // contains
    expect(overlapsRegion(yorkshire, leedsArea)).toBe(true)
    expect(overlapsRegion(france, uk)).toBe(true) // edges cross (rough boxes)
    expect(overlapsRegion(leedsArea, france)).toBe(false)
    // A cross shape: no corner of either inside the other, edges cross.
    const tall = box('tall', -1, -10, 1, 10), wide = box('wide', -10, -1, 10, 1)
    expect(overlapsRegion(tall, wide)).toBe(true)
  })

  it('measures distance to the nearest part of a region', () => {
    expect(distanceToKm(leeds.lat, leeds.lon, yorkshire)).toBe(0)
    // Paris to the UK box's southern edge (50°N): about 128 km.
    expect(distanceToKm(paris.lat, paris.lon, uk)).toBeCloseTo(128, -1)
    expect(withinKm(york, leeds, 40)).toBe(true)
    expect(withinKm(york, leeds, 30)).toBe(false)
  })

  it('measures Within from a region\'s edge, not its centre', () => {
    // York is about 14 km from the Leeds box's north-east corner (its
    // centre is 35 km away).
    expect(distanceToKm(york.lat, york.lon, leedsArea)).toBeCloseTo(14.3, 0)
    expect(withinKm(york, leedsArea, 16)).toBe(true)
    expect(withinKm(york, leedsArea, 10)).toBe(false)
    // Inside counts, however small the distance.
    expect(withinKm(leeds, leedsArea, 0.1)).toBe(true)
    // Region to region: Paris box 2 km wide, 30 km south of the UK box.
    const nearUk = box('near', -1, 49.7, 1, 49.73)
    expect(withinKm(nearUk, uk, 35)).toBe(true)
    expect(withinKm(nearUk, uk, 25)).toBe(false)
    expect(withinKm(leedsArea, yorkshire, 1)).toBe(true) // overlapping
  })
})

describe('drawing a distance around a region', () => {
  it('traces the band\'s edge at that distance from the region\'s edge', () => {
    const band = bandGeoJson(leedsArea, 20)
    const edge = band.features.find((f) => f.properties?.part === 'edge')!.geometry as { coordinates: number[][][] }
    const points = edge.coordinates.flat()
    expect(points.length).toBeGreaterThan(50)
    for (const [lon, lat] of points) expect(Math.abs(distanceToKm(lat, lon, leedsArea) - 20)).toBeLessThan(1)
    // Its area is one ring around the region, with the region cut out: it
    // starts at the region's edge.
    const area = band.features.find((f) => f.properties?.part === 'area')!.geometry as { coordinates: number[][][][] }
    expect(area.coordinates.length).toBe(1)
    expect(area.coordinates[0].length).toBe(2)
    const ring = area.coordinates[0][0]
    expect(ring[0]).toEqual(ring[ring.length - 1])
    const asRegion: GeoLocation = { kind: 'region', name: 'band', lat: 0, lon: 0, outline: { type: 'Polygon', coordinates: area.coordinates[0] } }
    expect(pointInRegion(leeds.lon, leeds.lat, asRegion)).toBe(false)
    expect(pointInRegion(-1.55, 53.95 + 1 / 111.2, asRegion)).toBe(true)
    expect(pointInRegion(-1.55, 53.95 + 19 / 111.2, asRegion)).toBe(true)
    expect(pointInRegion(-1.55, 53.95 + 21 / 111.2, asRegion)).toBe(false)
  })
})

describe('Nominatim places', () => {
  it('makes a region of a place with an outline, and rounds it', () => {
    const r = locationFromNominatim({
      lat: '53.7974185', lon: '-1.5437941', display_name: 'Leeds, West Yorkshire, England, United Kingdom',
      geojson: { type: 'Polygon', coordinates: [[[-1.8000001, 53.7], [-1.3, 53.7], [-1.3, 53.95], [-1.8000001, 53.95]]] }
    })!
    expect(r.kind).toBe('region')
    expect(r.lat).toBe(53.79742)
    expect(r.bbox).toEqual([-1.8, 53.7, -1.3, 53.95])
    // The ring is closed.
    const ring = (r.outline as { coordinates: number[][][] }).coordinates[0]
    expect(ring[0]).toEqual(ring[ring.length - 1])
  })

  it('makes a point of an address', () => {
    const p = locationFromNominatim({ lat: '53.8', lon: '-1.55', display_name: '1 Park Row, Leeds', geojson: { type: 'Point', coordinates: [-1.55, 53.8] } })!
    expect(p).toEqual({ kind: 'point', name: '1 Park Row, Leeds', lat: 53.8, lon: -1.55 })
    expect(locationFromNominatim({ lat: 'x', lon: '1' })).toBeNull()
  })

  it('thins a huge outline', () => {
    const ring = Array.from({ length: 20001 }, (_, i) => [Math.cos(i / 3183) * 10, Math.sin(i / 3183) * 10])
    const r = locationFromNominatim({ lat: '0', lon: '0', geojson: { type: 'Polygon', coordinates: [ring] } })!
    const kept = (r.outline as { coordinates: number[][][] }).coordinates[0].length
    expect(kept).toBeLessThanOrEqual(4001)
    expect(kept).toBeGreaterThan(1000)
  })
})

describe('near the poles', () => {
  it("a distance around Antarctica stays on the map (MapLibre refuses a latitude past 90)", () => {
    const antarctica: GeoLocation = { kind: 'region', name: 'Antarctica', lat: -80, lon: 0, outline: { type: 'Polygon', coordinates: [[[-180, -60], [180, -60], [180, -90], [-180, -90], [-180, -60]]] } }
    const [, s, , n] = grownBbox(antarctica, 25)
    expect(s).toBeGreaterThanOrEqual(-90)
    const svalbard: GeoLocation = { kind: 'point', name: 'Svalbard', lat: 78.2, lon: 15.6 }
    expect(grownBbox(svalbard, 1500)[3]).toBeLessThanOrEqual(90)
    expect(n).toBeLessThanOrEqual(90)
  })
})

describe('thinning an archipelago', () => {
  it('keeps every island, however many points the rest have', () => {
    const island = (x: number, points: number): number[][] => {
      const r = Array.from({ length: points }, (_, i) => [x + Math.cos((i / points) * 2 * Math.PI) * 0.1, Math.sin((i / points) * 2 * Math.PI) * 0.1])
      return [...r, r[0]]
    }
    // A big island makes the step large; small ones of 9 to ~30 points must survive it.
    const coordinates = [[island(0, 40000)], ...[9, 12, 20, 30].map((p, i) => [island(i + 1, p)])]
    const r = locationFromNominatim({ lat: '0', lon: '0', geojson: { type: 'MultiPolygon', coordinates } })!
    const polys = (r.outline as { coordinates: number[][][][] }).coordinates
    expect(polys.length).toBe(5)
    for (const p of polys) expect(p[0].length).toBeGreaterThanOrEqual(4)
  })
})

describe('the Location box', () => {
  const data: DocGraphData = {
    sources: [
      { guid: 'a', name: 'Leeds interview', location: leeds },
      { guid: 'b', name: 'York notes', sourceType: 'note', location: york },
      { guid: 'c', name: 'Yorkshire report', sourceType: 'pdf', location: yorkshire },
      { guid: 'd', name: 'Paris photo', sourceType: 'image', location: paris },
      { guid: 'e', name: 'Nowhere', sourceType: 'audio' },
      { guid: 's', name: 'Survey', sourceType: 'survey', location: paris }
    ],
    tags: [], tagMembers: {}, folders: [], sourceFolder: {}, respondentTagMembers: {}, questionTagMembers: {}
  }
  const run = (n: Partial<DNode>): string[] => resolveDocGraph(
    [{ id: 'l', kind: 'location', x: 0, y: 0, ...n }, { id: 'result', kind: 'result', x: 0, y: 0 }],
    [{ id: 'c', from: 'l', to: 'result', toPort: 0 }],
    data
  ).sort()

  it('takes in documents inside a region (regions that overlap it too)', () => {
    expect(run({ geoMode: 'inside', geoPlace: uk })).toEqual(['a', 'b', 'c'])
    expect(run({ geoPlace: leedsArea })).toEqual(['a', 'c'])
  })

  it('takes in documents within a distance', () => {
    expect(run({ geoMode: 'within', geoPlace: leeds, geoRadiusKm: 40 })).toEqual(['a', 'b', 'c'])
    expect(run({ geoMode: 'within', geoPlace: leeds, geoRadiusKm: 5 })).toEqual(['a', 'c'])
    // From the Leeds box's edge: York (~14 km out) at 16 km, not at 10.
    expect(run({ geoMode: 'within', geoPlace: leedsArea, geoRadiusKm: 16 })).toEqual(['a', 'b', 'c'])
    expect(run({ geoMode: 'within', geoPlace: leedsArea, geoRadiusKm: 10 })).toEqual(['a', 'c'])
  })

  it('has / has no location, never counting a survey', () => {
    expect(run({ geoMode: 'has' })).toEqual(['a', 'b', 'c', 'd'])
    expect(run({ geoMode: 'none' })).toEqual(['e'])
  })

  it('takes in nothing without a place', () => {
    expect(run({ geoMode: 'inside' })).toEqual([])
  })
})
