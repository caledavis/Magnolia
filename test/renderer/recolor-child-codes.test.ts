import { beforeEach, describe, expect, it } from 'vitest'
import { useCodeStore } from '../../src/renderer/stores/code-store'
import { childCodeColour } from '../../src/renderer/utils/code-colours'
import { flattenCodes } from '../../src/renderer/utils/code-tree'
import type { Code } from '../../src/renderer/models/types'

const code = (guid: string, color: string | undefined, children: Code[] = []): Code => ({ guid, name: guid, isCodable: true, color, children })
const colours = () => Object.fromEntries(flattenCodes(useCodeStore.getState().codes).map((c) => [c.guid, c.color]))

beforeEach(() => {
  useCodeStore.setState({ codes: [
    code('A', '#3A78D8', [code('A1', '#ff0000', [code('A1a', '#00ff00')]), code('A2', undefined)]),
    code('B', '#2a9d8f', [code('B1', '#111111')])
  ] })
})

describe('recolouring child codes', () => {
  it('is 30% of the way to white', () => {
    expect(childCodeColour('#3a78d8')).toBe('#75a1e4')
    expect(childCodeColour('#000000')).toBe('#4d4d4d')
    expect(childCodeColour('#ffffff')).toBe('#ffffff')
  })
  it('uses the default grey for a code with no colour', () => {
    expect(childCodeColour(undefined)).toBe(childCodeColour('#888888'))
  })
  it('stops getting lighter at the third level', () => {
    expect(childCodeColour('#3a78d8', 9)).toBe(childCodeColour('#3a78d8', 3))
  })
  it('recolours everything under the code, and nothing else', () => {
    useCodeStore.getState().recolorChildCodes('A')
    expect(colours()).toEqual({
      A: '#3A78D8', A1: '#75a1e4', A2: '#75a1e4', A1a: childCodeColour('#3a78d8', 2), B: '#2a9d8f', B1: '#111111'
    })
  })
  it('does nothing to a code without children', () => {
    const before = useCodeStore.getState().codes
    useCodeStore.getState().recolorChildCodes('B1')
    expect(useCodeStore.getState().codes).toBe(before)
  })
})
