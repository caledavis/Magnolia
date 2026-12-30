// Query in a code's right-click menu: this code, or it and its subcodes, in
// the active document or all, grouped in one submenu beside Sort's.

async function spec(t) {
  const codes = (await t.module('stores/code-store')).useCodeStore
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const queries = (await t.module('stores/query-store')).useQueryStore
  const panel = document.querySelector('[data-spotlight="code-browser"]')
  const nameOf = (row) => row.querySelector('.color-pip').parentElement.nextElementSibling.textContent
  const row = (n) => [...panel.querySelectorAll('[role="treeitem"]')].find((r) => nameOf(r) === n)
  const menu = (depth) => document.querySelector(depth ? '.context-menu[data-submenu]' : '.context-menu:not([data-submenu])')
  const items = (depth) => [...(menu(depth)?.querySelectorAll('.context-menu-item') ?? [])]
  const labels = (depth) => items(depth).map((i) => i.textContent).join()
  const item = (depth, label) => t.until(() => items(depth).find((i) => i.textContent === label), 3000)
  const guidOf = (n) => codes.getState().flatCodes().find((c) => c.name === n).guid
  const open = async (n) => {
    row(n).focus()
    row(n).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 200, clientY: 200 }))
    await t.until(() => items(0).length > 0, 3000)
    await t.sleep(100)
  }
  const closeAll = async () => { t.press(document.body); await t.until(() => !menu(0), 3000) }
  // The pointer, in steps, from one point to another.
  let last = null
  const move = async (from, to, steps = 10) => {
    for (let i = 0; i <= steps; i++) {
      const at = { clientX: from[0] + ((to[0] - from[0]) * i) / steps, clientY: from[1] + ((to[1] - from[1]) * i) / steps }
      const el = document.elementFromPoint(at.clientX, at.clientY)
      if (el !== last) {
        // React works out what's been entered from the mouseout.
        const from = last?.isConnected ? last : document.body
        from.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: el, ...at }))
        el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: from, ...at }))
      }
      el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, ...at }))
      last = el
      await t.sleep(10)
    }
  }
  const mid = (el, x = 0.3) => { const r = el.getBoundingClientRect(); return [r.left + r.width * x, r.top + r.height / 2] }
  const run = async (n, index) => {
    queries.getState().clearQuery()
    await open(n)
    t.press(await item(0, 'Query'))
    t.press(await t.until(() => items(1)[index], 3000))
    await t.until(() => queries.getState().isActive && !queries.getState().isLoading, 5000)
    const q = queries.getState()
    return { q: q.currentQuery, n: q.results.length }
  }

  // With the pointer
  await open('Money')
  t.check('the menu has Query instead of the two items', labels(0).includes('Sort,Query,Add Child Code') && !labels(0).includes('Show in'), labels(0))
  const [sort, query] = [await item(0, 'Sort'), await item(0, 'Query')]
  await move(mid(sort), mid(sort, 0.4))
  await t.until(() => menu(1), 3000)
  await move(mid(sort, 0.4), mid(query, 0.4))
  await t.until(() => labels(1).startsWith('Show in'), 3000)
  const pair = 'Show in Active Document,Show in All Documents'
  t.check('moving down from Sort swaps its submenu for Query\'s', labels(1) === `${pair},${pair}` && document.querySelectorAll('[data-submenu]').length === 1, labels(1))
  const groups = [...menu(1).querySelectorAll('[role="group"]')]
  t.check('in two groups, under headings', groups.map((g) => g.getAttribute('aria-label')).join() === 'This Code,This Code and Subcodes' && groups.every((g) => g.firstElementChild.textContent === g.getAttribute('aria-label') && g.querySelectorAll('.context-menu-item').length === 2))
  const lower = mid(items(1)[3])
  await move(mid(query, 0.8), lower, 12)
  await t.sleep(400)
  t.check('it stays open on the way to its last item', !!menu(1) && document.activeElement === items(1)[3])
  await move(mid(query, 0.4), mid(items(0).at(-1), 0.4))
  await t.sleep(300)
  t.check('going to a plain item of the menu closes it', !!menu(0) && !menu(1))
  await closeAll()

  // What each one runs
  const viewed = docs.getState().sources.find((s) => s.name.includes('Ana')).guid
  docs.getState().viewDocument(viewed)
  await t.sleep(300)
  const money = guidOf('Money')
  const own = await run('Money', 1)
  t.check('This Code, all documents', own.q.codeCondition.codeGuid === money && !own.q.codeCondition.includeSubcodes && !own.q.documentFilter.sourceGuids && own.n > 0, JSON.stringify(own))
  t.check('and the menus have closed', !document.querySelector('.context-menu'))
  const all = await run('Money', 3)
  t.check('with its subcodes, there are more', all.q.codeCondition.includeSubcodes === true && all.n > own.n, `${all.n} > ${own.n}`)
  const here = await run('Money', 2)
  t.check('in the active document, fewer', here.q.documentFilter.sourceGuids?.join() === viewed && here.q.codeCondition.includeSubcodes === true && here.n > 0 && here.n < all.n, `${here.n} < ${all.n}`)
  const leaf = await run('Wellbeing', 1)
  t.check('a code without subcodes goes straight to the documents', leaf.q.codeCondition.codeGuid === guidOf('Wellbeing') && leaf.n > 0 && !leaf.q.codeCondition.includeSubcodes)
  await open('Wellbeing')
  t.press(await item(0, 'Query'))
  await t.until(() => menu(1), 3000)
  t.check('with no headings', labels(1) === pair && !menu(1).querySelector('[role="group"]'))
  await closeAll()

  // By keyboard
  const key = (k) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
  const onFirst = (d) => t.until(() => items(d)[0] && document.activeElement === items(d)[0], 3000)
  queries.getState().clearQuery()
  await open('Money')
  ;(await item(0, 'Query')).focus()
  key('ArrowRight')
  t.check('→ goes into Query', !!(await onFirst(1)))
  for (let i = 0; i < 3; i++) key('ArrowDown')
  t.check('↓ goes through both groups, past the headings', document.activeElement === items(1)[3])
  key('ArrowLeft')
  await t.until(() => !menu(1), 3000)
  t.check('← goes back to Query', !menu(1) && document.activeElement?.textContent === 'Query')
  key('Enter')
  await onFirst(1)
  key('End')
  key('Enter')
  await t.until(() => queries.getState().isActive, 5000)
  t.check('Enter runs it', queries.getState().currentQuery?.codeCondition.includeSubcodes === true && !document.querySelector('.context-menu'))
}
