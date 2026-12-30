// Survey questions and respondents in a Documents box: what the box holds,
// and what the graph makes of it.
import { describe, it, expect } from 'vitest'
import {
  NONE_CHOSEN, resolveDocGraph, resolveDocScopes, wholeSurveys, withoutDoc, withoutSurveyPart, withSurveyPart,
  type DConn, type DNode, type DocGraphData, type SetOp, type SurveyPart
} from '../../src/renderer/utils/document-graph'
import { combineScopes, ownChoices } from '../../src/renderer/components/DocumentSelector/SurveyScope'

const q = (id: string) => ({ sourceGuid: 's', id })
const box = (id: string, docGuids: string[], part?: SurveyPart): DNode =>
  ({ id, kind: 'docs', x: 0, y: 0, docGuids, ...(part && { surveyParts: { s: part } }) })
const data: DocGraphData = {
  sources: [{ guid: 'd', name: 'Doc' }, { guid: 's', name: 'Survey', sourceType: 'survey' }],
  tags: [], tagMembers: {}, folders: [], sourceFolder: {}, respondentTagMembers: {}, questionTagMembers: {},
  surveyEntities: { s: { questions: { q1: '', q2: '', q3: '' }, respondents: { r1: '', r2: '' } } }
}
const result: DNode = { id: 'result', kind: 'result', x: 0, y: 0 }

function combine(op: SetOp, a: DNode, b: DNode) {
  const nodes: DNode[] = [a, b, { id: 'op', kind: 'setOp', x: 0, y: 0, setOps: [op] }, result]
  const conns: DConn[] = [
    { id: '1', from: a.id, to: 'op', toPort: 0 }, { id: '2', from: b.id, to: 'op', toPort: 1 }, { id: '3', from: 'op', to: 'result', toPort: 0 }
  ]
  const scopes = resolveDocScopes(nodes, conns, data)
  return { docs: resolveDocGraph(nodes, conns, data).sort(), questions: scopes.questions.map((r) => r.id), respondents: scopes.respondents.map((r) => r.id) }
}

describe('a Documents box with part of a survey', () => {
  it('takes questions and respondents with their survey, once each', () => {
    let n = withSurveyPart(box('b', ['d']), 'questions', q('q1'))
    n = withSurveyPart(withSurveyPart(n, 'questions', q('q1')), 'respondents', q('r1'))
    expect(n.docGuids).toEqual(['d', 's'])
    expect(n.surveyParts).toEqual({ s: { questions: ['q1'], respondents: ['r1'] } })
  })

  it('lets them go again, and the survey with the last', () => {
    let n = box('b', ['d', 's'], { questions: ['q1', 'q2'], respondents: ['r1'] })
    n = withoutSurveyPart(n, 'questions', q('q1'))
    expect(n.surveyParts).toEqual({ s: { questions: ['q2'], respondents: ['r1'] } })
    n = withoutSurveyPart(withoutSurveyPart(n, 'questions', q('q2')), 'respondents', q('r1'))
    expect(n).toEqual(box('b', ['d']))
  })

  it('forgets the part when the survey goes, or is dropped whole', () => {
    const n = box('b', ['d', 's'], { questions: ['q1'] })
    expect(withoutDoc(n, 's')).toEqual(box('b', ['d']))
    expect(wholeSurveys(n, ['s'])).toEqual(box('b', ['d', 's']))
    expect(wholeSurveys(n, ['d'])).toEqual(n)
  })

  it('counts only once connected to Result', () => {
    const n = box('b', ['s'], { questions: ['q1'] })
    expect(resolveDocScopes([n, result], [], data)).toEqual({ questions: [], respondents: [] })
    expect(resolveDocScopes([n, result], [{ id: '1', from: 'b', to: 'result', toPort: 0 }], data).questions).toEqual([q('q1')])
  })
})

describe('logical boxes', () => {
  const some = (id: string, part: SurveyPart) => box(id, ['s'], part)
  it('union', () => {
    expect(combine('union', some('a', { questions: ['q1'] }), some('b', { questions: ['q2'] })).questions).toEqual(['q1', 'q2'])
    expect(combine('union', some('a', { questions: ['q1'] }), box('b', ['d', 's']))).toEqual({ docs: ['d', 's'], questions: [], respondents: [] })
  })
  it('intersect', () => {
    expect(combine('intersect', some('a', { questions: ['q1', 'q2'] }), some('b', { questions: ['q2'], respondents: ['r1'] }))).toEqual({ docs: ['s'], questions: ['q2'], respondents: ['r1'] })
    expect(combine('intersect', some('a', { questions: ['q1'] }), some('b', { questions: ['q2'] })).docs).toEqual([])
    expect(combine('intersect', box('a', ['d', 's']), some('b', { questions: ['q2'] }))).toEqual({ docs: ['s'], questions: ['q2'], respondents: [] })
  })
  it('subtract', () => {
    expect(combine('subtract', box('a', ['d', 's']), some('b', { questions: ['q2'] }))).toEqual({ docs: ['d', 's'], questions: ['q1', 'q3'], respondents: [] })
    expect(combine('subtract', some('a', { questions: ['q1'] }), some('b', { questions: ['q1'] })).questions).toEqual([NONE_CHOSEN])
    expect(combine('subtract', some('a', { questions: ['q1'] }), box('b', ['s'])).docs).toEqual([])
  })
})

describe('the boxes with the checklists', () => {
  it('keeps what both let in', () => {
    expect(combineScopes([q('q1'), q('q2')], [])).toEqual([q('q1'), q('q2')])
    expect(combineScopes([], [q('q1')])).toEqual([q('q1')])
    expect(combineScopes([q('q1'), q('q2')], [q('q2'), q('q3')])).toEqual([q('q2')])
    expect(combineScopes([q('q1')], [q('q3')])).toEqual([q(NONE_CHOSEN)])
  })
  it('tells a checklist’s choices from the boxes’ when reopened', () => {
    expect(ownChoices([q('q1'), q('q2')], [q('q2'), q('q1')])).toEqual([])
    expect(ownChoices([q('q1')], [q('q1'), q('q2')])).toEqual([q('q1')])
    expect(ownChoices([q('q1')], [])).toEqual([q('q1')])
  })
})
