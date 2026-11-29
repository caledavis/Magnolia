/**
 * The main window's project-level keyboard shortcuts.
 */
import { useEffect } from 'react'
import { isMac, isWindows } from '../utils/platform'
import { useDocumentStore } from '../stores/document-store'
import { useUndoStore } from '../stores/undo-store'
import { isLetterKey } from '../utils/keys'
import { menuActionForKey } from '../utils/menu-keys'
import { projectUndo } from '../utils/edit-undo'

/** Cmd/Ctrl shortcuts that act on the project rather than on text: switch
 *  tabs, select every document or code (in the pane `activePanelRef`
 *  names), project undo and redo, and Find (`openFind`). On Windows it
 *  also answers the menu's accelerators, which the menu itself can't
 *  (`menuActionForKey`), running them through `runMenuAction` as though
 *  the item had been chosen. */
export function useProjectShortcuts(
  activePanelRef: { readonly current: string | null },
  openFind: () => void,
  runMenuAction: (action: string) => void
): void {
  // Custom keyboard shortcuts for project-level operations.
  // Native text undo/redo/selectAll is handled by the menu's predefined items.
  // When no text input is focused, these shortcuts trigger project-level actions instead.
  useEffect(() => {
    const isTextInput = () => {
      const el = document.activeElement
      if (!el) return false
      const tag = el.tagName.toLowerCase()
      return tag === 'input' || tag === 'textarea' || (el as HTMLElement).isContentEditable
    }
    // A note's editor keeps no native undo history (every keystroke is a
    // project edit — see CodedTextView), so undo there is project undo.
    const inNoteEditor = () => !!(document.activeElement as HTMLElement | null)?.closest?.('[data-note-editor]')
    // Rich text, where Ctrl+I is italic — not a plain input or textarea.
    const inRichText = () => (document.activeElement as HTMLElement | null)?.isContentEditable === true
    const handleKeydown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      if (isWindows) {
        const action = menuActionForKey(e)
        // Ctrl+I is italic in rich text: a note's own editor stops the key
        // before it reaches here (CodedTextView), but the Markdown editor
        // behind code descriptions, project details, reports and map notes
        // leaves it to bubble, so Import Document stands down there rather
        // than putting a file dialog over what someone is writing. Only
        // there: in a plain field — a search or filter box — Ctrl+I means
        // nothing, so it still imports.
        if (action && !(action === 'import-document' && inRichText())) {
          e.preventDefault()
          runMenuAction(action)
          return
        }
      }
      // The other standard pair for switching tabs (the View menu has
      // Ctrl+Tab / Ctrl+Shift+Tab): Cmd+Shift+] / [ on macOS, as in
      // Safari and Finder; Ctrl+PageDown / PageUp elsewhere.
      const tabStep = isMac
        ? (e.metaKey && e.shiftKey && !e.altKey && !e.ctrlKey
            ? (e.code === 'BracketRight' ? 1 : e.code === 'BracketLeft' ? -1 : 0)
            : 0)
        : (e.ctrlKey && !e.shiftKey && !e.altKey
            ? (e.key === 'PageDown' ? 1 : e.key === 'PageUp' ? -1 : 0)
            : 0)
      if (tabStep !== 0) {
        e.preventDefault()
        useDocumentStore.getState().showAdjacentTab(tabStep)
        return
      }
      if (isLetterKey(e, 'a') && !isTextInput()) {
        if (activePanelRef.current === 'documents') {
          e.preventDefault()
          const docStore = useDocumentStore.getState()
          docStore.selectDocuments(new Set(docStore.sources.map((s) => s.guid)))
        } else if (activePanelRef.current === 'codes') {
          e.preventDefault()
          window.dispatchEvent(new CustomEvent('magnolia-select-all-codes'))
        }
      } else if (isLetterKey(e, 'z') && !e.shiftKey && (!isTextInput() || inNoteEditor())) {
        e.preventDefault()
        projectUndo(false)
      } else if (isLetterKey(e, 'z') && e.shiftKey && (!isTextInput() || inNoteEditor())) {
        e.preventDefault()
        projectUndo(true)
      } else if (isLetterKey(e, 'f')) {
        // Find is the only global Cmd/Ctrl+F behaviour — fires even
        // when a text input is focused (e.g. while the user is
        // selecting text in a transcript). Only available when a
        // document is actually open in the viewer. Opening the popup
        // also un-hides the Query Results pane so the results are
        // visible after the user runs Find.
        const guid = useDocumentStore.getState().viewedDocumentGuid
        if (!guid) return
        e.preventDefault()
        openFind()
      }
    }
    // Edit → Undo / Redo, and the keys, arrive here (utils/edit-undo.ts).
    const onProjectUndo = (e: Event) => {
      if ((e as CustomEvent<{ redo: boolean }>).detail.redo) useUndoStore.getState().redo()
      else useUndoStore.getState().undo()
    }
    window.addEventListener('keydown', handleKeydown)
    window.addEventListener('magnolia-project-undo', onProjectUndo)
    return () => {
      window.removeEventListener('keydown', handleKeydown)
      window.removeEventListener('magnolia-project-undo', onProjectUndo)
    }
  }, [activePanelRef, openFind, runMenuAction])
}
