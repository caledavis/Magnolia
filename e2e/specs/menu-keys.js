// The menu's keyboard accelerators, on the platform whose menu can't
// deliver them.
//
// On Windows a key pressed inside the webview never reaches the window
// that owns the menu, so none of the menu's own accelerators fired: Ctrl+S
// didn't save, Ctrl+N opened nothing, Ctrl+Tab didn't change tab. The page
// answers them there instead (utils/menu-keys.ts, wired up in
// app/keyboard-shortcuts.ts) and runs the same action the menu item sends.
//
// A dispatched keydown reaches the page's own handler exactly as a real key
// does, which is the whole point — a menu accelerator is what couldn't be
// reached. Off Windows the page must claim none of these, leaving them to
// the menu, so the same dispatch has to do nothing: that is checked here
// too, so this can't quietly start answering twice somewhere.
//
// Ctrl+Q, Ctrl+I and Ctrl+O would quit Magnolia or put up a native file
// dialog nothing can dismiss, so what they call is stood in for first and
// the stand-in is what's counted. Ctrl+S and Ctrl+Shift+S are left to
// test/renderer/menu-keys.test.ts for the mapping and to save-and-reopen
// for the saving: the save goes through a queue rather than one call
// worth standing in for.

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const onWindows = window.api.platform === 'win32'
  t.log(`platform ${window.api.platform}: the page ${onWindows ? 'answers' : 'leaves'} these keys`)

  const press = (key, opts = {}) => {
    window.dispatchEvent(new KeyboardEvent('keydown', {
      key,
      code: key === 'Tab' ? 'Tab' : 'Key' + key.toUpperCase(),
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
      ...opts
    }))
  }
  const viewed = () => docs.getState().viewedDocumentGuid

  // ── Ctrl+Tab / Ctrl+Shift+Tab: the next and previous tab ──
  const guids = docs.getState().sources.slice(0, 2).map((s) => s.guid)
  t.check('there are two documents to tab between', guids.length === 2)
  for (const g of guids) docs.getState().viewDocument(g)
  await t.until(() => docs.getState().openTabs.length >= 2, 5000, 100)
  const start = viewed()
  t.check('the second is the one being viewed', start === guids[1], String(start))

  press('Tab')
  await t.sleep(400)
  t.check(
    onWindows ? 'Ctrl+Tab shows another tab' : 'Ctrl+Tab is left to the menu',
    onWindows ? viewed() !== start : viewed() === start,
    `${start} → ${viewed()}`
  )

  if (onWindows) {
    press('Tab', { shiftKey: true })
    await t.sleep(400)
    t.check('Ctrl+Shift+Tab comes back', viewed() === start, String(viewed()))
  }

  // ── Ctrl+Alt+Tab is nobody's accelerator ──
  const beforeAlt = viewed()
  press('Tab', { altKey: true })
  await t.sleep(300)
  t.check('Ctrl+Alt+Tab changes nothing', viewed() === beforeAlt)

  // ── Ctrl+N: the New Code dialog (the Codes menu's own item) ──
  const modal = () => document.querySelector('.modal-overlay')
  t.check('no dialog is up to begin with', !modal())
  press('n')
  const appeared = await t.until(() => !!modal(), 4000, 100)
  t.check(
    onWindows ? 'Ctrl+N opens New Code, as the Codes menu does' : 'Ctrl+N is left to the menu',
    !!appeared === onWindows,
    `dialog ${appeared ? 'opened' : 'did not open'}`
  )
  // Leave nothing open behind us.
  if (modal()) {
    document.querySelector('.modal').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    await t.until(() => !modal(), 4000, 100)
    t.check('Escape closes it again', !modal())
  }

  // ── Ctrl+Q, Ctrl+I, Ctrl+O, against stand-ins ──
  let quits = 0
  let imports = 0
  let opens = 0
  window.api.quitApp = () => { quits++ }
  window.api.importTextFile = async () => { imports++; return null }
  window.api.pickProjectFile = async () => { opens++; return null }
  const want = onWindows ? 1 : 0

  document.body.focus()
  press('q')
  press('i')
  press('o')
  await t.sleep(500)
  t.check(onWindows ? 'Ctrl+Q quits' : 'Ctrl+Q is left to the menu', quits === want, `${quits} calls`)
  t.check('Ctrl+I imports', imports === want, `${imports} calls`)
  t.check('Ctrl+O opens', opens === want, `${opens} calls`)

  // Ctrl+I is italic in rich text, so Import stands down there — but only
  // there: in a plain field it means nothing, so it still imports.
  const field = document.createElement('input')
  const rich = document.createElement('div')
  rich.setAttribute('contenteditable', 'true')
  document.body.append(field, rich)

  field.focus()
  press('i')
  await t.sleep(300)
  t.check('Ctrl+I still imports from a plain field', imports === want * 2, `${imports} calls`)

  rich.focus()
  press('i')
  press('q')
  await t.sleep(300)
  t.check('Ctrl+I leaves rich text to its italic', imports === want * 2, `${imports} calls`)
  t.check('…while Ctrl+Q still quits from rich text', quits === want * 2, `${quits} calls`)
  field.remove()
  rich.remove()
}
