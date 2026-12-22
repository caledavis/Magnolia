// "Sort" in the right-click menu of a parent code, or of a folder: orders
// only what's directly inside it, until the pane's own button is used.

async function spec(t) {
  const codes = (await t.module('stores/code-store')).useCodeStore
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const panel = document.querySelector('[data-spotlight="code-browser"]')
  const codeRows = () => [...panel.querySelectorAll('[role="treeitem"]')]
  const nameOf = (row) => row.querySelector('.color-pip').parentElement.nextElementSibling.textContent
  const shown = () => codeRows().map(nameOf).join()
  const codeRow = (n) => codeRows().find((r) => nameOf(r) === n)
  const main = () => document.querySelector('.context-menu:not([data-submenu])')
  const sub = () => document.querySelector('.context-menu[data-submenu]')
  const items = () => [...(main()?.querySelectorAll('.context-menu-item') ?? [])]
  const subItems = () => [...(sub()?.querySelectorAll('.context-menu-item') ?? [])]
  const hover = (el) => { for (const type of ['mouseover', 'mouseenter']) el.dispatchEvent(new MouseEvent(type, { bubbles: type === 'mouseover', relatedTarget: document.body })) }
  const rightClick = async (row) => {
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 200, clientY: 200 }))
    await t.until(() => items().length > 0, 3000)
    return items().find((i) => i.textContent === 'Sort')
  }
  const closeMenu = async () => { t.press(document.body); await t.until(() => items().length === 0, 3000) }
  const pick = async (label, from = subItems) => {
    const item = await t.until(() => from().find((i) => i.textContent === label), 3000)
    if (!item) return t.check(`the menu has ${label}`, false)
    t.press(item)
    await t.sleep(200)
  }
  const orders = () => subItems().map((i) => i.textContent + (i.getAttribute('aria-checked') === 'true' ? '*' : '')).join()

  // Codes
  const saved = () => JSON.stringify(codes.getState().codes)
  const original = saved()
  t.check('a code without subcodes has no Sort', !(await rightClick(codeRow('Wellbeing'))))
  await closeMenu()
  const sortItem = await rightClick(codeRow('Money'))
  await t.sleep(100)
  hover(sortItem)
  await t.until(() => subItems().length === 4, 3000)
  t.check('pointing at Sort opens a submenu beside the menu, which stays', !!main() && !!sub() && Math.abs(sub().getBoundingClientRect().left - sortItem.getBoundingClientRect().right) < 1, JSON.stringify(sub()?.getBoundingClientRect()))
  t.check('level with it', Math.abs(subItems()[0].getBoundingClientRect().top - sortItem.getBoundingClientRect().top) < 1)
  // The pointer, moved in steps from one point to another.
  const move = async (from, to, steps = 8) => {
    let last = null
    for (let i = 0; i <= steps; i++) {
      const at = { clientX: from[0] + ((to[0] - from[0]) * i) / steps, clientY: from[1] + ((to[1] - from[1]) * i) / steps }
      const el = document.elementFromPoint(at.clientX, at.clientY)
      if (el !== last) el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: last, ...at }))
      el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, ...at }))
      last = el
      await t.sleep(10)
    }
  }
  const marked = (el) => el.matches('[data-submenu-open], :focus')
  const next = items()[items().indexOf(sortItem) + 1]
  const [r, n] = [sortItem.getBoundingClientRect(), next.getBoundingClientRect()]
  const lower = subItems()[3].getBoundingClientRect()
  await move([r.right - 60, r.top + r.height / 2], [lower.left + 20, lower.top + 5], 12)
  await t.sleep(400)
  t.check('crossing the next item on the way to it keeps it open', !!sub())
  await move([r.left + 40, r.top + r.height / 2], [r.left + 40, n.top + 5])
  await t.sleep(30)
  t.check('moving down to the next item closes it at once, and only it', !sub() && !!main())
  t.check('and unmarks Sort', !marked(sortItem) && document.activeElement === next, sortItem.outerHTML.slice(0, 200))
  hover(sortItem)
  await t.until(() => subItems().length === 4, 3000)
  t.check('it offers the pane\'s orders, the current one ticked', orders() === 'Manual Order*,Alphabetical,Reverse Alphabetical,Code Frequency', orders())
  await pick('Reverse Alphabetical')
  t.check('only its subcodes are sorted', shown() === 'Money,Rent,Debt,Wellbeing,Belonging', shown())
  t.press(await rightClick(codeRow('Money')))
  await t.until(() => subItems().length === 4, 3000)
  t.check('its order is ticked next time', orders().includes('Reverse Alphabetical*') && !orders().includes('Manual Order*'), orders())
  await closeMenu()
  t.check('the project is unchanged', saved() === original)
  t.press(panel.querySelector('.panel-header-sort'))
  await pick('Alphabetical', items)
  t.check('the pane\'s button applies to everything again', shown() === 'Belonging,Money,Debt,Rent,Wellbeing', shown())
  t.press(panel.querySelector('.panel-header-sort'))
  await pick('Manual Order', items)
  t.check('Manual Order brings the project\'s order back', shown() === 'Money,Debt,Rent,Wellbeing,Belonging', shown())

  // By keyboard, in both directions: the arrow pointing at the submenu opens
  // it, the other closes it, and Escape goes back a menu at a time.
  const key = (k) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
  const inSub = () => t.until(() => subItems()[0] && document.activeElement === subItems()[0], 3000)
  for (const dir of ['ltr', 'rtl']) {
    document.documentElement.dir = dir
    const [into, out] = dir === 'ltr' ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight']
    const row = codeRow('Money')
    row.focus()
    const item = await rightClick(row)
    await t.sleep(100)
    item.focus()
    key(into)
    t.check(`${dir}: ${into} opens it, on its first item`, !!(await inSub()))
    const [s, m] = [sub().getBoundingClientRect(), main().getBoundingClientRect()]
    t.check(`${dir}: it's on the ${dir === 'ltr' ? 'right' : 'left'}`, dir === 'ltr' ? s.left >= m.right - 2 : s.right <= m.left + 2, `${s.left}-${s.right} beside ${m.left}-${m.right}`)
    key(out)
    await t.until(() => !sub(), 3000)
    t.check(`${dir}: ${out} goes back to Sort`, !sub() && document.activeElement === item)
    key('Enter')
    t.check(`${dir}: Enter opens it too`, !!(await inSub()))
    key('Escape')
    await t.until(() => !sub(), 3000)
    t.check(`${dir}: Escape closes the submenu alone`, !sub() && !!main() && document.activeElement === item)
    key('Escape')
    await t.until(() => !main(), 3000)
    t.check(`${dir}: and again, the menu, back on the code`, !main() && document.activeElement === codeRow('Money'))
  }
  // The pane's own menu lines up with its button's starting edge.
  const button = panel.querySelector('.panel-header-sort')
  t.press(button)
  await t.until(main, 3000)
  const [b, m] = [button.getBoundingClientRect(), main().getBoundingClientRect()]
  t.check('rtl: the button\'s menu ends at its right edge', Math.abs(m.right - b.right) < 1 || m.left <= 5, `${m.left}-${m.right}, button ${b.left}-${b.right}`)
  t.press(button)
  document.documentElement.dir = 'ltr'

  // Folders
  const folder = docs.getState().folders.find((f) => docs.getState().sources.some((s) => docs.getState().sourceFolder[s.guid] === f.guid))
  const folderRow = (guid) => document.querySelector(`[data-folder-guid="${guid}"]`)
  const name = (guid) => docs.getState().sources.find((s) => s.guid === guid).name
  const listed = (inside) => [...document.querySelectorAll('[data-document-guid]')].map((r) => r.dataset.documentGuid)
    .filter((g) => (docs.getState().sourceFolder[g] === folder.guid) === inside).map(name)
  const outside = listed(false).join()
  const inside = listed(true)
  t.press(await rightClick(folderRow(folder.guid)))
  await t.until(() => subItems().length === 3, 3000)
  t.check('a folder offers three orders', orders() === 'Manual Order*,Alphabetical,Reverse Alphabetical', orders())
  await pick('Reverse Alphabetical')
  t.check('only the folder\'s documents are sorted', inside.length > 1 && listed(true).join() === [...inside].sort((a, b) => b.localeCompare(a)).join() && listed(false).join() === outside, `${listed(true)} | ${listed(false)}`)

  const empty = docs.getState().addFolder('Empty')
  const notebook = docs.getState().addFolder('Diary', null, 'notebook')
  docs.getState().addNote(notebook)
  await t.until(() => folderRow(notebook), 3000)
  t.check('an empty folder has no Sort', !(await rightClick(folderRow(empty))))
  await closeMenu()
  t.check('nor does a notebook', !(await rightClick(folderRow(notebook))))
  await closeMenu()
}
