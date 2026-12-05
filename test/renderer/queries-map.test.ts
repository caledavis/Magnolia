import { describe, it, expect } from 'vitest'
import { buildQueriesMapData, locatedIn, mapGroupsOf, placeFill } from '../../src/renderer/components/Geo/queries-map-data'
import type { GeoLocation } from '../../src/renderer/models/types'

const leeds: GeoLocation = { kind: 'point', name: 'Leeds', lat: 53.7974, lon: -1.5438 }
const york: GeoLocation = { kind: 'point', name: 'York', lat: 53.959, lon: -1.0815 }
const yorkshire: GeoLocation = { kind: 'region', name: 'Yorkshire', lat: 54, lon: -1.5, bbox: [-2.6, 53.3, -0.1, 54.6] }

describe("Results in Documents' Map view", () => {
  const sources = [
    { guid: 'a', name: 'Mia', location: leeds },
    { guid: 'b', name: 'Sam', location: { ...leeds } },
    { guid: 'c', name: 'Wei', location: york },
    { guid: 'r', name: 'Region doc', location: yorkshire },
    { guid: 'd', name: 'Chloe' },
    { guid: 's', name: 'Survey', sourceType: 'survey', location: york }
  ]

  it('puts each query’s documents at their places, a place shared by queries once', () => {
    const data = buildQueriesMapData(
      [
        { id: 'q2', label: 'Second', colour: '#0a0', documents: [{ guid: 'c', count: 1 }, { guid: 'a', count: 2 }] },
        { id: 'q1', label: 'First', colour: '#a00', documents: [{ guid: 'a', count: 3 }, { guid: 'b', count: 1 }, { guid: 'd', count: 4 }, { guid: 's', count: 2 }] }
      ],
      sources
    )
    expect(data.places).toHaveLength(2)
    const at = data.places.find((p) => p.name === 'Leeds')!
    // Both queries found documents in Leeds, in the queries' order.
    expect(at.seriesIds).toEqual(['q2', 'q1'])
    expect(at.documents.map((d) => [d.name, d.counts])).toEqual([['Mia', { q2: 2, q1: 3 }], ['Sam', { q1: 1 }]])
    expect(data.places.find((p) => p.name === 'York')!.seriesIds).toEqual(['q2'])
    // Each query's documents on the map; Chloe has no location, and a
    // survey can't have one.
    expect(data.located).toEqual({ q2: 2, q1: 2 })
    expect(data.withLocation).toBe(3)
    expect(data.withoutLocation).toBe(2)
  })

  it('leaves out documents a query finds nothing in, and gives a region its bounds', () => {
    const data = buildQueriesMapData(
      [{ id: 'q', label: 'Q', colour: '#00a', documents: [{ guid: 'r', count: 1 }, { guid: 'c', count: 0 }] }],
      sources
    )
    expect(data.places.map((p) => p.name)).toEqual(['Yorkshire'])
    expect(data.places[0].bbox).toEqual([-2.6, 53.3, -0.1, 54.6])
    expect(data).toMatchObject({ withLocation: 1, withoutLocation: 0, located: { q: 1 } })
  })

  it('splits a dot between its queries’ colours', () => {
    expect(placeFill(['#a00'])).toBe('#a00')
    expect(placeFill(['#a00', '#0a0'])).toBe('conic-gradient(#a00 0deg 180deg, #0a0 180deg 360deg)')
  })

  it('takes Group by’s groups from the grid’s columns', () => {
    const columns = [
      { id: 'resp:s:1', label: 'R1', sourceGuids: ['s'] },
      { id: 'resp:s:subtotal', label: 'Subtotal', sourceGuids: ['s'], isSubtotal: true },
      { id: 'cat:c:tag:d', label: 'Domestic', sourceGuids: ['a', 'b'] },
      { id: 'cat:c:tag:i', label: 'International', sourceGuids: ['c'] },
      { id: 'cat:c:subtotal', label: 'Subtotal', sourceGuids: ['a', 'b', 'c'], isSubtotal: true },
      { id: 'tag:x', label: 'Online', sourceGuids: ['a'] },
      { id: 'folder:f:doc:r', label: 'Region doc', sourceGuids: ['r'] },
      { id: 'folder:f:doc:c', label: 'Wei', sourceGuids: ['c'] },
      { id: 'folder:f:subtotal', label: 'Subtotal', sourceGuids: ['r', 'c'], isSubtotal: true },
      { id: '__other', label: 'Other', sourceGuids: ['d'] },
      { id: 'z', label: 'A document', sourceGuids: ['z'] }
    ]
    const headers = [
      { id: 'survey:s', label: 'Survey', span: 2 },
      { id: 'cat:c', label: 'Student type', span: 3 },
      { id: 'tag:x', label: null, span: 1 },
      { id: 'folder:f', label: 'Interviews', span: 3 },
      { id: '__other', label: null, span: 1 },
      { id: 'z', label: null, span: 1 }
    ]
    expect(mapGroupsOf(columns, headers)).toEqual([
      { id: 'cat:c:tag:d', label: 'Domestic', band: 'Student type', guids: ['a', 'b'] },
      { id: 'cat:c:tag:i', label: 'International', band: 'Student type', guids: ['c'] },
      { id: 'tag:x', label: 'Online', guids: ['a'] },
      { id: 'folder:f', label: 'Interviews', guids: ['r', 'c'] },
      { id: '__other', label: 'Other', guids: ['d'] }
    ])
  })

  it('shows one group’s documents, and each document’s groups', () => {
    const series = [{ id: 'q', label: 'Q', colour: '#a00', documents: [{ guid: 'a', count: 1 }, { guid: 'b', count: 2 }, { guid: 'c', count: 1 }, { guid: 'd', count: 1 }] }]
    const groups = [
      { id: 'dom', label: 'Domestic', guids: ['a', 'b', 'd'] },
      { id: 'int', label: 'International', guids: ['c'] },
      { id: 'onl', label: 'Online', guids: ['a'] }
    ]
    const all = buildQueriesMapData(series, sources, groups)
    expect(all.places.flatMap((p) => p.documents.map((d) => [d.name, d.groups]))).toEqual([
      ['Mia', ['Domestic', 'Online']], ['Sam', ['Domestic']], ['Wei', ['International']]
    ])
    const dom = buildQueriesMapData(series, sources, groups, [groups[0]])
    expect(dom.places.map((p) => p.name)).toEqual(['Leeds'])
    expect(dom).toMatchObject({ withLocation: 2, withoutLocation: 1, located: { q: 2 } })
    // Two groups: the documents in either.
    const both = buildQueriesMapData(series, sources, groups, [groups[1], groups[2]])
    expect(both.places.map((p) => p.name).sort()).toEqual(['Leeds', 'York'])
    expect(both).toMatchObject({ withLocation: 2, withoutLocation: 0 })
    expect(buildQueriesMapData(series, sources, groups, []).withLocation).toBe(0)
    expect(locatedIn(groups[0], series, sources)).toBe(2)
    expect(locatedIn(groups[1], series, sources)).toBe(1)
  })
})

describe('inContrastColours', () => {
  it('gives each query the next High Contrast colour, in turn', async () => {
    const { inContrastColours, CONTRAST_QUERY_COLOURS } = await import('../../src/renderer/components/Geo/queries-map-data')
    const series = Array.from({ length: CONTRAST_QUERY_COLOURS.length + 1 }, (_, i) => ({ id: `q${i}`, label: `Q${i}`, colour: '#123456', documents: [] }))
    const out = inContrastColours(series)
    expect(out.map((q) => q.colour)).toEqual([...CONTRAST_QUERY_COLOURS, CONTRAST_QUERY_COLOURS[0]])
    expect(out[0].id).toBe('q0')
  })
})
