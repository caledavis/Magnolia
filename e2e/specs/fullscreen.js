// Full screen: the window API does it, and F11 does it from the page.
//
// View → Full Screen carries F11 as a menu accelerator, which is enough on
// macOS and Linux. On Windows a key pressed inside the webview never
// reaches the window that owns the menu, so the accelerator never fired and
// F11 did nothing at all; the page takes the key itself there
// (platform/tauri-api.ts). Pop-out windows have no menu on any platform
// but macOS, so the page is the only thing that could ever answer F11 in
// one of those.

async function spec(t) {
  const full = () => window.api.isFullscreen()

  t.check('the window starts out not full screen', (await full()) === false)

  // 1. The window itself. If this fails, nothing else can work — the
  //    main window is undecorated off macOS, and a borderless window that
  //    refuses to go full screen would be the real fault, rather than the
  //    key never arriving.
  await window.api.toggleFullscreen()
  await t.until(async () => (await full()) === true, 5000, 100)
  t.check('toggleFullscreen() makes the window full screen', (await full()) === true)
  await window.api.toggleFullscreen()
  await t.until(async () => (await full()) === false, 5000, 100)
  t.check('…and toggling again brings it back', (await full()) === false)

  // 2. F11 from the page. A synthetic keydown reaches the page's own
  //    handler exactly as a real key does; it can't test a menu
  //    accelerator, which is the point — the accelerator is what didn't
  //    work.
  const f11 = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F11', bubbles: true, cancelable: true }))

  f11()
  await t.until(async () => (await full()) === true, 5000, 100)
  t.check('F11 makes the window full screen', (await full()) === true)

  f11()
  await t.until(async () => (await full()) === false, 5000, 100)
  t.check('F11 again brings it back', (await full()) === false)

  // 3. F11 with a modifier isn't ours: it belongs to whatever else wants
  //    it, and mustn't toggle the window behind that.
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F11', ctrlKey: true, bubbles: true, cancelable: true }))
  await t.sleep(500)
  t.check('Ctrl+F11 leaves the window alone', (await full()) === false)
}
