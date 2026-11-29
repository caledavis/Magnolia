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
// Ctrl+S, Ctrl+O, Ctrl+I and Ctrl+Shift+S aren't pressed here: Open,
// Import and Save As put up a native file dialog, which nothing in a test
// can dismiss. Nor is Ctrl+Q, which would quit Magnolia before the harness
// could report that the run finished. Their mapping is covered by
// test/renderer/menu-keys.test.ts.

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
}
