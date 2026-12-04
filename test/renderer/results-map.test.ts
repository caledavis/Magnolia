import { describe, it, expect } from 'vitest'
import { buildResultsMapData } from '../../src/renderer/components/Geo/results-map-data'
import type { GeoLocation, QueryResult } from '../../src/renderer/models/types'

const brisbane: GeoLocation = { kind: 'region', name: 'Brisbane', lat: -27.46896, lon: 153.0235 }
const sydney: GeoLocation = { kind: 'point', name: 'Sydney', lat: -33.8688, lon: 151.2093 }
const result = (sourceGuid: string, extra: Partial<QueryResult> = {}): QueryResult => ({
  sourceGuid, sourceName: sourceGuid, selectionGuid: Math.random().toString(), startPosition: 0, endPosition: 1,
  matchedText: '', contextBefore: '', contextAfter: '', matchedCodes: [], ...extra
})

describe('the Results Map', () => {
  const sources = [
    { guid: 'a', name: 'Mia', location: brisbane },
    { guid: 'b', name: 'Sam', location: { ...brisbane } },
    { guid: 'c', name: 'Wei', location: sydney },
    { guid: 'd', name: 'Chloe' },
    { guid: 's', name: 'Survey', sourceType: 'survey', location: sydney }
  ]

  it('counts results, and puts documents at the same place on one dot', () => {
    const data = buildResultsMapData(
      [result('a'), result('a'), result('b'), result('c'), result('d'), result('s', { surveyCell: { respondentId: 'r', questionId: 'q' } })],
      sources, 'Query'
    )
    expect(data.withLocation).toBe(4)
    // Chloe has none, and a survey can't have one.
    expect(data.withoutLocation).toBe(2)
    expect(data.places).toHaveLength(2)
    const bne = data.places.find((p) => p.name === 'Brisbane')!
    // Each document once, however many of its passages matched.
    expect(bne.documents.map((d) => d.name)).toEqual(['Mia', 'Sam'])
    expect(data.places.find((p) => p.name === 'Sydney')!.documents).toHaveLength(1)
  })

  it('shows nothing without results', () => {
    const data = buildResultsMapData([], sources, 'Query')
    expect(data).toMatchObject({ withLocation: 0, withoutLocation: 0, places: [] })
  })
})
