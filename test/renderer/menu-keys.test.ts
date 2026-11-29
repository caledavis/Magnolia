import { describe, expect, it } from 'vitest'
import { menuActionForKey } from '../../src/renderer/utils/menu-keys'

/** A Ctrl-chord as the handler sees it (Ctrl is already known to be held). */
const chord = (key: string, code: string, mods: { shiftKey?: boolean; altKey?: boolean } = {}) =>
  menuActionForKey({ key, code, shiftKey: false, altKey: false, ...mods })

describe("the menu's accelerators, for the platform whose menu can't deliver them", () => {
  it('run the action each menu item sends', () => {
    expect(chord('s', 'KeyS')).toBe('save-project')
    expect(chord('o', 'KeyO')).toBe('open-project')
    expect(chord('i', 'KeyI')).toBe('import-document')
    expect(chord('n', 'KeyN')).toBe('new-code')
    expect(chord('Tab', 'Tab')).toBe('next-tab')
    expect(chord('q', 'KeyQ')).toBe('quit')
  })

  it('tell Shift apart: Save As and the previous tab, and nothing else', () => {
    expect(chord('S', 'KeyS', { shiftKey: true })).toBe('save-project-as')
    expect(chord('Tab', 'Tab', { shiftKey: true })).toBe('previous-tab')
    // Ctrl+Shift+O / I / N are nobody's accelerator: left for the page.
    expect(chord('o', 'KeyO', { shiftKey: true })).toBe(null)
    expect(chord('i', 'KeyI', { shiftKey: true })).toBe(null)
    expect(chord('n', 'KeyN', { shiftKey: true })).toBe(null)
    expect(chord('q', 'KeyQ', { shiftKey: true })).toBe(null)
  })

  it('leave Alt chords alone, which no menu item uses', () => {
    expect(chord('s', 'KeyS', { altKey: true })).toBe(null)
    expect(chord('Tab', 'Tab', { altKey: true })).toBe(null)
  })

  it('answer keys by where they sit, so another layout still saves', () => {
    // Russian: the S key types "ы", the O key "щ" (utils/keys isLetterKey).
    expect(chord('ы', 'KeyS')).toBe('save-project')
    expect(chord('щ', 'KeyO')).toBe('open-project')
    // AZERTY: N sits where QWERTY's N is, but M is where ";" is — a letter
    // that isn't one of ours stays null rather than matching by position.
    expect(chord('m', 'Semicolon')).toBe(null)
  })

  it('claim nothing the menu has no accelerator for', () => {
    for (const [key, code] of [['a', 'KeyA'], ['z', 'KeyZ'], ['f', 'KeyF'], ['w', 'KeyW'], ['r', 'KeyR']]) {
      expect(chord(key, code), `Ctrl+${key}`).toBe(null)
    }
  })
})
