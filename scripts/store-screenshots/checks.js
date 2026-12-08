// Manual tests 1, 3, 4, 5 and 8 (e2e/MANUAL-TESTS.md), driven through the
// automation hook on Windows. Each reports CHECK ok / CHECK FAIL, and the
// views worth seeing are captured for a human to look at afterwards.
//
// Item 2 (native text undo) isn't here: it rides on the webview's own undo
// stack, which only real typing fills.
//
// Aimed with what probe-dom.js found: code rows are
// div[role="treeitem"][tabindex="0"], and a document's text lives in
// .text-document. Ctrl+C only picks up something inside [draggable="true"]
// (utils/keyboard-access.ts), and Ctrl+<n> only codes when a code has that
// hotkey (code.hotkey, TextDocumentPane).

;(async () => {
  const call = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args)
  const log = (m) => call('automation_log', { message: String(m) })
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const check = (label, ok, detail) => log('CHECK ' + (ok ? 'ok   ' : 'FAIL ') + label + (detail ? ' — ' + detail : ''))
  const until = async (test, ms = 10000, step = 120) => {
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
  const visible = (el) => !!el && el.offsetParent !== null
  const pressMouse = (el) => {
    for (const type of ['mousedown', 'mouseup']) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }))
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  }
  const key = (target, init) => {
    const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
    ;(target ?? document.activeElement ?? document.body).dispatchEvent(e)
    return e
  }
  const shot = async (name) => {
    await sleep(1200)
    await log('READY ' + name)
    const ok = await until(async () => {
      try {
        const r = await fetch('/store-ack-' + name + '.txt?t=' + Date.now(), { cache: 'no-store' })
        return r.ok && (await r.text()).trim() === 'captured'
      } catch {
        return false
      }
    }, 120000, 300)
    await log((ok ? 'SHOT ' : 'ERROR no ack for ') + name)
  }
  /** A code's row in the Codes pane, focused as clicking it would. */
  const codeRow = (name) => [...document.querySelectorAll('[role="treeitem"]')]
    .filter((r) => visible(r) && r.textContent.trim().startsWith(name))[0]
  const focusRow = async (name) => {
    const row = codeRow(name)
    if (!row) return null
    pressMouse(row)
    row.focus()
    await sleep(500)
    return row
  }

  try {
    await new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r)))
    const docs = (await mod('stores/document-store')).useDocumentStore
    const codeStore = (await mod('stores/code-store')).useCodeStore
    const project = (await mod('stores/project-store')).useProjectStore
    if (!(await until(() => project.getState().filePath, 30000))) throw new Error('the project never opened')
    await sleep(1200)
    await call('automation_set_size', { width: 1500, height: 900 })
    await sleep(600)

    const TEXT = 'Interviewer: How was the season?\nIt was the best year we have had in a decade, and the crowd carried us through the hard games.\nInterviewer: And next year?\nWe keep the same side together and we go again.'
    const docGuid = docs.getState().addSource('Interview - keyboard checks.txt', TEXT, 'text')
    const codeA = codeStore.getState().addCode('Season', '#4C9F70')
    const codeB = codeStore.getState().addCode('Crowd', '#3D7DCA')
    codeStore.getState().setCodeHotkey(codeA, 1)
    await sleep(1800)

    // ── Item 1: Undo and Redo, once per press ───────────────────────
    const before = codeStore.getState().codes.length
    const temp = codeStore.getState().addCode('Temporary', '#E5674B')
    await sleep(900)
    const added = codeStore.getState().codes.length
    check('a code was added to undo', added === before + 1, `${before} → ${added}`)
    await focusRow('Temporary')

    key(null, { key: 'z', code: 'KeyZ', ctrlKey: true })
    await sleep(1200)
    const afterUndo = codeStore.getState().codes
    check('Ctrl+Z removes the code, and only that', afterUndo.length === before && !afterUndo.some((c) => c.guid === temp),
      `${added} → ${afterUndo.length}, Season and Crowd still there: ${afterUndo.some((c) => c.guid === codeA) && afterUndo.some((c) => c.guid === codeB)}`)

    key(null, { key: 'Z', code: 'KeyZ', ctrlKey: true, shiftKey: true })
    await sleep(1200)
    const afterRedo = codeStore.getState().codes
    check('Ctrl+Shift+Z brings it back', afterRedo.length === added && afterRedo.some((c) => c.name === 'Temporary'),
      `${afterUndo.length} → ${afterRedo.length}`)
    key(null, { key: 'z', code: 'KeyZ', ctrlKey: true })
    await sleep(900)

    // ── Item 3: menus from the keyboard ─────────────────────────────
    const seasonRow = await focusRow('Season')
    check('the Codes pane gives a code row the keyboard', !!seasonRow && document.activeElement === seasonRow,
      seasonRow ? 'focus is ' + (document.activeElement.getAttribute('role') || document.activeElement.tagName) : 'no row')
    key(document.activeElement, { key: 'F10', code: 'F10', shiftKey: true })
    // A context menu is position:fixed, so offsetParent is null and the
    // `visible` helper can't be used on it: measure it instead.
    const onScreen = (el) => !!el && el.getBoundingClientRect().width > 0
    const menu = await until(() => [...document.querySelectorAll('.context-menu')].filter(onScreen)[0], 4000)
    check('Shift+F10 opens the code\'s menu', !!menu, menu ? menu.querySelectorAll('.context-menu-item').length + ' items' : 'no menu')
    if (menu) {
      await shot('item3-code-menu')
      const first = document.activeElement
      key(document.activeElement, { key: 'ArrowDown', code: 'ArrowDown' })
      await sleep(400)
      check('↓ moves through the menu', document.activeElement !== first && !!document.activeElement.closest('.context-menu'),
        (document.activeElement.textContent || '').trim().slice(0, 30))
      key(document.activeElement, { key: 'Escape', code: 'Escape' })
      await sleep(700)
      const gone = ![...document.querySelectorAll('.context-menu')].filter(onScreen).length
      check('Escape closes it and the code keeps the keyboard', gone && document.activeElement === seasonRow,
        gone ? 'focus back on ' + (document.activeElement.textContent || '').trim().slice(0, 20) : 'the menu stayed open')
    }

    // ── Item 4: dragging by copy and paste ──────────────────────────
    const crowdRow = await focusRow('Crowd')
    const draggable = crowdRow && crowdRow.closest('[draggable="true"]')
    check('a code row can be picked up', !!draggable, draggable ? 'it is draggable' : 'no draggable ancestor')
    key(document.activeElement, { key: 'c', code: 'KeyC', ctrlKey: true })
    await sleep(700)

    const tabIds = await mod('utils/tab-ids')
    const tabs = (await mod('stores/analysis-tabs-store')).useAnalysisTabsStore
    const tabId = tabIds.makeAnalysisTabId('code-cooccurrences', 'check-4')
    tabs.getState().add(tabId, { toolType: 'code-cooccurrences', title: 'Code Co-Occurrences', config: {}, poppedOut: false })
    docs.getState().openToolTab(tabId)
    await sleep(3000)
    const zone = [...document.querySelectorAll('div')]
      .filter((d) => visible(d) && /Drop codes here/i.test(d.textContent) && d.clientHeight < 120)
      .sort((a, b) => a.textContent.length - b.textContent.length)[0]
    let pasted = false
    if (zone) {
      zone.setAttribute('tabindex', '-1')
      zone.focus()
      await sleep(400)
      key(document.activeElement, { key: 'v', code: 'KeyV', ctrlKey: true })
      await sleep(2500)
      pasted = !!(await until(() => [...document.querySelectorAll('.panel-content, div')]
        .some((e) => visible(e) && /Rows: 1 code|Crowd/.test(e.textContent) && !e.closest('[role="tree"]')), 4000))
    }
    check('Ctrl+C then Ctrl+V adds the code to a tool', pasted,
      zone ? (pasted ? 'the code is in the tool' : 'nothing arrived') : 'no drop zone found')
    await shot('item4-paste-into-tool')

    // ── Item 5: coding from the keyboard, in a text document ────────
    docs.getState().openToolTab(docGuid)
    await sleep(3000)
    const pane = document.querySelector('.text-document')
    const phrase = 'the crowd carried us through the hard games'
    let node = null
    if (pane) {
      const walker = document.createTreeWalker(pane, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        if (walker.currentNode.textContent.includes(phrase)) { node = walker.currentNode; break }
      }
    }
    check('the document is on screen with its text', !!node, pane ? (node ? 'found the passage' : 'passage not in .text-document') : 'no .text-document')
    if (node) {
      const at = node.textContent.indexOf(phrase)
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + phrase.length)
      const sel = window.getSelection()
      sel.removeAllRanges()
      sel.addRange(range)
      document.dispatchEvent(new Event('selectionchange'))
      pane.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }))
      await sleep(1200)
      key(window, { key: '1', code: 'Digit1', ctrlKey: true })
      await sleep(2000)
      const source = docs.getState().sources.find((s) => s.guid === docGuid)
      const codings = source.selections.reduce((n, s) => n + s.codings.length, 0)
      check('select, then Ctrl+1, codes the passage', codings > 0,
        `${source.selections.length} selections, ${codings} codings` + (codings ? ' on "' + (source.selections[0].name || '').slice(0, 40) + '"' : ''))
    }
    await shot('item5-keyboard-coding')

    // ── Item 8: Help → Diagnostics names the system ─────────────────
    const info = await call('diagnostics_info', {})
    const os = (info && info.osVersion) || ''
    check('Diagnostics gives the system\'s own version string', /Microsoft Windows \[Version/i.test(os), os || 'nothing')
  } catch (e) {
    await log('ERROR spec threw: ' + String((e && e.message) || e) + (e && e.stack ? ' at ' + e.stack : ''))
  }
  await log('DONE')
  await call('automation_quit')
})()
