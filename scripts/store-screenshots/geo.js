// Manual tests 14, 15 and 16 (e2e/MANUAL-TESTS.md), driven through the
// automation hook on Windows: Edit Location with its place search, the
// Document Selector's Location box, and the Results Map window. Each
// step reports CHECK ok / CHECK FAIL, and the views worth looking at are
// captured.
//
// Both reach OpenStreetMap over the network — Nominatim for the search,
// OpenFreeMap for the tiles — which is most of the point on Windows:
// WebView2 loads MapLibre's worker its own way, and the search goes
// through the system's TLS and proxy settings. A run with no network
// proves nothing, so a failure to reach either is reported as that
// rather than as a broken map.
//
// Each map puts its MapLibre instance on its container element in a
// development build (`import.meta.env.DEV`, GeoMap.tsx), which is how the
// view, its layers and its sources are read here.
//
// The Results Map is a window of its own, which this script doesn't run
// in: it is asked what it holds with `automation_eval`, and what it says
// comes back through `automation_log` like everything else here.
//
// Not covered, and still for a person: the network-off half of item 15
// (the "No internet connection" notice), item 16's windows coming
// forward with a flashing header, its report with Include Map, and
// whether any of it LOOKS right — the captures are for that.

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
  /** A context menu is position: fixed, so offsetParent is null and the
   *  usual visibility test says no: measure instead. */
  const onScreen = (el) => !!el && el.getBoundingClientRect().width > 0
  const press = (el) => {
    for (const type of ['mousedown', 'mouseup']) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }))
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  }
  const text = (el) => (el?.textContent ?? '').trim()
  const byText = (label, selector = 'button, [role="menuitem"], .context-menu-item, label, a') =>
    [...document.querySelectorAll(selector)].filter((e) => onScreen(e) && text(e) === label)[0]
  /** Type into a controlled input the way React hears it. */
  const typeInto = (input, value) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const enter = (el) => el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' }))
  /** The MapLibre map inside `root`, once it has drawn its style. */
  const mapIn = async (root, ms = 30000) => {
    const box = await until(() => [...(root ?? document).querySelectorAll('div')].find((d) => d.map && d.map.getCenter), ms)
    if (!box) return null
    const map = box.map
    await until(() => map.isStyleLoaded() || null, ms)
    return map
  }
  /** What a layer is actually drawing, which is the question each time:
   *  GeoMap puts the location in `loc-fill` / `loc-line` / `loc-point`
   *  and a Within box's distance in `circle-fill` (GeoMap.tsx). Asked of
   *  the map rather than of its sources, whose innards are MapLibre's. */
  const drawn = async (map, layer, ms = 12000) =>
    (await until(() => {
      if (!map.getLayer(layer)) return null
      const features = map.queryRenderedFeatures({ layers: [layer] })
      return features.length ? features : null
    }, ms)) ?? []
  const where = (map) => {
    const c = map.getCenter()
    return { lat: +c.lat.toFixed(4), lon: +c.lng.toFixed(4), zoom: +map.getZoom().toFixed(3) }
  }
  const dialog = () => document.querySelector('[role="dialog"]')

  /** Stop so the runner can capture, then wait for its ack. */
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
    const codeStore = (await mod('stores/code-store')).useCodeStore
    const project = (await mod('stores/project-store')).useProjectStore
    const editLocation = (await mod('components/Geo/edit-location-store')).useEditLocationStore
    const tabIds = await mod('utils/tab-ids')
    const tabs = (await mod('stores/analysis-tabs-store')).useAnalysisTabsStore
    const queries = (await mod('stores/query-store')).useQueryStore

    if (!(await until(() => project.getState().filePath, 30000))) throw new Error('the project never opened')
    await sleep(1200)
    await call('automation_set_size', { width: 1500, height: 950 })
    await sleep(500)

    // ── A project to put locations on ────────────────────────────────
    const code = {}
    for (const c of CODES) {
      code[c.name] = codeStore.getState().addCode(c.name, c.color)
      for (const child of c.children ?? []) code[child.name] = codeStore.getState().addCode(child.name, child.color, code[c.name])
    }
    const docGuid = {}
    for (const i of INTERVIEWS.slice(0, 5)) {
      const name = i.place + ' - ' + i.participant + '.txt'
      const guid = docs.getState().addSource(name, i.text, 'text')
      docGuid[i.place] = guid
      for (const [phrase, names] of i.codes) {
        const at = i.text.indexOf(phrase)
        if (at < 0) continue
        const sel = docs.getState().addSelection(guid, at, at + phrase.length, phrase)
        for (const n of names) if (code[n]) docs.getState().addCodingToSelection(guid, sel, code[n])
      }
    }
    // A second interview recorded in Brisbane, so two documents share a
    // place on the Results Map (item 16 asks for two in one city).
    const second = INTERVIEWS[3]
    const secondGuid = docs.getState().addSource('Brisbane - Participant 44.txt', second.text, 'text')
    for (const [phrase, names] of second.codes) {
      const where = second.text.indexOf(phrase)
      if (where < 0) continue
      const sel = docs.getState().addSelection(secondGuid, where, where + phrase.length, phrase)
      for (const n of names) if (code[n]) docs.getState().addCodingToSelection(secondGuid, sel, code[n])
    }
    await log('INFO documents: ' + Object.keys(docGuid).join(', ') + ', Brisbane (Participant 44)')

    // ══ 14. Maps and place search ═══════════════════════════════════
    const subject = 'Cairns'
    const subjectName = subject + ' - Participant 11.txt'

    // Its own menu in the Document Browser, as the step says to open it.
    const row = [...document.querySelectorAll('[role="treeitem"]')].find((e) => text(e).includes(subjectName))
    check('14 the document is in the browser', !!row, row ? subjectName : 'no row for ' + subjectName)
    if (row) {
      row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 120, clientY: 220 }))
      await sleep(600)
      const items = [...document.querySelectorAll('.context-menu-item')].filter(onScreen)
      await log('PROBE document menu :: ' + items.map(text).join(' | '))
      const edit = items.find((e) => text(e) === 'Edit Location...')
      check('14 Edit Location... is in the document\'s menu', !!edit)
      if (edit) press(edit)
      await sleep(700)
    }
    if (!dialog()) {
      await log('INFO opening Edit Location from its store instead')
      editLocation.getState().open(docGuid[subject])
      await sleep(800)
    }
    check('14 the Edit Location dialog opens', !!dialog(), text(dialog()?.querySelector('h2')))

    // The map draws: a style loaded from OpenFreeMap, not an offline notice.
    const map = await mapIn(dialog())
    check('14 the map draws', !!map, map ? 'style loaded, at ' + JSON.stringify(where(map)) : 'no map drew in 30 s — is this machine on the internet?')
    if (map) {
      // Place names in capitals: the style asks for it (map-style.ts).
      const capitals = map.getStyle().layers.filter((l) => l.layout && l.layout['text-transform'] === 'uppercase')
      check('14 place names are asked for in capitals', capitals.length > 0, capitals.length + ' layers with text-transform uppercase')
    }

    // Search: type Brisbane, press Enter, and take the Region.
    const input = dialog()?.querySelector('input[type="search"]')
    check('14 the search box is there', !!input, input?.placeholder)
    if (input) {
      typeInto(input, 'Brisbane')
      enter(input)
      const list = await until(() => {
        const box = dialog().querySelector('[role="listbox"]')
        return box && box.querySelectorAll('[role="option"]').length ? box : null
      }, 25000)
      const options = list ? [...list.querySelectorAll('[role="option"]')] : []
      await log('PROBE places found :: ' + options.map(text).join(' | '))
      check('14 the search finds places', options.length > 0, options.length + ' results for "Brisbane"')
      const region = options.find((o) => text(o).startsWith('Brisbane') && text(o).includes('Region')) || options[0]
      if (region) {
        press(region)
        await sleep(2500)
      }
    }

    // The region's outline: a polygon in the map's source, and the
    // dialog saying Region rather than Point.
    const kind = text([...dialog().querySelectorAll('div')].find((d) => /·/.test(text(d)) && /^(Region|Point)/.test(text(d))))
    const chosen = text(dialog().querySelector('[aria-live="polite"] div div'))
    const outline = map ? await drawn(map, 'loc-line') : []
    check('14 the region chosen shows its outline', outline.length > 0,
      (chosen || '') + ' — ' + (outline.length ? outline.length + ' outline shape(s) drawn, ' + outline[0].geometry.type : 'nothing drawn in loc-line') + (kind ? ' · ' + kind : ''))
    const lightLayer = map ? JSON.stringify(map.getStyle().layers[0]) : ''
    await shot('geo14-region')

    // Click the map: a dot goes there, named within a moment, and the
    // view stays where it was.
    let picked = null
    if (map) {
      const before = where(map)
      const canvas = dialog().querySelector('.maplibregl-canvas')
      const r = canvas.getBoundingClientRect()
      const at = { clientX: Math.round(r.left + r.width * 0.5), clientY: Math.round(r.top + r.height * 0.45) }
      for (const type of ['mousedown', 'mouseup', 'click']) {
        canvas.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: 1, ...at }))
      }
      const dot = await until(() => {
        const line = text(dialog().querySelector('[aria-live="polite"]'))
        return /Point ·/.test(line) ? line : null
      }, 8000)
      check('14 clicking the map puts a point there', !!dot, (dot || 'nothing was picked').replace(/\s+/g, ' ').slice(0, 90))
      const named = await until(() => {
        const name = text(dialog().querySelector('[aria-live="polite"] div div'))
        return name && name !== 'Looking up the address…' ? name : null
      }, 12000)
      check('14 the point is named from its address', !!named, named || 'it was still looking the address up after 12 s')
      const after = where(map)
      check('14 the view stays put', JSON.stringify(before) === JSON.stringify(after), JSON.stringify(before) + ' → ' + JSON.stringify(after))
      picked = named
    }
    await shot('geo14-point')

    // Save, and the pin beside the document's name.
    const save = byText('Save')
    if (save) press(save)
    await sleep(1500)
    const saved = docs.getState().sources.find((s) => s.guid === docGuid[subject])?.location
    check('14 Save keeps the location', !!saved, saved ? saved.kind + ': ' + saved.name : 'the document has no location')
    const pinRow = [...document.querySelectorAll('[role="treeitem"]')].find((e) => text(e).includes(subjectName))
    const pin = pinRow?.querySelector('[title^="Location:"]')
    check('14 a pin shows beside the document\'s name', !!pin, pin?.getAttribute('title'))
    await shot('geo14-pin')

    // The same map in Magnolia Dark: the step asks for both themes, and
    // the style is chosen when the map is made (map-style.ts, mapTheme),
    // so the dialog is opened again under the other one.
    document.documentElement.setAttribute('data-theme', 'magnolia-dark')
    await sleep(800)
    editLocation.getState().open(docGuid[subject])
    await sleep(1500)
    const darkMap = await mapIn(dialog())
    const darkLayer = darkMap ? JSON.stringify(darkMap.getStyle().layers[0]) : ''
    check('14 the map draws dark in Magnolia Dark', !!darkMap && !!lightLayer && darkLayer !== lightLayer,
      darkMap ? 'its ground layer is ' + darkLayer.slice(0, 70) + ' where the light one was ' + lightLayer.slice(0, 70) : 'no map drew in the dark theme')
    await shot('geo14-dark')
    const cancel = byText('Cancel')
    if (cancel) press(cancel)
    document.documentElement.setAttribute('data-theme', '')
    await sleep(1000)

    // ══ 15. The Location box ════════════════════════════════════════
    const tabId = tabIds.makeAnalysisTabId('codes-in-documents', 'geo-15')
    tabs.getState().add(tabId, { toolType: 'codes-in-documents', title: 'Codes in Documents', config: {}, poppedOut: false })
    docs.getState().openToolTab(tabId)
    await sleep(2800)

    // Open "From these documents", which starts folded.
    const header = [...document.querySelectorAll('span, div')].find((e) => onScreen(e) && text(e) === 'From these documents')
    check('15 From these documents is there to open', !!header)
    if (header) press(header)
    await sleep(1500)
    const adders = [...document.querySelectorAll('button')].filter(onScreen).map(text).filter((s) => s.startsWith('+'))
    await log('PROBE document selector :: ' + adders.join(' | '))
    const addLocation = [...document.querySelectorAll('button')].filter(onScreen).find((b) => /^\+\s*Location$/.test(text(b)))
    check('15 the selector offers a Location box', !!addLocation, adders.join(' | '))
    if (addLocation) {
      press(addLocation)
      await sleep(1200)
    }

    // Search Queensland inside the box and choose it.
    const boxSearch = [...document.querySelectorAll('input[type="search"]')].filter(onScreen).pop()
    check('15 the box has a place search', !!boxSearch)
    if (boxSearch) {
      typeInto(boxSearch, 'Queensland')
      enter(boxSearch)
      const list = await until(() => {
        const boxes = [...document.querySelectorAll('[role="listbox"]')].filter(onScreen)
        const box = boxes[boxes.length - 1]
        return box && box.querySelectorAll('[role="option"]').length ? box : null
      }, 25000)
      const options = list ? [...list.querySelectorAll('[role="option"]')] : []
      await log('PROBE places found :: ' + options.map(text).join(' | '))
      const qld = options.find((o) => text(o).startsWith('Queensland')) || options[0]
      check('15 the search finds Queensland', !!qld, options.length + ' results')
      if (qld) {
        press(qld)
        await sleep(3000)
      }
    }
    const boxMap = await mapIn(document, 20000)
    check('15 a map of the place shows in the box', !!boxMap, boxMap ? JSON.stringify(where(boxMap)) : 'no map in the box')
    const recentre = byText('Re-centre', 'button')
    if (recentre) { press(recentre); await sleep(800) }
    await shot('geo15-inside')

    // Within a distance of: the band outside its edge, shaded.
    const mode = [...document.querySelectorAll('select')].filter(onScreen).find((s) => [...s.options].some((o) => text(o) === 'Within a distance of'))
    check('15 the box offers Within a distance of', !!mode, mode ? [...mode.options].map(text).join(' | ') : 'no mode menu')
    if (mode) {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
      setter.call(mode, 'within')
      mode.dispatchEvent(new Event('change', { bubbles: true }))
      await sleep(3000)
    }
    const bandMap = await mapIn(document, 20000)
    const band = bandMap ? await drawn(bandMap, 'circle-fill') : []
    check('15 the distance band is drawn', band.length > 0,
      band.length ? band.length + ' shape(s) shaded outside the place, ' + band[0].geometry.type : 'nothing drawn in circle-fill')
    await shot('geo15-within')

    await log('INFO the network-off half of item 15 is for a person: no script can unplug it')

    // ══ 16. The Results Map ═════════════════════════════════════════
    // Three documents with a location, two of them in the same city, and
    // the rest with none, so the window has something to count both ways.
    docs.getState().setSourceLocation(docGuid[subject], null)
    await log("INFO item 14's point is taken off again, so the map holds just the places this step asks for")
    const at = (placeName) => ({ kind: 'point', name: PLACES[placeName].name, lat: PLACES[placeName].lat, lon: PLACES[placeName].lon })
    docs.getState().setSourceLocation(docGuid.Brisbane, at('Brisbane'))
    docs.getState().setSourceLocation(secondGuid, at('Brisbane'))
    docs.getState().setSourceLocation(docGuid.Townsville, at('Townsville'))
    await sleep(800)

    queries.getState().setComplexQuery({
      documentFilter: {},
      codeCondition: { type: 'or', conditions: [
        { type: 'code', codeGuid: code['Backs Queensland'] },
        { type: 'code', codeGuid: code['Backs New South Wales'] }
      ] }
    })
    const hits = await until(() => queries.getState().results?.length || null, 20000)
    check('16 the query finds results to map', !!hits, hits + ' results across the documents')

    const showMap = byText('Show Map', 'button')
    check('16 Query Results offers Show Map', !!showMap)
    if (showMap) press(showMap)
    await sleep(4000)

    /** Ask the Results Map window about itself. `automation_eval` hands
     *  nothing back, so the script it runs there reports through the same
     *  log as everything here: its CHECK lines are the answers. */
    const askTheMap = async (body) => {
      const script = String.raw`(async () => {
        const L = (m) => window.__TAURI_INTERNALS__.invoke('automation_log', { message: String(m) })
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
        const until = async (test, ms) => { const s = Date.now(); while (Date.now() - s < ms) { const v = test(); if (v) return v; await sleep(200) } return null }
        const mapOf = () => { const b = [...document.querySelectorAll('div')].find((d) => d.map && d.map.getCenter); return b ? b.map : null }
        const dots = (map) => map.queryRenderedFeatures({ layers: ['places'] })
        const counts = (t) => (t.match(/\d+ results? with a location[^]*?without a location/) || [''])[0].replace(/\s+/g, ' ')
        try {
      ` + body + `
        } catch (e) { L('CHECK FAIL 16 the map window threw — ' + ((e && e.message) || e)) }
      })()`
      try {
        await call('automation_eval', { label: 'results-map', script })
        return true
      } catch (e) {
        await check('16 the Results Map window opens', false, String(e))
        return false
      }
    }

    // What it says, and what it draws.
    const opened = await askTheMap(String.raw`
      const said = counts(document.body.innerText)
      L('CHECK ' + (said ? 'ok   ' : 'FAIL ') + '16 the window says how many results have a location — ' + (said || 'it says neither'))
      const map = await until(mapOf, 30000)
      if (!map) { L('CHECK FAIL 16 the map draws in the window — nothing drew in 30 s'); return }
      await until(() => map.isStyleLoaded(), 30000)
      await until(() => dots(map).length || null, 20000)
      const d = dots(map)
      const held = d.map((f) => f.properties.count || f.properties.point_count || 1)
      const shared = held.filter((c) => c > 1)
      L('CHECK ' + (d.length ? 'ok   ' : 'FAIL ') + '16 a dot for each place — ' + d.length + ' dots, holding ' + held.join(' and ') + ' document(s)')
      L('CHECK ' + (shared.length ? 'ok   ' : 'FAIL ') + '16 the city with two documents is counted — ' + (shared.length ? 'a dot of ' + shared[0] : 'no dot holds more than one'))
      window.__first = counts(document.body.innerText)
    `)
    if (opened) await sleep(10000)

    // The window, made larger than the main one so the capture takes it
    // (capture.ps1 takes the largest window the app has).
    await call('automation_set_size', { width: 1000, height: 700 })
    await askTheMap(String.raw`window.__TAURI_INTERNALS__.invoke('automation_set_size', { width: 1300, height: 850 })`)
    await sleep(3000)
    await shot('geo16-map', 2500)
    await call('automation_set_size', { width: 1500, height: 950 })
    await sleep(1500)

    // Zoom out until they merge, then click the merged dot.
    await askTheMap(String.raw`
      const map = mapOf()
      if (!map) { L('CHECK FAIL 16 zooming out — no map'); return }
      map.setZoom(1)
      await sleep(3500)
      const before = dots(map)
      const merged = before.find((f) => f.properties.cluster || (f.properties.point_count || 0) > 1)
      L('CHECK ' + (merged ? 'ok   ' : 'FAIL ') + '16 zoomed out, the dots merge — ' + before.length + ' dot(s) at zoom 1')
      if (!merged) return
      const p = map.project(merged.geometry.coordinates)
      const c = map.getCanvasContainer()
      const r = c.getBoundingClientRect()
      for (const type of ['mousedown', 'mouseup', 'click']) {
        c.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: Math.round(r.left + p.x), clientY: Math.round(r.top + p.y) }))
      }
      await sleep(4500)
      const zoom = map.getZoom()
      const after = dots(map)
      L('CHECK ' + (zoom > 1.5 && after.length >= before.length ? 'ok   ' : 'FAIL ') + '16 clicking the merged dot zooms in and they part — zoom 1 → ' + zoom.toFixed(2) + ', ' + before.length + ' dot(s) → ' + after.length)
    `)
    await sleep(14000)

    // Another query: the map follows it.
    queries.getState().setComplexQuery({ documentFilter: {}, codeCondition: { type: 'code', codeGuid: code['Home advantage'] } })
    const hits2 = await until(() => queries.getState().results?.length || null, 20000)
    await log('INFO the second query finds ' + hits2 + ' results')
    await sleep(3500)
    await askTheMap(String.raw`
      const now = counts(document.body.innerText)
      const was = window.__first || ''
      L('CHECK ' + (now && now !== was ? 'ok   ' : 'FAIL ') + '16 the map follows the next query — "' + was + '" → "' + now + '"')
    `)
    await sleep(6000)

    await log('INFO still for a person in item 16: the windows coming forward with a flashing header, popping Query Results in and out, and a report with Include Map')

  } catch (e) {
    await log('ERROR geo threw: ' + String((e && e.message) || e) + (e && e.stack ? ' at ' + e.stack : ''))
  }
  await log('DONE')
  await call('automation_quit')
})()
