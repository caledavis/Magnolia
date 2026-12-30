import { describe, expect, it } from 'vitest'
import { withoutUncoded, type CodeSegment } from '../../src/renderer/components/Analysis/code-orders-chart'

const seg = (from: number, to: number): CodeSegment => ({ start: from, end: to, from, to, color: '#336699', codeGuid: `${from}`, codeName: '' })
const drawn = (segments: CodeSegment[]) => withoutUncoded(segments).map((s) => [s.start, s.end].map((v) => Number(v.toFixed(4))))

describe('Code Orders without the uncoded segments', () => {
  it('closes the gaps, keeping the order and the relative lengths', () => {
    expect(drawn([seg(0.1, 0.2), seg(0.5, 0.8)])).toEqual([[0, 0.25], [0.25, 1]])
  })
  it('keeps overlaps and what is within another as they are', () => {
    expect(drawn([seg(0.1, 0.4), seg(0.2, 0.3), seg(0.3, 0.5), seg(0.9, 1)])).toEqual([[0, 0.6], [0.2, 0.4], [0.4, 0.8], [0.8, 1]])
  })
  it('leaves where each is in the document alone, and copes with none', () => {
    expect(withoutUncoded([seg(0.5, 0.6)])[0]).toMatchObject({ start: 0, end: 1, from: 0.5, to: 0.6 })
    expect(withoutUncoded([])).toEqual([])
  })
})
