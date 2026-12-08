// Manual test 6: the Read-only / Locked pill sits in the toolbar's
// top-right beside the window's own buttons — not under or over them — at
// any window width.
//
// The pill follows project-store's newerFormat (App.tsx), so the state a
// project saved by a newer Magnolia produces is set directly here rather
// than stamping a file.
;(async () => {
  const call = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args)
  const log = (m) => call('automation_log', { message: String(m) })
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const check = (label, ok, detail) => log('CHECK ' + (ok ? 'ok   ' : 'FAIL ') + label + (detail ? ' — ' + detail : ''))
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
    await sleep(1000)
    await log('READY ' + name)
    const ok = await until(async () => {
      try {
        const r = await fetch('/store-ack-' + name + '.txt?t=' + Date.now(), { cache: 'no-store' })
        return r.ok && (await r.text()).trim() === 'captured'
      } catch { return false }
    }, 120000, 300)
    await log((ok ? 'SHOT ' : 'ERROR no ack for ') + name)
  }
  const rect = (el) => {
    const r = el.getBoundingClientRect()
    return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }
  }
  const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

  try {
    await new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r)))
    const docs = (await mod('stores/document-store')).useDocumentStore
    const project = (await mod('stores/project-store')).useProjectStore
    if (!(await until(() => project.getState().filePath, 30000))) throw new Error('the project never opened')
    await sleep(1200)
    docs.getState().addSource('Interview - one.txt', 'A short interview, so the window has something in it.', 'text')
    await sleep(800)

    project.getState().setNewerFormat('Magnolia 9.0.0')
    await sleep(1500)

    for (const width of [1100, 1400, 1700]) {
      await call('automation_set_size', { width, height: 820 })
      await sleep(1800)

      // The pill: the toolbar's Read-only / Locked badge.
      const pill = [...document.querySelectorAll('div, span')].find((e) => {
        const t = e.textContent.trim()
        return (t === 'Read-only' || t === 'Locked') && e.getBoundingClientRect().width > 0
      })
      // The window's own buttons live in the toolbar's top-right.
      const controls = document.querySelector('.window-controls') ||
        [...document.querySelectorAll('div')].filter((d) => {
          const r = d.getBoundingClientRect()
          return r.top < 60 && r.right > window.innerWidth - 20 && r.width > 60 && r.width < 220 && d.querySelectorAll('button').length >= 3
        })[0]

      if (!pill) {
        check(`the pill shows at ${width}px`, false, 'no Read-only pill in the toolbar')
        continue
      }
      const p = rect(pill)
      if (!controls) {
        check(`the pill is placed at ${width}px`, false, 'the window buttons were not found to compare with')
        await log(`INFO ${width}px pill at ${JSON.stringify(p)}`)
        continue
      }
      const c = rect(controls)
      const clear = !overlap(p, c)
      const sameBand = p.top < c.bottom && c.top < p.bottom
      const leftOfThem = p.right <= c.left + 2
      check(`${width}px: the pill sits beside the window buttons, clear of them`, clear && sameBand && leftOfThem,
        `pill ${JSON.stringify(p)} buttons ${JSON.stringify(c)}${clear ? '' : ' OVERLAP'}${sameBand ? '' : ' not in the same band'}${leftOfThem ? '' : ' not left of them'}`)
      await shot('item6-readonly-' + width)
    }
  } catch (e) {
    await log('ERROR ' + ((e && e.message) || e))
  }
  await log('DONE')
  await call('automation_quit')
})()
