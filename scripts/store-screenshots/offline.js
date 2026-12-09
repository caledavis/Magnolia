// The half of manual test 15 that needs the network off (and so a person
// to turn it off): with no internet, Edit Location shows the "No internet
// connection" notice instead of the map, the location already saved is
// still listed, and it can be removed.
//
// Run it with the machine's network off:
//   node scripts/store-screenshots/shots.mjs --spec offline.js
//
// It opens a copy of the app of its own, so a Magnolia already running is
// left alone. Everything the check needs is local: the project is built
// in the app, and the dev server is on this machine.
//
// Why a fresh window is the only place this shows: mapStyle() keeps each
// style it has fetched for the life of the window (map-style.ts), so once
// any map has drawn, the style resolves from memory with no network and
// the notice can never stand in again — the map goes on drawing from
// whatever tiles the webview has cached, which is the right thing for it
// to do and is what a person sees when they turn the network off with
// Magnolia already open.

;(async () => {
  const call = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args)
  const log = (m) => call('automation_log', { message: String(m) })
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const check = (label, ok, detail) => log('CHECK ' + (ok ? 'ok   ' : 'FAIL ') + label + (detail ? ' — ' + detail : ''))
  const until = async (test, ms = 15000, step = 150) => {
    const start = Date.now()
    while (Date.now() - start < ms) {
      const v = await test()
      if (v) return v
      await sleep(step)
    }
    return null
  }
  const mod = (path) => {
    const plain = location.origin + '/' + path + '.ts'
    const loaded = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.split('?')[0] === plain).pop()
    return import(loaded ?? plain)
  }
  const onScreen = (el) => !!el && el.getBoundingClientRect().width > 0
  const press = (el) => {
    for (const type of ['mousedown', 'mouseup']) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }))
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  }
  const text = (el) => (el?.textContent ?? '').trim()
  const byText = (label, selector = 'button') =>
    [...document.querySelectorAll(selector)].filter((e) => onScreen(e) && text(e) === label)[0]
  const dialog = () => document.querySelector('[role="dialog"]')
  const shot = async (name, settle = 1200) => {
    await sleep(settle)
    await log('READY ' + name)
    const ok = await until(async () => {
      try {
        const r = await fetch('/store-ack-' + name + '.txt?t=' + Date.now(), { cache: 'no-store' })
        return r.ok && (await r.text()).trim() === 'captured'
      } catch {
        return false
      }
    }, 180000, 300)
    await log((ok ? 'SHOT ' : 'ERROR no ack for ') + name)
  }

  try {
    await new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r)))
    const docs = (await mod('stores/document-store')).useDocumentStore
    const project = (await mod('stores/project-store')).useProjectStore
    const editLocation = (await mod('components/Geo/edit-location-store')).useEditLocationStore

    if (!(await until(() => project.getState().filePath, 30000))) throw new Error('the project never opened')
    await sleep(1200)
    await call('automation_set_size', { width: 1300, height: 900 })
    await sleep(400)

    // A document with a location already saved — set here rather than
    // searched for, since searching is what there is no network for.
    const interview = INTERVIEWS[0]
    const name = interview.place + ' - ' + interview.participant + '.txt'
    const guid = docs.getState().addSource(name, interview.text, 'text')
    const place = PLACES[interview.place]
    docs.getState().setSourceLocation(guid, { kind: 'point', name: place.name, lat: place.lat, lon: place.lon })
    await sleep(600)
    await log('INFO the document is at ' + place.name)

    // Nothing has drawn a map in this window yet, so this is the first
    // time its style is asked for.
    editLocation.getState().open(guid)
    await sleep(1500)
    check('15 the Edit Location dialog opens', !!dialog())

    const notice = await until(() => {
      const el = [...(dialog()?.querySelectorAll('[role="status"]') ?? [])].find((e) => /internet/i.test(text(e)))
      return el ? text(el) : null
    }, 30000)
    const canvas = dialog()?.querySelector('.maplibregl-canvas')
    check('15 a "No internet connection" notice stands in for the map', !!notice && !canvas,
      notice ? notice.slice(0, 80) + (canvas ? ' — but a map drew as well' : '') : 'no notice in 30 s' + (canvas ? ', and a map drew' : ''))

    const line = text(dialog()?.querySelector('[aria-live="polite"]')).replace(/\s+/g, ' ')
    check('15 the location saved is still listed', line.includes(place.name), line.slice(0, 90))

    // Searching, with no network: the box says why rather than hanging.
    const input = dialog()?.querySelector('input[type="search"]')
    if (input) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
      setter.call(input, 'Sydney')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' }))
    }
    const searchSaid = await until(() => {
      const el = [...(dialog()?.querySelectorAll('[role="alert"], [role="status"]') ?? [])].find((e) => /can.t search/i.test(text(e)))
      return el ? text(el) : null
    }, 25000)
    check('15 searching says why it can\'t', !!searchSaid, searchSaid || 'the search said nothing in 25 s')
    await shot('geo15-offline')

    // And the location can still be taken off.
    const remove = byText('Remove Location')
    check('15 Remove Location is offered', !!remove)
    if (remove) {
      press(remove)
      await sleep(600)
      const save = byText('Save')
      if (save) press(save)
      await sleep(1200)
    }
    const left = docs.getState().sources.find((s) => s.guid === guid)?.location
    check('15 the location can be removed', !left, left ? 'it is still ' + left.name : 'the document has no location now')
  } catch (e) {
    await log('ERROR offline threw: ' + String((e && e.message) || e) + (e && e.stack ? ' at ' + e.stack : ''))
  }
  await log('DONE')
  await call('automation_quit')
})()
