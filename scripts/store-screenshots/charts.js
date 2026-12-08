// Checks the SVG font fix where it was claimed but not seen: Code
// Frequencies and Code Orders. content.js is inlined ahead of this.
;(async () => {
  const call = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args)
  const log = (m) => call('automation_log', { message: String(m) })
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const mod = (path) => {
    const plain = location.origin + '/' + path + '.ts'
    const loaded = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.split('?')[0] === plain).pop()
    return import(loaded ?? plain)
  }
  const until = async (test, ms = 15000, step = 150) => {
    const start = Date.now()
    while (Date.now() - start < ms) { const v = await test(); if (v) return v; await sleep(step) }
    return null
  }
  const shot = async (name) => {
    await sleep(1200)
    await log('READY ' + name)
    const ok = await until(async () => {
      try {
        const r = await fetch('/store-ack-' + name + '.txt?t=' + Date.now(), { cache: 'no-store' })
        return r.ok && (await r.text()).trim() === 'captured'
      } catch { return false }
    }, 120000, 300)
    await log((ok ? 'SHOT ' : 'ERROR no ack for ') + name)
  }

  try {
    await new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r)))
    const docs = (await mod('stores/document-store')).useDocumentStore
    const codeStore = (await mod('stores/code-store')).useCodeStore
    const project = (await mod('stores/project-store')).useProjectStore
    const tabIds = await mod('utils/tab-ids')
    const tabs = (await mod('stores/analysis-tabs-store')).useAnalysisTabsStore
    await until(() => project.getState().filePath, 30000)
    await sleep(1200)
    await call('automation_set_size', { width: 1500, height: 900 })

    const code = {}
    for (const c of CODES) {
      code[c.name] = codeStore.getState().addCode(c.name, c.color)
      for (const child of c.children ?? []) code[child.name] = codeStore.getState().addCode(child.name, child.color, code[c.name])
    }
    for (const i of INTERVIEWS) {
      const guid = docs.getState().addSource(i.place + ' - ' + i.participant + '.txt', i.text, 'text')
      for (const [phrase, names] of i.codes) {
        const at = i.text.indexOf(phrase)
        if (at < 0) continue
        const sel = docs.getState().addSelection(guid, at, at + phrase.length, phrase)
        for (const n of names) if (code[n]) docs.getState().addCodingToSelection(guid, sel, code[n])
      }
    }
    await sleep(2500)

    for (const [toolType, title] of [['code-frequencies', 'Code Frequencies'], ['code-orders', 'Code Orders']]) {
      const tabId = tabIds.makeAnalysisTabId(toolType, 'font-check')
      // Both read codeGuids + docFilter from their saved config; with an
      // empty one they just ask for codes to be dragged in.
      const config = {
        codeGuids: [code['Backs Queensland'], code['Backs New South Wales'], code['Home advantage'], code['Squad depth'], code['Key players'], code['History and tradition']].filter(Boolean),
        docFilter: {},
        guid: 'font-check-' + toolType,
        name: title
      }
      tabs.getState().add(tabId, { toolType, title, config, poppedOut: false })
      docs.getState().openToolTab(tabId)
      await sleep(3500)
      const texts = [...document.querySelectorAll('svg text')].filter((t) => t.getBoundingClientRect().width > 0)
      await log(`INFO ${title}: ${texts.length} SVG text nodes, e.g. ` + texts.slice(0, 4).map((t) => JSON.stringify(t.textContent.trim().slice(0, 18))).join(', '))
      const styled = texts[0] && getComputedStyle(texts[0])
      if (styled) await log(`INFO ${title}: font-feature-settings = ${styled.fontFeatureSettings}, family = ${styled.fontFamily.slice(0, 40)}`)
      await shot('font-' + toolType)
      const close = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Close' && b.getBoundingClientRect().width > 0)
      if (close) { close.click(); await sleep(1500) }
    }
  } catch (e) {
    await log('ERROR ' + ((e && e.message) || e))
  }
  await log('DONE')
  await call('automation_quit')
})()
