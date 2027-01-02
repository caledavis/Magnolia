// Code Frequencies as a table (of numbers or, in Visual, boxes), a bar chart or a grid. In the charts, choose a
// document, and see its codes by their share of its coding or by how much of it they cover.

async function spec(t) {
  const docs = (await t.module('stores/document-store')).useDocumentStore
  const codes = (await t.module('stores/code-store')).useCodeStore
  const tags = (await t.module('stores/tag-store')).useTagStore
  const tabs = (await t.module('stores/analysis-tabs-store')).useAnalysisTabsStore
  const queries = (await t.module('stores/query-store')).useQueryStore
  const { emptyDocumentFilter } = await t.module('utils/document-graph')
  const tabIds = await t.module('utils/tab-ids')
  const names = ['Money', 'Debt', 'Rent', 'Wellbeing', 'Belonging']
  const guidOf = (n) => codes.getState().flatCodes().find((c) => c.name === n).guid
  const category = tags.getState().categories.find((c) => c.name === 'Student type').guid

  const open = async (id, config, savedAnalysisGuid) => {
    const tabId = tabIds.makeAnalysisTabId('code-frequencies', id)
    tabs.getState().add(tabId, { toolType: 'code-frequencies', title: 'Code Frequencies', config, savedAnalysisGuid, poppedOut: false })
    docs.getState().openToolTab(tabId)
    return t.until(() => [...document.querySelectorAll('.segmented')].filter(t.visible).pop(), 10000)
  }
  const parentOf = (n) => codes.getState().flatCodes().find((p) => p.children?.some((c) => c.name === n))?.name
  const button = (label) => [...document.querySelectorAll('.segmented button')].filter(t.visible).find((b) => b.textContent === label)
  const listed = () => [...document.querySelectorAll('.frequency-chart-option')].filter(t.visible)
  // The table's columns: the list without All, which is first.
  const options = () => listed().slice(1)
  const blocks = () => [...document.querySelectorAll('.frequency-chart-item')].filter((g) => g.getBoundingClientRect().width > 0)
  // The table's percentages for a column, by code.
  const table = () => [...document.querySelectorAll('table')].filter(t.visible).pop()
  let rows = []
  const percents = (j) => rows.map((r) => r[j]).filter((v) => v > 0)
  // Reads the table, as percentages of the documents, and goes back to the
  // view that was open, and to what its 100% was.
  const readTable = async () => {
    const back = ['Table', 'Visual', 'Bar Chart', 'Grid'].find((v) => button(v).getAttribute('aria-checked') === 'true')
    t.press(button('Table'))
    await t.until(table, 3000)
    const of = ['Codings', 'Document Length'].find((v) => button(v).getAttribute('aria-checked') === 'true')
    t.press(button('Document Length'))
    await t.sleep(150)
    rows = [...table().querySelectorAll('tbody tr')].map((r) => [...r.children].slice(1).filter((c) => !c.hasAttribute('aria-hidden')).map((c) => parseFloat(c.textContent)))
    t.press(button(of))
    t.press(button(back))
    await t.sleep(150)
  }
  const sharesOf = (values) => { const sum = values.reduce((a, b) => a + b, 0); return values.map((v) => (v / sum) * 100) }
  const shown = () => blocks().map((g) => parseFloat(g.getAttribute('aria-label').match(/: ([\d.]+)%/)[1]))
  const down = (a, b) => b - a
  // (Both are of rounded percentages.)
  const same = (a, b) => a.length === b.length && [...b].sort(down).every((v, i) => Math.abs(v - [...a].sort(down)[i]) < 0.6)
  const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))

  await open('grid', { codeGuids: names.map(guidOf), docFilter: emptyDocumentFilter() })
  const has = (label) => !!button(label)
  await t.until(() => listed().length > 0, 5000)
  t.check('it starts with the bar chart', button('Bar Chart')?.getAttribute('aria-checked') === 'true' && !table() && blocks().length > 0 && button('Codings')?.getAttribute('aria-checked') === 'true')
  t.press(button('Table'))
  await t.until(table, 5000)
  t.check('Table shows the table, alone', !!table() && listed().length === 0)
  const columnCount = table().querySelectorAll('thead tr:last-child th').length - 1
  // The table indents subcodes, as the other tools' do.
  const indents = [...table().querySelectorAll('tbody tr')].map((r) => parseFloat(getComputedStyle(r.children[0]).paddingLeft))
  const inTable = names.map((n) => { let d = 0; for (let p = parentOf(n); p; p = parentOf(p)) if (names.includes(p)) d++; return 6 + d * 14 })
  t.check('the table indents subcodes', indents.slice(0, names.length).join() === inTable.join() && new Set(inTable).size > 1, `${indents} | ${inTable}`)
  const cut = [...table().querySelectorAll('tbody tr')].filter((r) => r.children[0].scrollWidth > r.children[0].clientWidth + 1).map((r) => r.children[0].textContent)
  t.check('with room for the button that removes each', cut.length === 0, cut.join())
  await readTable()
  // As shares of the codings, each column that has any adds up to 100%.
  const cells = [...table().querySelectorAll('tbody tr')].map((r) => [...r.children].slice(1).filter((c) => !c.hasAttribute('aria-hidden')).map((c) => parseFloat(c.textContent)))
  const uneven = rows[0].map((_, j) => j).filter((j) => !same(cells.map((r) => r[j]).filter((v) => v > 0), sharesOf(percents(j))))
  t.check('the table shows each code\'s share of the codings', uneven.length === 0 && cells.flat().some((v) => v > 0) && cells.flat().join() !== rows.flat().join(), `columns ${uneven}`)
  t.press(button('Document Length'))
  await t.sleep(150)
  // Visual: the same table, each percentage a box sized by it.
  const height = table().offsetHeight
  t.press(button('Visual'))
  await t.sleep(150)
  const drawn = [...table().querySelectorAll('tbody tr')].flatMap((r, i) => [...r.querySelectorAll('[role="img"]')].map((b, j) => ({ value: rows[i][j], said: parseFloat(b.title), size: b.offsetWidth })))
  const [low, high] = [drawn.filter((d) => d.value > 0), Math.max(...drawn.map((d) => d.value))]
  t.check('Visual draws the table as boxes sized by its percentages', drawn.length > 10 && drawn.every((d) => d.said === d.value) && low.every((d) => Math.abs(d.size - (5 + (d.value / high) * 15)) <= 1) && has('Codings'), JSON.stringify(drawn.slice(0, 6)))
  t.check('and its rows stay where they were', table().offsetHeight === height, `${height} to ${table().offsetHeight}`)
  t.press(button('Codings'))
  t.press(button('Grid'))
  await t.until(() => options().length > 0, 5000)
  t.check('Grid takes the table\'s place, and lists its columns', !table() && has('Codings') && options().length === columnCount, `${options().length}`)
  t.check('All is first, and chosen', listed()[0].textContent === 'All' && listed()[0].getAttribute('aria-selected') === 'true', listed()[0].textContent)

  // As bars: the same shares, longest first, to scale; or of the document.
  const lengths = () => blocks().map((g) => g.querySelector('.mark').width.baseVal.value)
  const bars = () => [...document.querySelectorAll('.frequency-chart-scale')].filter((s) => s.getBoundingClientRect().width > 0).pop().previousElementSibling
  const toScale = () => { const [l, v] = [lengths(), shown()]; return l.length > 1 && l.every((x, i) => Math.abs(x / l[0] - v[i] / v[0]) < 0.02 && (i === 0 || x <= l[i - 1])) }
  const most = options().map((_, j) => percents(j).length).reduce((best, n, j, all) => (n > all[best] ? j : best), 0)
  t.press(options()[most])
  t.press(button('Bar Chart'))
  await t.sleep(150)
  t.check('bars are the shares, longest first and to scale', toScale() && same(shown(), sharesOf(percents(most))), `${shown()} | ${lengths().map(Math.round)}`)
  const spilling = blocks().flatMap((g) => [...g.querySelectorAll('text')]).filter((x) => { const [r, s] = [x.getBoundingClientRect(), x.closest('svg').getBoundingClientRect()]; return r.left < s.left - 1 || r.right > s.right + 1 })
  const every = bars().querySelectorAll('g[aria-label]:not(.frequency-chart-remove)').length
  t.check('codes not used there are listed too', every === names.length && blocks().length < every, `${blocks().length} of ${every}`)
  t.check('their names and percentages fit', spilling.length === 0, spilling.map((x) => x.textContent).join())
  // The scale beneath: its last line is as far along as its percentage.
  const barScale = () => [...document.querySelectorAll('.frequency-chart-scale')].filter((s) => s.getBoundingClientRect().width > 0).pop()
  const onScale = () => { const x = [...barScale().querySelectorAll('line')].map((l) => l.x1.baseVal.value); const top = parseFloat([...barScale().querySelectorAll('text')].pop().textContent); return top >= shown()[0] - 0.05 && Math.abs(lengths()[0] / Math.abs(x[x.length - 1] - x[0]) - shown()[0] / top) < 0.01 }
  const codingScale = barScale()?.textContent
  t.check('the scale beneath fits the bars', !!codingScale && onScale(), codingScale)
  t.press(button('Document Length'))
  await t.sleep(150)
  t.check('with the document as 100%, they\'re the table\'s percentages', toScale() && same(shown(), percents(most)), `${shown()} | ${percents(most)}`)
  t.check('and the scale says so', onScale() && barScale().textContent !== codingScale, `${codingScale} | ${barScale().textContent}`)

  // Nested: each subcode beneath its parent, with the same percentage.
  const nest = [...document.querySelectorAll('label')].filter(t.visible).find((l) => l.textContent === 'Nest Subcodes')?.querySelector('input')
  const flat = shown()
  t.press(nest)
  nest.checked || nest.click()
  await t.sleep(150)
  const nested = [...bars().querySelectorAll('g[aria-label]:not(.frequency-chart-remove)')].map((g) => { const x = g.querySelector('text'); return { name: x.textContent, x: x.x.baseVal[0].value } })
  const first = Math.min(...nested.map((r) => r.x))
  const placed = nested.every((r, i) => { const p = parentOf(r.name); if (!p || !names.includes(p)) return r.x === first; const above = nested.slice(0, i).reverse().find((o) => o.x < r.x); return above?.name === p })
  t.check('Nest Subcodes puts them beneath their parents', placed && nested.some((r) => r.x > first) && same(shown(), flat), nested.map((r) => `${r.name}@${r.x}`).join())
  nest.checked && nest.click()
  await t.sleep(100)
  t.press(button('Codings'))
  t.press(button('Grid'))
  await t.sleep(150)
  t.check('the document chosen stays chosen', options()[most].getAttribute('aria-selected') === 'true')

  // A code can be removed from either chart, without opening its passages.
  const removers = () => [...document.querySelectorAll('.frequency-chart-remove')].filter((g) => g.getBoundingClientRect().width > 0)
  await open('remove', { codeGuids: names.map(guidOf), docFilter: emptyDocumentFilter(), view: 'bars' })
  await t.until(() => removers().length === names.length, 5000)
  t.check('every bar has a button to remove its code', removers().length === names.length, `${removers().length}`)
  const clear = removers().every((g) => { const [r, x] = [g.getBoundingClientRect(), g.previousElementSibling.querySelector('text').getBoundingClientRect()]; return r.right <= x.left + 1 && r.left >= g.closest('svg').getBoundingClientRect().left - 1 })
  t.check('to the left of its name', clear)
  queries.getState().clearQuery()
  const gone = []
  const removeOne = async (act) => {
    const button = removers()[0]
    gone.push(button.getAttribute('aria-label').replace(/^Remove /, ''))
    act(button)
    await t.sleep(200)
  }
  await removeOne((g) => g.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  t.check('which removes it', removers().length === names.length - 1 && !blocks().some((g) => g.getAttribute('aria-label').startsWith(`${gone[0]}: `)), gone[0])
  t.press(button('Grid'))
  await t.until(() => blocks().length > 0 && !table() && removers().length > 0, 5000)
  const before = blocks().length
  await removeOne((g) => key(g, 'Enter'))
  t.check('as do the Grid\'s, by keyboard too', blocks().length === before - 1 && !queries.getState().isActive, gone[1])
  t.press(button('Table'))
  await t.until(table, 5000)
  t.check('and they\'re gone from the table', table().querySelectorAll('tbody tr').length === names.length - 2, `${table().querySelectorAll('tbody tr').length}`)

  // One saved before there was a choice goes on showing what it did.
  const project = (await t.module('stores/project-store')).useProjectStore
  const old = { guid: 'cccccccc-1111-4111-8111-cccccccccccc', toolType: 'code-frequencies', name: 'Old', config: { codeGuids: names.map(guidOf), docFilter: emptyDocumentFilter() } }
  project.getState().setSavedAnalyses([...project.getState().savedAnalyses, old])
  await open('old', undefined, old.guid)
  await t.until(() => button('Table')?.getAttribute('aria-checked') === 'true', 5000)
  t.press(button('Bar Chart'))
  await t.until(() => options().length > 0, 5000)
  t.press(options()[most])
  await t.sleep(150)
  t.check('an analysis from an older version opens with the document as 100%', button('Document Length').getAttribute('aria-checked') === 'true' && same(shown(), percents(most)), `${shown()}`)
  docs.getState().openToolTab(tabIds.makeAnalysisTabId('code-frequencies', 'grid'))
  await t.until(() => button('Grid')?.getAttribute('aria-checked') === 'true', 5000)
  await t.sleep(150)

  // Every document: its codes and percentages are the table's, to scale.
  const wrong = []
  let best = 0
  for (let j = 0; j < options().length; j++) {
    t.press(options()[j])
    await t.sleep(60)
    const total = shown().reduce((a, b) => a + b, 0)
    if (!same(shown(), sharesOf(percents(j))) || (shown().length && Math.abs(total - 100) > 0.5)) wrong.push(`${options()[j].textContent}: ${shown()} not ${sharesOf(percents(j)).map((v) => v.toFixed(1))}`)
    if (percents(j).length > percents(best).length) best = j
  }
  t.check('each one\'s blocks are its codes\' shares, adding up to 100%', wrong.length === 0, wrong.slice(0, 3).join(' | '))
  t.press(options()[best])
  await t.sleep(100)
  const areas = blocks().map((g) => { const r = g.querySelector('rect'); return (r.width.baseVal.value + 3) * (r.height.baseVal.value + 3) })
  const values = shown()
  const scale = areas.reduce((a, b) => a + b, 0) / values.reduce((a, b) => a + b, 0)
  // (To the decimal the percentages are shown with.)
  const off = values.filter((v, i) => Math.abs(areas[i] / scale - v) > 0.2)
  t.check('sized in proportion', values.length > 1 && off.length === 0, `${values} | ${areas.map((a) => (a / scale).toFixed(1))}`)

  // Of the document, there's a block for what none of the codes cover.
  const notCoded = () => [...document.querySelectorAll('.frequency-chart-row [role="img"]')].filter((g) => g.getBoundingClientRect().width > 0)
  t.check('as shares of the codings, nothing is left uncoded', notCoded().length === 0)
  t.press(button('Document Length'))
  await t.sleep(150)
  const rest = parseFloat(notCoded()[0]?.getAttribute('aria-label').match(/: ([\d.]+)%/)?.[1])
  // (Codes can overlap, so together they can cover less than they add up to.)
  t.check('of the document, one block is what isn\'t coded', notCoded().length === 1 && rest >= 100 - percents(best).reduce((a, b) => a + b, 0) - 0.6 && rest <= 100 - Math.max(...percents(best)) + 0.1, `${rest} | ${percents(best)}`)
  t.check('and has no button to remove it', !notCoded()[0]?.parentElement.querySelector('.frequency-chart-remove'))
  t.press(button('Codings'))
  await t.sleep(150)

  // The keyboard
  options()[best].focus()
  key(options()[best], 'Home')
  await t.sleep(60)
  t.check('Home chooses All', listed()[0].getAttribute('aria-selected') === 'true' && document.activeElement === listed()[0])
  key(listed()[0], 'ArrowDown')
  await t.sleep(60)
  t.check('and ↓ the next', listed()[1].getAttribute('aria-selected') === 'true' && document.activeElement === listed()[1])

  // A block opens its passages.
  t.press(options()[best])
  await t.sleep(100)
  const results = async (act) => {
    queries.getState().clearQuery()
    await t.sleep(50)
    act()
    const ran = await t.until(() => { const s = queries.getState(); return s.isActive && !s.isLoading }, 30000)
    return ran ? queries.getState() : null
  }
  const label = blocks()[0].getAttribute('aria-label')
  const clicked = await results(() => blocks()[0].dispatchEvent(new MouseEvent('click', { bubbles: true })))
  t.check('clicking a block finds its code there', clicked?.results.length > 0 && label.startsWith(codes.getState().flatCodes().find((c) => c.guid === clicked.currentQuery.codeCondition.codeGuid).name), label)
  const entered = await results(() => key(blocks()[0], 'Enter'))
  t.check('as does Enter', entered?.results.length === clicked?.results.length)

  // All: each code's share of all the coding, the documents counting equally.
  const interviews = docs.getState().sources.filter((d) => /^Interview/.test(d.name)).map((d) => d.guid)
  await open('all', { codeGuids: names.map(guidOf), docFilter: { ...emptyDocumentFilter(), sourceGuids: interviews }, view: 'grid' })
  await t.until(() => options().length === interviews.length, 5000)
  await readTable()
  const sums = rows.map((r) => r.reduce((a, b) => a + b, 0)).filter((v) => v > 0)
  t.check('All shows each code\'s share of all the coding', sums.length > 1 && same(shown(), sharesOf(sums)), `${shown()} | ${sharesOf(sums).map((v) => v.toFixed(1))}`)
  const everywhere = await results(() => blocks()[0].dispatchEvent(new MouseEvent('click', { bubbles: true })))
  const found = new Set(everywhere?.results.map((x) => x.sourceGuid))
  t.check('and its blocks find the code in all of them', found.size > 1 && [...found].every((g) => interviews.includes(g)), `${found.size}`)

  // Grouped, and reopened as it was saved.
  await open('grouped', { codeGuids: names.map(guidOf), docFilter: emptyDocumentFilter(), groupBy: [{ kind: 'category', categoryGuid: category }], view: 'grid' })
  await t.until(() => options().length > 0, 5000)
  t.check('one saved as a grid opens as one, listing its groups', button('Grid').getAttribute('aria-checked') === 'true' && options().some((o) => o.textContent.startsWith('Domestic')), options().map((o) => o.textContent).join())

  // Codes a document doesn't have
  await open('none', { codeGuids: names.map(guidOf), docFilter: emptyDocumentFilter(), view: 'grid' })
  await t.until(() => options().length > 0, 5000)
  await readTable()
  const bare = options().findIndex((_, j) => percents(j).length === 0)
  if (bare >= 0) {
    t.press(options()[bare])
    await t.sleep(100)
    t.check('a document with none of the codes says so', blocks().length === 0 && [...document.querySelectorAll('div')].some((d) => t.visible(d) && d.textContent === 'None of these codes are used here'), options()[bare].textContent)
  } else t.check('the sample has a document with none of the codes', false)

  // Each tool's buttons stay level with its heading, whether or not its
  // options have the room to be on one line.
  const all = names.map(guidOf)
  const level = []
  for (const [type, config] of [['code-frequencies', { codeGuids: all, view: 'bars' }], ['codes-in-documents', { codeGuids: all }], ['code-cooccurrences', { rowCodeGuids: all, colCodeGuids: all }], ['results-in-documents', { queryGuids: [] }]]) {
    const id = tabIds.makeAnalysisTabId(type, 'level')
    tabs.getState().add(id, { toolType: type, title: type, config, poppedOut: false })
    docs.getState().openToolTab(id)
    await t.sleep(700)
    const bar = await t.until(() => [...document.querySelectorAll('.results-toolbar')].find((b) => b.offsetHeight > 0), 8000)
    for (const width of ['', '330px']) {
      bar.style.width = width
      const middle = (el) => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2 }
      const off = middle(bar.lastElementChild.querySelector('button')) - middle(bar.querySelector('span'))
      level.push({ type, height: bar.firstElementChild.offsetHeight, off })
    }
    bar.style.width = ''
  }
  t.check('the buttons are level with the first line of options', level.every((l) => l.height > 0 && Math.abs(l.off) <= 1) && level.some((l) => l.height > 40) && level.some((l) => l.height < 30), JSON.stringify(level))

  // With no codes yet, the information opens over the hint to add some.
  docs.getState().openToolTab((() => { const id = tabIds.makeAnalysisTabId('code-frequencies', 'empty'); tabs.getState().add(id, { toolType: 'code-frequencies', title: 'Code Frequencies', poppedOut: false }); return id })())
  const hint = await t.until(() => [...document.querySelectorAll('div')].find((d) => t.visible(d) && d.textContent === 'Drag and drop codes from the Code Browser to see results'), 5000)
  ;[...document.querySelectorAll('button[aria-label="How are these percentages calculated?"]')].find(t.visible).click()
  await t.sleep(200)
  const info = [...document.querySelectorAll('div')].find((d) => t.visible(d) && d.textContent === 'How frequencies are calculated').parentElement
  const [h, b] = [hint.getBoundingClientRect(), info.getBoundingClientRect()]
  const [x, y] = [(Math.max(h.left, b.left) + Math.min(h.right, b.right)) / 2, (Math.max(h.top, b.top) + Math.min(h.bottom, b.bottom)) / 2]
  t.check('the information is over the hint beneath it', h.right > b.left && h.bottom > b.top && info.contains(document.elementFromPoint(x, y)), document.elementFromPoint(x, y)?.textContent.slice(0, 40))
}
