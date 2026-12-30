/**
 * Whether the pointer is lying still while the keyboard is in use.
 *
 * When something appears beneath a pointer nobody is touching (a menu opened
 * from the keyboard, say), the browser still reports the mouse as over it.
 * Taken for a movement, that would move the focus to whatever happens to be
 * there. So a key puts the keyboard in charge, until the mouse is moved or
 * pressed.
 */
let keyboard = false
let last: { x: number; y: number } | null = null

export const pointerAtRest = (): boolean => keyboard

const onKey = (): void => { keyboard = true }
const onPress = (): void => { keyboard = false }
function onMouse(e: MouseEvent): void {
  // (The first report says only where it is, not that it has moved.)
  if (last && (last.x !== e.clientX || last.y !== e.clientY)) keyboard = false
  last = { x: e.clientX, y: e.clientY }
}

// On the window, so that this is up to date before anything else is told.
// (Unit tests load this without one.)
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('mousedown', onPress, true)
  window.addEventListener('mouseover', onMouse, true)
  window.addEventListener('mousemove', onMouse, true)
}
