import { describe, expect, it } from 'vitest'
import { headingFor } from '../../src/renderer/components/Submenu'

const right = { left: 200, right: 380, top: 100, bottom: 240 }
const left = { left: -180, right: 0, top: 100, bottom: 240 }

describe('whether the pointer is on its way to a submenu', () => {
  it('is when its path meets the submenu, on either side', () => {
    expect(headingFor({ x: 100, y: 110 }, { x: 110, y: 118 }, right)).toBe(true)
    expect(headingFor({ x: 100, y: 110 }, { x: 90, y: 118 }, left)).toBe(true)
  })
  it('is not when it goes straight down, past the end, or away', () => {
    expect(headingFor({ x: 100, y: 110 }, { x: 100, y: 118 }, right)).toBe(false)
    expect(headingFor({ x: 100, y: 110 }, { x: 101, y: 118 }, right)).toBe(false)
    expect(headingFor({ x: 100, y: 110 }, { x: 90, y: 112 }, right)).toBe(false)
    expect(headingFor({ x: 100, y: 110 }, { x: 110, y: 112 }, left)).toBe(false)
  })
})
