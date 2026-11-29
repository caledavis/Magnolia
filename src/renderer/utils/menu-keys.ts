/**
 * The menu's keyboard accelerators, for the platform whose menu can't
 * deliver them.
 *
 * On Windows a key pressed inside the webview never reaches the window
 * that owns the menu, so none of the menu's own accelerators ever fired —
 * Ctrl+S didn't save, Ctrl+O didn't open, F11 did nothing. The page
 * answers them itself there (app/keyboard-shortcuts.ts for these, and
 * platform/tauri-api.ts for F11), running the same action the menu item
 * sends.
 *
 * Keep this in step with the accelerators in `src-tauri/src/menu.rs`. The
 * ones left out are either answered elsewhere in the page already
 * (Ctrl+Z and Ctrl+Shift+Z, keyboard-shortcuts.ts), belong to macOS, or
 * are only in development builds (Ctrl+R, Ctrl+Shift+I).
 */
import { isLetterKey } from './keys'

/** The menu action for a Ctrl-chord, or null if the menu has no such
 *  accelerator. Call it only once Ctrl (or Cmd) is known to be held. */
export function menuActionForKey(e: { key: string; code: string; shiftKey: boolean; altKey: boolean }): string | null {
  // Alt makes it a different chord, and none of the menu's use it.
  if (e.altKey) return null
  if (e.key === 'Tab') return e.shiftKey ? 'previous-tab' : 'next-tab'
  if (isLetterKey(e, 's')) return e.shiftKey ? 'save-project-as' : 'save-project'
  // Everything below is the plain chord only.
  if (e.shiftKey) return null
  if (isLetterKey(e, 'o')) return 'open-project'
  if (isLetterKey(e, 'i')) return 'import-document'
  if (isLetterKey(e, 'n')) return 'new-code'
  if (isLetterKey(e, 'q')) return 'quit'
  return null
}
