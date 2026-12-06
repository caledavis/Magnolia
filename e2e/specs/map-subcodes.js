// Codes dropped on a relationship map with some of their subcodes: the map
// asks "Connect subcodes to Money?" (Yes, blue / No); Yes connects each subcode to
// its parent and lays them out as a tree, the parent on the left and its
// subcodes in a column to its right. A code with no relative goes below,
// unconnected, and No changes nothing.

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const maps = (await t.module('stores/relationship-map-store')).useRelationshipMapStore
  const codeStore = (await t.module('stores/code-store')).useCodeStore
  const tabIds = await t.module('utils/tab-ids')
  const byName = (n) => {
    const walk = (list) => { for (const c of list) { if (c.name === n) return c; const f = walk(c.children); if (f) return f } }
    return walk(codeStore.getState().codes)
  }
  const item = (n) => { const c = byName(n); return { kind: 'code', entityGuid: c.guid, label: c.name, codeColor: c.color } }

  const dialog = () => [...document.querySelectorAll('[role="alertdialog"]')].find(t.visible)
  const ask = async () => {
    const d = await t.until(dialog, 3000)
    return d ? { title: d.querySelector('h2').textContent, buttons: [...d.querySelectorAll('.modal-actions button')] } : null
  }

  let lastCanvas = null
  const drop = async (guid, names) => {
    // The new map's canvas, once its tab has replaced the last one.
    const canvas = await t.until(() => [...document.querySelectorAll('[data-drop-zone][aria-label="Map"]')].find((c) => c !== lastCanvas && t.visible(c)), 8000)
    lastCanvas = canvas
    const r = canvas.getBoundingClientRect()
    const dt = new DataTransfer()
    dt.setData('application/json', JSON.stringify({ kind: 'multi', items: names.map(item) }))
    canvas.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true, clientX: r.left + 300, clientY: r.top + 200 }))
    return t.until(() => maps.getState().maps[guid].elements.length === names.length, 3000)
  }

  {
    const guid = maps.getState().createNewMap()
    docs.getState().openToolTab(tabIds.makeMapTabId(guid))
    await drop(guid, ['Wellbeing', 'Money', 'Rent', 'Debt'])
    const q = await ask()
    t.check('it asks "Connect subcodes to Money?" with Yes (blue, focused) and No', q?.title === 'Connect subcodes to Money?' && q.buttons.map((b) => b.textContent).join() === 'Yes,No' && !q.buttons[0].classList.contains('secondary') && document.activeElement === q.buttons[0], JSON.stringify(q && [q.title, q.buttons.map((b) => b.textContent)]))
    q?.buttons[0].click()
    const connected = await t.until(() => maps.getState().maps[guid].connections.length === 2, 3000)
    const m = maps.getState().maps[guid]
    const el = (n) => m.elements.find((e) => e.label === n)
    const [money, debt, rent, wellbeing] = ['Money', 'Debt', 'Rent', 'Wellbeing'].map(el)
    t.check('Yes connects Money to Debt and to Rent', !!connected && m.connections.every((c) => c.fromId === money.id) && new Set(m.connections.map((c) => c.toId)).size === 2 && m.connections.some((c) => c.toId === debt.id) && m.connections.some((c) => c.toId === rent.id), JSON.stringify(m.connections))
    t.check('the subcodes are in a column to the right of Money', debt.x === rent.x && debt.x > money.x + money.width && debt.y < rent.y, JSON.stringify({ money, debt, rent }))
    t.check('in codebook order, with Money centred beside them', Math.abs((money.y + money.height / 2) - ((debt.y + rent.y + rent.height) / 2)) < 1, JSON.stringify({ money, debt, rent }))
    t.check('Wellbeing, unrelated, goes below Money, unconnected', wellbeing.x === money.x && wellbeing.y > rent.y + rent.height && !m.connections.some((c) => c.fromId === wellbeing.id || c.toId === wellbeing.id), JSON.stringify(wellbeing))

    // No leaves the dropped codes as they fell, unconnected.
    const guid2 = maps.getState().createNewMap()
    docs.getState().openToolTab(tabIds.makeMapTabId(guid2))
    await drop(guid2, ['Money', 'Debt'])
    const q2 = await ask()
    q2?.buttons[1].click()
    await t.sleep(300)
    const m2 = maps.getState().maps[guid2]
    t.check('No closes it and connects nothing', !!q2 && !dialog() && m2.connections.length === 0 && m2.elements[1].x - m2.elements[0].x === 18, JSON.stringify(m2.elements.map((e) => [e.x, e.y])))

    // Unrelated codes: no question.
    const guid3 = maps.getState().createNewMap()
    docs.getState().openToolTab(tabIds.makeMapTabId(guid3))
    await drop(guid3, ['Debt', 'Rent', 'Wellbeing'])
    await t.sleep(300)
    t.check('codes without a parent among them: no question', !dialog())

    // Two families: a general question.
    const guid4 = maps.getState().createNewMap()
    docs.getState().openToolTab(tabIds.makeMapTabId(guid4))
    const families = codeStore.getState().codes.filter((c) => c.children.length)
    if (families.length >= 2) {
      await drop(guid4, [families[0], families[0].children[0], families[1], families[1].children[0]].map((c) => c.name))
      const q4 = await ask()
      t.check('two families: "Connect parent codes to subcodes?"', q4?.title === 'Connect parent codes to subcodes?', q4?.title)
      q4?.buttons[0].click()
      t.check('and Yes connects both', !!(await t.until(() => maps.getState().maps[guid4].connections.length === 2, 3000)))
    }
  }
}
