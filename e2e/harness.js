// Runs in Magnolia's main window, ahead of each spec (see run.mjs). It
// reports to the runner through the automation_log command, one line per
// event: "CHECK ok|FAIL <label>", "ERROR <message>", "DONE".
// Specs define `async function spec(t)`; `t` is the toolkit below.
;(function () {
  if (window.top !== window || window.__e2e) return
  window.__e2e = true
  // How the Codes and Documents panes are sorted is kept in web storage,
  // which every development build on this computer shares: the specs running
  // beside this one, and a developer's own copy. So each run has its own,
  // starting unsorted. (This runs before the page's scripts.)
  const own = new Map()
  const isSort = (k) => /^magnolia-(codes|documents)-sort/.test(k)
  const { getItem, setItem } = Storage.prototype
  Storage.prototype.getItem = function (k) { return isSort(k) ? own.get(k) ?? null : getItem.call(this, k) }
  Storage.prototype.setItem = function (k, v) { if (isSort(k)) own.set(k, String(v)); else setItem.call(this, k, v) }
  const call = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args)
  const log = (m) => call('automation_log', { message: String(m) })

  // Anything the page reports as wrong fails the run.
  const origError = console.error
  console.error = (...a) => {
    log('ERROR console.error: ' + a.map((x) => (x && x.stack) || String(x)).join(' ').slice(0, 400))
    origError(...a)
  }
  const origWarn = console.warn
  console.warn = (...a) => {
    const s = a.map(String).join(' ')
    // "Invalid layout" is react-resizable-panels saying a PanelGroup's
    // sizes don't add up to 100 (App.tsx equalShares): a real mistake, and
    // one that only shows in the console, so let it fail the run.
    if (/React|Maximum update depth|act\(|Invalid layout/i.test(s)) log('ERROR console.warn: ' + s.slice(0, 400))
    origWarn(...a)
  }
  addEventListener('error', (e) => log('ERROR ' + e.message))
  addEventListener('unhandledrejection', (e) => log('ERROR unhandled rejection: ' + ((e.reason && e.reason.message) || e.reason)))

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const t = {
    log,
    call,
    sleep,
    /** Record a check; a failed one fails the run. */
    check(label, ok, detail) {
      log('CHECK ' + (ok ? 'ok   ' : 'FAIL ') + label + (detail ? ' — ' + detail : ''))
      return !!ok
    },
    /** A module of the app (as the dev server serves it), e.g. t.module('stores/query-store'). */
    //  The address the app itself loaded it from: a dev server that has
    //  reloaded a module since it started serves it as "…?t=<when>", and
    //  importing the plain address would give a second, separate copy of
    //  it (a store with nothing in it).
    module: (path) => {
      const plain = location.origin + '/' + path + '.ts'
      const loaded = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.split('?')[0] === plain).pop()
      return import(loaded ?? plain)
    },
    visible: (el) => !!el && el.offsetParent !== null,
    /** Click as a user does: press, release, click. */
    press(el) {
      for (const type of ['mousedown', 'mouseup']) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }))
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    },
    dblclick(el) {
      t.press(el)
      el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
    },
    /** Wait until `test()` is truthy (polling), or give up after `ms`. */
    async until(test, ms = 10000, step = 100) {
      const start = Date.now()
      while (Date.now() - start < ms) {
        const v = await test()
        if (v) return v
        await sleep(step)
      }
      return null
    }
  }

  ;(async () => {
    await new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r)))
    try {
      // The project opens, and settles, before the spec starts.
      const project = (await t.module('stores/project-store')).useProjectStore
      if (!(await t.until(() => project.getState().filePath, 30000))) throw new Error('the project never opened')
      await sleep(2000)
      // eslint-disable-next-line no-undef
      await spec(t)
    } catch (e) {
      // WebKit's stack is only where it was thrown: the message says what.
      log('ERROR spec threw: ' + String((e && e.message) || e) + (e && e.stack ? ' at ' + e.stack : ''))
    }
    log('DONE')
    await call('automation_quit')
  })()
})()
